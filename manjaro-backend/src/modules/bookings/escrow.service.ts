import { prisma } from '../../config/database';
import { bullRedis } from '../../config/redis';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { Queue, Worker, Job } from 'bullmq';
import { QueueName, EscrowReleaseJobData } from '@app-types/index';
import { AppError, NotFoundError } from '../../middleware/error.middleware';
import { initiatePartnerPayout } from '../../integrations/thunes/thunes.service';
import { Decimal } from '@prisma/client/runtime/library';

const escrowQueue = new Queue<EscrowReleaseJobData>(QueueName.ESCROW_RELEASE, {
  connection: bullRedis,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 200,
    attempts: 3,
    backoff: { type: 'exponential', delay: 5000 },
  },
});

export class EscrowService {
  // ============================================================
  // Schedule Automatic Escrow Release
  // Called after booking is completed (after dispute window)
  // ============================================================

  static async scheduleEscrowRelease(bookingId: string): Promise<void> {
    const delayMs = env.ESCROW_RELEASE_DELAY_HOURS * 60 * 60 * 1000;

    await escrowQueue.add(
      'release',
      { bookingId, scheduledAt: new Date(Date.now() + delayMs) },
      {
        delay: delayMs,
        jobId: `escrow-release-${bookingId}`, // Idempotent
      }
    );

    logger.info('Escrow release scheduled', {
      bookingId,
      releaseAt: new Date(Date.now() + delayMs).toISOString(),
    });
  }

  // ============================================================
  // Manual Escrow Release (called when both parties confirm completion)
  // ============================================================

  static async releaseEscrow(
    bookingId: string,
    adminId?: string
  ): Promise<void> {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        experienceItems: { include: { experience: { include: { guide: true } } } },
        rides: { include: { driverProfile: true } },
        stayReservations: { include: { room: { include: { stayProvider: true } } } },
        dispute: true,
      },
    });

    if (!booking) throw new NotFoundError('Booking');
    if (booking.escrowStatus === 'RELEASED') {
      throw new AppError('Escrow already released');
    }
    if (booking.escrowStatus === 'REFUNDED') {
      throw new AppError('Booking was refunded');
    }

    // Block release if active SOS or dispute
    const activeDispute = booking.dispute && booking.dispute.status === 'OPEN';
    const activePanic = await prisma.panicAlert.findFirst({
      where: { bookingId, isResolved: false },
    });

    if (activeDispute || activePanic) {
      throw new AppError(
        'Cannot release escrow while an active dispute or emergency is open',
        403
      );
    }

    // Distribute funds to providers
    await prisma.$transaction(async (tx) => {
      const commissionRate = 1 - env.PLATFORM_COMMISSION_RATE;

      // Release to guide(s)
      for (const item of booking.experienceItems) {
        const guideShare = new Decimal(item.totalPrice).mul(new Decimal(commissionRate)).toDecimalPlaces(0);
        const guideUserId = item.experience.guide.userId;

        await EscrowService._creditWallet(tx, guideUserId, guideShare, bookingId, 'ESCROW_RELEASE', 'Experience fee payout');
      }

      // Release to drivers
      for (const ride of booking.rides) {
        if (ride.status === 'COMPLETED') {
          const driverShare = new Decimal(ride.totalPrice).mul(new Decimal(commissionRate)).toDecimalPlaces(0);
          await EscrowService._creditWallet(tx, ride.driverProfile.userId, driverShare, bookingId, 'ESCROW_RELEASE', 'Ride fee payout');
        }
      }

      // Release to stay providers
      for (const reservation of booking.stayReservations) {
        if (reservation.status === 'CHECKED_OUT') {
          const stayShare = new Decimal(reservation.totalPrice).mul(new Decimal(commissionRate)).toDecimalPlaces(0);
          await EscrowService._creditWallet(tx, reservation.room.stayProvider.userId, stayShare, bookingId, 'ESCROW_RELEASE', 'Stay fee payout');
        }
      }

      // Update booking escrow status
      await tx.booking.update({
        where: { id: bookingId },
        data: { escrowStatus: 'RELEASED', escrowReleasedAt: new Date() },
      });
    });

    logger.info('Escrow released', { bookingId, releasedBy: adminId ?? 'auto' });
  }

  // ============================================================
  // Refund Escrow (on cancellation or dispute resolution)
  // ============================================================

  static async refundEscrow(
    bookingId: string,
    reason: string,
    adminId?: string
  ): Promise<void> {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { traveler: { include: { wallet: true } } },
    });

    if (!booking) throw new NotFoundError('Booking');
    if (booking.escrowStatus !== 'HELD') {
      throw new AppError('Booking is not in escrow hold state');
    }

    const refundAmount = new Decimal(booking.totalAmount);

    await prisma.$transaction(async (tx) => {
      await EscrowService._creditWallet(
        tx,
        booking.travelerId,
        refundAmount,
        bookingId,
        'REFUND',
        `Booking refund: ${reason}`
      );

      await tx.booking.update({
        where: { id: bookingId },
        data: { escrowStatus: 'REFUNDED', status: 'REFUNDED' },
      });
    });

    logger.info('Escrow refunded', { bookingId, amount: refundAmount, reason });
  }

  // ============================================================
  // Process Partner Payout Request
  // ============================================================

  static async processPayoutRequest(
    userId: string,
    amount: number,
    channel: string,
    accountDetails: Record<string, unknown>
  ): Promise<object> {
    const wallet = await prisma.wallet.findUnique({ where: { userId } });
    if (!wallet) throw new NotFoundError('Wallet');

    if (new Decimal(wallet.availableBalance).lt(new Decimal(amount))) {
      throw new AppError('Insufficient wallet balance');
    }

    const payout = await prisma.$transaction(async (tx) => {
      const processingFee = new Decimal(amount).mul('0.01').toDecimalPlaces(0);
      const netAmount = new Decimal(amount).sub(processingFee);

      const newPayout = await tx.payout.create({
        data: {
          walletId: wallet.id,
          userId,
          amount: new Decimal(amount),
          currency: wallet.currency,
          channel,
          accountDetails,
          status: 'PENDING',
          processingFee,
          netAmount,
        },
      });

      // Deduct from wallet with optimistic locking
      const updated = await tx.wallet.updateMany({
        where: { id: wallet.id, version: wallet.version },
        data: {
          availableBalance: { decrement: new Decimal(amount) },
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) throw new AppError('Wallet was modified concurrently, please retry', 409);

      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          userId,
          type: 'PAYOUT',
          amount: new Decimal(amount),
          balanceBefore: wallet.availableBalance,
          balanceAfter: new Decimal(wallet.availableBalance).sub(new Decimal(amount)),
          reference: `PAYOUT-${newPayout.id}`,
          description: `Payout via ${channel}`,
        },
      });

      return newPayout;
    });

    return payout;
  }

  // ============================================================
  // Internal: Credit Wallet
  // ============================================================

  private static async _creditWallet(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    userId: string,
    amount: Decimal,
    bookingId: string,
    type: 'ESCROW_RELEASE' | 'REFUND',
    description: string
  ): Promise<void> {
    const wallet = await tx.wallet.findUnique({ where: { userId } });
    if (!wallet) {
      logger.warn('Wallet not found for user, skipping credit', { userId });
      return;
    }

    // Optimistic locking — retry handled by caller's transaction retry
    const updated = await tx.wallet.updateMany({
      where: { id: wallet.id, version: wallet.version },
      data: {
        availableBalance: { increment: amount },
        version: { increment: 1 },
      },
    });
    if (updated.count === 0) throw new AppError('Wallet was modified concurrently, please retry', 409);

    await tx.walletTransaction.create({
      data: {
        walletId: wallet.id,
        userId,
        bookingId,
        type,
        amount,
        balanceBefore: wallet.availableBalance,
        balanceAfter: new Decimal(wallet.availableBalance).add(amount),
        reference: `${type}-${bookingId}-${userId.substring(0, 8)}`,
        description,
      },
    });
  }
}

