import { Router } from 'express';
import { authenticate } from '@middleware/auth.middleware';
import { isStayProvider } from '@middleware/rbac.middleware';
import { validate, uuidParamSchema } from '@middleware/validate.middleware';
import { uploadMedia, persistMultiUpload } from '@middleware/upload.middleware';
import { uploadLimiter } from '@middleware/rateLimiter.middleware';
import { StorageFolder } from '@integrations/backblaze/backblaze.service';
import { z } from 'zod';
import * as ctrl from './stays.controller';

const router = Router();
router.use(authenticate, isStayProvider);

const roomBody = z.object({
  name: z.string().min(2),
  type: z.enum(['SINGLE', 'DOUBLE', 'SUITE', 'DORMITORY', 'VILLA', 'TENT', 'CABIN']),
  price: z.number().positive(),
  amenities: z.array(z.string()),
  count: z.number().int().min(1),
  description: z.string().optional(),
  maxGuests: z.number().int().min(1).optional(),
});

router.post(
  '/rooms',
  uploadLimiter,
  uploadMedia.array('media', 10),
  persistMultiUpload(StorageFolder.STAY_MEDIA),
  validate(z.object({ body: roomBody })),
  ctrl.createRoom,
);

router.patch(
  '/rooms/:id',
  validate(z.object({ params: z.object({ id: z.string().uuid() }), body: roomBody.partial() })),
  ctrl.updateRoom,
);

router.get('/rooms', ctrl.getMyRooms);

router.get('/reservations', ctrl.getMyReservations);

router.patch(
  '/reservations/:id/complete',
  validate(uuidParamSchema),
  ctrl.completeReservation,
);

export default router;
