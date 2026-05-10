import { Response } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import * as bookingService from './bookings.service';
import { EscrowService } from './escrow.service';
import { sendSuccess, sendCreated, parsePagination, buildPaginationMeta } from '../../utils/response.util';
import { AppError } from '../../middleware/error.middleware';
import { prisma } from '../../config/database';

/**
 * @swagger
 * /bookings/bundle:
 *   post:
 *     summary: Create a multi-leg bundle booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const createBundle = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const result = await bookingService.createBundleBooking(req.body, req.user!.id);
  sendCreated(res, result, 'Booking created. Proceed to payment.');
};

/**
 * @swagger
 * /bookings/preview-price:
 *   post:
 *     summary: Get pricing preview before booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const previewPrice = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const pricing = await bookingService.calculateBundlePrice(req.body, req.user!.id);
  sendSuccess(res, pricing, 'Pricing calculated');
};

/**
 * @swagger
 * /bookings/private:
 *   post:
 *     summary: Request a private custom booking from a guide
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const createPrivate = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const request = await bookingService.createPrivateBooking(req.user!.id, req.body);
  sendCreated(res, request, 'Private booking request submitted');
};

/**
 * @swagger
 * /bookings:
 *   get:
 *     summary: List all bookings for the current user
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const listBookings = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { page, limit, skip } = parsePagination(req.query as Record<string, unknown>);
  const { status } = req.query;

  const where = {
    travelerId: req.user!.id,
    ...(status && { status: status as never }),
  };

  const [bookings, total] = await Promise.all([
    prisma.booking.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        experienceItems: { include: { experience: { select: { title: true, coverImageUrl: true } } } },
      },
    }),
    prisma.booking.count({ where }),
  ]);

  sendSuccess(res, bookings, 'Bookings retrieved', 200, buildPaginationMeta(total, page, limit));
};

/**
 * @swagger
 * /bookings/{id}:
 *   get:
 *     summary: Get booking details by ID
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const getBooking = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const booking = await bookingService.getBookingById(req.params.id, req.user!.id);
  sendSuccess(res, booking, 'Booking retrieved');
};

/**
 * @swagger
 * /bookings/{id}/complete:
 *   put:
 *     summary: Mark a service (ride/stay/experience) as complete
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const markComplete = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { serviceType, subResourceId } = req.body;
  await bookingService.markServiceComplete(req.params.id, serviceType, req.user!.id, subResourceId);
  sendSuccess(res, null, 'Service marked as complete');
};

/**
 * @swagger
 * /bookings/{id}/cancel:
 *   delete:
 *     summary: Cancel a booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const cancelBooking = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { reason } = req.body;
  if (!reason) throw new AppError('Cancellation reason is required');
  await bookingService.cancelBooking(req.params.id, req.user!.id, reason);
  sendSuccess(res, null, 'Booking cancelled');
};

/**
 * @swagger
 * /finance/release:
 *   post:
 *     summary: Manually release escrow funds
 *     tags: [Finance]
 *     security:
 *       - bearerAuth: []
 */
export const releaseEscrow = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { bookingId } = req.body;
  await EscrowService.releaseEscrow(bookingId, req.user!.id);
  sendSuccess(res, null, 'Escrow funds released to provider');
};

/**
 * @swagger
 * /payouts/request:
 *   post:
 *     summary: Request a payout from wallet balance
 *     tags: [Finance]
 *     security:
 *       - bearerAuth: []
 */
export const requestPayout = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const { amount, channel, accountDetails } = req.body;
  const payout = await EscrowService.processPayoutRequest(
    req.user!.id,
    amount,
    channel,
    accountDetails
  );
  sendCreated(res, payout, 'Payout request submitted');
};

/**
 * @swagger
 * /bookings/{id}/dispute:
 *   post:
 *     summary: Raise a dispute on a booking
 *     tags: [Bookings]
 *     security:
 *       - bearerAuth: []
 */
export const raiseDispute = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const booking = await prisma.booking.findFirst({
    where: { id: req.params.id, travelerId: req.user!.id },
  });

  if (!booking) throw new AppError('Booking not found', 404);
  if (booking.status !== 'COMPLETED') throw new AppError('Can only dispute completed bookings');
  if (booking.disputeWindowEnd && new Date() > booking.disputeWindowEnd) {
    throw new AppError('Dispute window has closed');
  }

  const dispute = await prisma.dispute.create({
    data: {
      bookingId: booking.id,
      raisedById: req.user!.id,
      reason: req.body.reason,
      evidence: req.body.evidence ?? [],
    },
  });

  // Put escrow on dispute hold
  await prisma.booking.update({
    where: { id: booking.id },
    data: { escrowStatus: 'DISPUTE_HOLD' },
  });

  sendCreated(res, dispute, 'Dispute raised successfully');
};