// ============================================================
// BullMQ Worker for Auto-Release
// ============================================================

export const escrowWorker = new Worker<EscrowReleaseJobData>(
  QueueName.ESCROW_RELEASE,
  async (job: Job<EscrowReleaseJobData>) => {
    const { bookingId } = job.data;
    logger.info('Processing auto escrow release', { bookingId, jobId: job.id });

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: { status: true, escrowStatus: true, dispute: true },
    });

    if (!booking) {
      logger.warn('Booking not found for escrow release', { bookingId });
      return;
    }

    if (booking.status !== 'COMPLETED') {
      logger.info('Booking not completed, skipping release', { bookingId });
      return;
    }

    if (booking.escrowStatus !== 'HELD') {
      logger.info('Escrow not in HELD state, skipping', { bookingId, status: booking.escrowStatus });
      return;
    }

    // Final check: no open dispute
    const openDispute = booking.dispute && ['OPEN', 'UNDER_REVIEW'].includes(booking.dispute.status);
    if (openDispute) {
      logger.info('Open dispute found, delaying release', { bookingId });
      // Re-schedule for later
      await escrowQueue.add(
        'release',
        { bookingId, scheduledAt: new Date() },
        { delay: 24 * 60 * 60 * 1000, jobId: `escrow-retry-${bookingId}-${Date.now()}` }
      );
      return;
    }

    await EscrowService.releaseEscrow(bookingId);
  },
  {
    connection: bullRedis,
    concurrency: 5,
  }
);

escrowWorker.on('completed', (job) => {
  logger.info('Escrow job completed', { jobId: job.id });
});

escrowWorker.on('failed', (job, err) => {
  logger.error('Escrow job failed', { jobId: job?.id, error: err.message });
});
