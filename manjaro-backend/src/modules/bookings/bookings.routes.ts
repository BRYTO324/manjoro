import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '@middleware/auth.middleware';
import {
  isAdmin,
  isTraveler,
  authorize,
} from '@middleware/rbac.middleware';
import { validate, paginationSchema, uuidParamSchema } from '@middleware/validate.middleware';
import { z } from 'zod';
import * as ctrl from './bookings.controller';

const router = Router();

// All booking routes require auth
router.use(authenticate);

// ─── Traveler ─────────────────────────────────────────────────────────────────

router.post(
  '/bundle',
  isTraveler,
  validate(
    z.object({
      body: z.object({
        tripId: z.string().min(1), // Accept any non-empty string for demo (mock IDs aren't UUIDs)
        scheduledDate: z.string().optional(),
        participants: z.array(z.object({ name: z.string(), email: z.string().email().optional() })).optional(),
        stays: z
          .array(
            z.object({
              roomId: z.string().min(1), // Accept any string for demo
              checkInDate: z.string(),
              checkOutDate: z.string(),
              guestCount: z.number().int().min(1).default(1),
              quantity: z.number().int().min(1).default(1),
            }),
          )
          .optional(),
        rides: z
          .array(
            z.object({
              driverId: z.string().min(1), // Accept any string for demo
              pickupLatitude: z.number(),
              pickupLongitude: z.number(),
              pickupAddress: z.string().optional(),
              dropoffLatitude: z.number().optional(),
              dropoffLongitude: z.number().optional(),
              dropoffAddress: z.string().optional(),
              isRoundTrip: z.boolean().optional().default(false),
            }),
          )
          .optional(),
        paymentRef: z.string().min(1),
        isRoundTrip: z.boolean().optional().default(false),
      }),
    }),
  ),
  ctrl.createBundle,
);

router.post(
  '/bundle/preview',
  isTraveler,
  validate(
    z.object({
      body: z.object({
        tripId: z.string().uuid(),
        scheduledDate: z.string().optional(),
        stays: z.array(z.object({ roomId: z.string().uuid(), checkInDate: z.string(), checkOutDate: z.string(), guestCount: z.number().int().min(1).default(1), quantity: z.number().int().min(1).default(1) })).optional(),
        rides: z.array(z.object({ driverId: z.string().uuid(), pickupLatitude: z.number(), pickupLongitude: z.number(), pickupAddress: z.string().optional(), isRoundTrip: z.boolean().optional() })).optional(),
        isRoundTrip: z.boolean().optional(),
      }),
    }),
  ),
  ctrl.previewPrice,
);

router.post(
  '/private',
  isTraveler,
  validate(
    z.object({
      body: z.object({
        guideId: z.string().uuid(),
        requirements: z.string().min(10),
        dateRange: z.object({ start: z.string(), end: z.string() }),
        participants: z.number().int().min(1).optional(),
        budget: z.number().positive().optional(),
      }),
    }),
  ),
  ctrl.createPrivate,
);

router.get('/', validate(paginationSchema), ctrl.listBookings);

router.get('/:id', validate(uuidParamSchema), ctrl.getBooking);

router.put(
  '/:id/complete',
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ serviceType: z.enum(['EXPERIENCE', 'STAY', 'RIDE']) }),
    }),
  ),
  ctrl.markComplete,
);

router.delete(
  '/:id/cancel',
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ reason: z.string().min(5) }),
    }),
  ),
  ctrl.cancelBooking,
);

// ─── Escrow / Finance ─────────────────────────────────────────────────────────

router.post(
  '/:id/release',
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ serviceType: z.enum(['EXPERIENCE', 'STAY', 'RIDE']).optional() }),
    }),
  ),
  ctrl.releaseEscrow,
);

router.post(
  '/payouts/request',
  authorize(UserRole.GUIDE, UserRole.DRIVER, UserRole.STAY_PROVIDER),
  validate(
    z.object({
      body: z.object({
        amount: z.number().positive(),
        channel: z.enum(['mobile_money', 'bank']),
        accountDetails: z.record(z.string()).optional(),
      }),
    }),
  ),
  ctrl.requestPayout,
);

router.post(
  '/:id/dispute',
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ reason: z.string().min(20), evidence: z.array(z.string().url()).optional() }),
    }),
  ),
  ctrl.raiseDispute,
);

export default router;
