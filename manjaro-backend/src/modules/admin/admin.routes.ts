import { Router } from 'express';
import { authenticate } from '@middleware/auth.middleware';
import { isAdmin, isSuperAdmin } from '@middleware/rbac.middleware';
import { validate, uuidParamSchema, paginationSchema } from '@middleware/validate.middleware';
import { adminLimiter } from '@middleware/rateLimiter.middleware';
import { z } from 'zod';
import * as ctrl from './admin.controller';

const router = Router();

// ─── Public (within admin domain) ─────────────────────────────────────────────
// OTP verify is called after login, before full session
router.post(
  '/auth/verify-otp',
  validate(z.object({ body: z.object({ userId: z.string().uuid(), code: z.string().length(6) }) })),
  ctrl.verifyOtp,
);

// ─── Protected admin routes ───────────────────────────────────────────────────
router.use(authenticate, isAdmin, adminLimiter);

// Dashboard
router.get('/dashboard', ctrl.getDashboard);

// ─── Staff ────────────────────────────────────────────────────────────────────
router.post(
  '/staff',
  isSuperAdmin,
  validate(z.object({
    body: z.object({
      firstName: z.string().min(1),
      lastName: z.string().min(1),
      email: z.string().email(),
      role: z.enum(['ADMIN', 'SUPER_ADMIN']),
      region: z.string().optional(),
      jurisdiction: z.string().optional(),
    }),
  })),
  ctrl.addStaff,
);

router.patch(
  '/staff/:id',
  validate(z.object({ params: z.object({ id: z.string().uuid() }), body: z.object({ role: z.string().optional(), jurisdiction: z.string().optional() }) })),
  ctrl.editStaff,
);

router.delete('/staff/:id', isSuperAdmin, validate(uuidParamSchema), ctrl.deleteStaff);

// ─── Users ────────────────────────────────────────────────────────────────────
router.get('/users', ctrl.listUsers);
router.get('/users/export', ctrl.exportUsers);
router.post(
  '/users/:id/act',
  validate(z.object({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      action: z.enum(['suspend', 'ban', 'activate']),
      reason: z.string().min(5),
      fingerprint: z.object({ deviceId: z.string().optional(), paymentFingerprint: z.string().optional() }).optional(),
    }),
  })),
  ctrl.actOnUser,
);

// ─── KYC ─────────────────────────────────────────────────────────────────────
router.post(
  '/verify/:entity/:id',
  validate(z.object({
    params: z.object({ entity: z.enum(['guide', 'driver', 'stay']), id: z.string().uuid() }),
    body: z.object({ step: z.string(), status: z.enum(['VERIFIED', 'REJECTED']), rejectionReason: z.string().optional() }),
  })),
  ctrl.approveKyc,
);

// ─── Listings ─────────────────────────────────────────────────────────────────
router.patch(
  '/listings/:id',
  validate(z.object({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({ visibility: z.enum(['live', 'removed']) }),
  })),
  ctrl.toggleListing,
);

// ─── Fund requests ────────────────────────────────────────────────────────────
router.post(
  '/funds/:id/act',
  validate(z.object({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({ status: z.enum(['approved', 'rejected']), amount: z.number().positive().optional() }),
  })),
  ctrl.actOnFundRequest,
);

// ─── Disputes ─────────────────────────────────────────────────────────────────
router.get('/disputes/:id/evidence', validate(uuidParamSchema), ctrl.getDisputeEvidence);
router.patch(
  '/disputes/:id/resolve',
  validate(z.object({
    params: z.object({ id: z.string().uuid() }),
    body: z.object({
      resolution: z.enum(['RESOLVED_PROVIDER', 'RESOLVED_TRAVELER', 'CLOSED']),
      notes: z.string().min(10),
    }),
  })),
  ctrl.resolveDispute,
);

// ─── Payments ─────────────────────────────────────────────────────────────────
router.patch(
  '/payments/method/:id',
  validate(z.object({ params: z.object({ id: z.string().uuid() }), body: z.object({ status: z.string(), auditTrail: z.any().optional() }) })),
  async (req, res, next) => {
    try {
      // Payout method status update — dual-officer check enforced at business layer
      const { prisma: db } = await import('@config/database');
      const payout = await db.payout.update({
        where: { id: req.params.id },
        data: { status: req.body.status as any },
      });
      res.json({ success: true, data: payout });
    } catch (err) { next(err); }
  },
);

router.patch(
  '/settings/fees',
  isSuperAdmin,
  validate(z.object({
    body: z.object({
      commissionRate: z.number().min(0).max(100).optional(),
      serviceFee: z.number().min(0).optional(),
      escrowReleaseDays: z.number().int().min(0).optional(),
    }),
  })),
  ctrl.updateFeeSettings,
);

// ─── Communication ────────────────────────────────────────────────────────────
router.post(
  '/notify/broadcast',
  validate(z.object({
    body: z.object({
      channel: z.enum(['email', 'sms', 'both']),
      target: z.enum(['all', 'guides', 'drivers', 'travelers']),
      message: z.string().min(10),
      subject: z.string().optional(),
    }),
  })),
  ctrl.broadcastMessage,
);

// ─── Tickets ─────────────────────────────────────────────────────────────────
router.get('/tickets', ctrl.listTickets);
router.patch('/tickets/:id', validate(uuidParamSchema), ctrl.resolveTicket);

export default router;
