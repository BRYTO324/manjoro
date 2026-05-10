import { Router } from 'express';
import { authenticate } from '@middleware/auth.middleware';
import { isGuide } from '@middleware/rbac.middleware';
import { validate } from '@middleware/validate.middleware';
import { uploadMedia, persistMultiUpload } from '@middleware/upload.middleware';
import { uploadLimiter } from '@middleware/rateLimiter.middleware';
import { StorageFolder } from '@integrations/backblaze/backblaze.service';
import { z } from 'zod';
import * as ctrl from './guides.controller';

const router = Router();
router.use(authenticate, isGuide);

// ─── Experience management ────────────────────────────────────────────────────

const experienceBody = z.object({
  title: z.string().min(5).max(120),
  description: z.string().min(20),
  price: z.number().positive(),
  duration: z.number().positive(),
  category: z.string().min(2),
  maxParticipants: z.number().int().min(1),
  location: z.object({ lat: z.number(), lng: z.number(), address: z.string() }),
  itinerary: z.array(z.object({ time: z.string(), activity: z.string(), location: z.string().optional() })),
  requiredEquipment: z.array(z.string()).optional().default([]),
  emergencyProviders: z.array(
    z.object({ name: z.string(), phone: z.string(), relationship: z.string() }),
  ).min(1, 'At least one emergency provider is required'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

router.post(
  '/experience',
  uploadLimiter,
  uploadMedia.array('media', 10),
  persistMultiUpload(StorageFolder.EXPERIENCE_MEDIA),
  validate(z.object({ body: experienceBody })),
  ctrl.createExperience,
);

router.patch(
  '/experience/:id',
  uploadLimiter,
  uploadMedia.array('media', 10),
  persistMultiUpload(StorageFolder.EXPERIENCE_MEDIA),
  validate(z.object({ params: z.object({ id: z.string().uuid() }), body: experienceBody.partial() })),
  ctrl.updateExperience,
);

router.delete(
  '/experience/:id',
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  ctrl.deleteExperience,
);

router.get('/experience', ctrl.getMyExperiences);

// ─── Private booking offer ────────────────────────────────────────────────────

router.post(
  '/booking/offer',
  validate(
    z.object({
      body: z.object({
        requestId: z.string().uuid(),
        price: z.number().positive(),
        details: z.string().min(10),
      }),
    }),
  ),
  ctrl.respondToPrivateRequest,
);

// ─── Participants manifest ────────────────────────────────────────────────────

router.get(
  '/participants',
  validate(z.object({ query: z.object({ bookingId: z.string().uuid() }) })),
  ctrl.getBookingParticipants,
);

// ─── Logistics request ───────────────────────────────────────────────────────

router.post(
  '/logistics/request',
  validate(
    z.object({
      body: z.object({
        bookingId: z.string().uuid(),
        type: z.enum(['FUEL', 'PARK_FEE', 'EQUIPMENT', 'EMERGENCY', 'OTHER']),
        amount: z.number().positive(),
        reason: z.string().min(10),
      }),
    }),
  ),
  ctrl.createLogisticsRequest,
);

// ─── Broadcast ────────────────────────────────────────────────────────────────

router.post(
  '/broadcast',
  validate(
    z.object({
      body: z.object({
        bookingId: z.string().uuid(),
        message: z.string().min(5).max(500),
      }),
    }),
  ),
  ctrl.broadcastToParticipants,
);

export default router;
