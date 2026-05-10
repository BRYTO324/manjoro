import { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import { thunesService } from '@integrations/thunes/thunes.service';
import { EscrowService as escrowService } from '@modules/bookings/escrow.service';
import { prisma } from '@config/database';
import { logger } from '@config/logger';
import { sendSuccess } from '@utils/response.util';
import { pushNotification } from '@sockets/notification.socket';

// ─── Thunes Webhook ───────────────────────────────────────────────────────────

const thunesWebhook = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.headers['x-thunes-signature'] as string;
    const rawBody = (req as any).rawBody as Buffer;

    // Verify HMAC signature
    const isValid = thunesService.verifyThunesWebhook(rawBody, signature);
    if (!isValid) {
      logger.warn('Invalid Thunes webhook signature');
      res.status(401).json({ success: false, message: 'Invalid signature' });
      return;
    }

    const event = req.body;
    logger.info(`Thunes webhook received: ${event.type}`, { transactionId: event.transaction?.id });

    switch (event.type) {
      case 'PAYMENT_COMPLETED': {
        const booking = await prisma.booking.findFirst({
          where: { paymentRef: event.transaction.external_id },
        });
        if (booking) {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { status: 'CONFIRMED', escrowStatus: 'HELD', escrowLockedAt: new Date(), metadata: { paymentConfirmedAt: new Date().toISOString(), thunesRef: event.transaction?.id } },
          });
          await pushNotification(booking.travelerId, {
            title: 'Payment Confirmed',
            body: 'Your booking payment has been received',
            data: { bookingId: booking.id, type: 'PAYMENT_CONFIRMED' },
          });
        }
        break;
      }

      case 'PAYMENT_FAILED': {
        const booking = await prisma.booking.findFirst({
          where: { paymentRef: event.transaction.external_id },
        });
        if (booking) {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { status: 'CANCELLED', cancellationReason: 'Payment failed' },
          });
        }
        break;
      }

      case 'PAYOUT_COMPLETED': {
        const payout = await prisma.payout.findFirst({
          where: { thunesRef: event.transaction.id },
        });
        if (payout) {
          await prisma.payout.update({
            where: { id: payout.id },
            data: { status: 'COMPLETED', processedAt: new Date() },
          });
        }
        break;
      }

      case 'PAYOUT_FAILED': {
        const payout = await prisma.payout.findFirst({
          where: { thunesRef: event.transaction.id },
        });
        if (payout) {
          await prisma.payout.update({ where: { id: payout.id }, data: { status: 'FAILED' } });
          // Reverse wallet deduction
          const wallet = await prisma.wallet.findUnique({ where: { userId: payout.userId } });
          if (wallet) {
            const updated = await prisma.wallet.updateMany({
              where: { id: wallet.id, version: wallet.version },
              data: {
                availableBalance: { increment: payout.amount },
                version: { increment: 1 },
              },
            });
            if (updated.count === 0) {
              logger.warn('Optimistic lock conflict on PAYOUT_FAILED reversal, will retry on next webhook', { payoutId: payout.id });
            }
          }
        }
        break;
      }

      case 'REFUND_COMPLETED': {
        logger.info('Refund completed', { transactionId: event.transaction.id });
        break;
      }

      default:
        logger.debug(`Unhandled Thunes event type: ${event.type}`);
    }

    res.status(200).json({ received: true });
  } catch (err) {
    logger.error('Thunes webhook error', err);
    // Always 200 to Thunes to prevent retries on our logic errors
    res.status(200).json({ received: true, error: 'Internal processing error' });
  }
};

// ─── Payout Methods ───────────────────────────────────────────────────────────

const updatePayoutMethod = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { status, auditTrail } = req.body;
    const payout = await prisma.payout.update({
      where: { id },
      data: { status: status as any, auditTrail: auditTrail ?? [] },
    });
    sendSuccess(res, payout, 'Payout method updated');
  } catch (err) { next(err); }
};

// ─── Router ───────────────────────────────────────────────────────────────────

const router = Router();

// Raw body needed for HMAC verification – attached by express.raw() in app.ts
router.post('/webhook/thunes', thunesWebhook);

export default router;
