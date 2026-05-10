import { Router } from 'express';
import { authenticate } from '@middleware/auth.middleware';
import { validate } from '@middleware/validate.middleware';
import { uploadAvatar, persistSingleUpload } from '@middleware/upload.middleware';
import { uploadLimiter } from '@middleware/rateLimiter.middleware';
import { StorageFolder } from '@integrations/backblaze/backblaze.service';
import { z } from 'zod';
import * as ctrl from './users.controller';

const router = Router();
router.use(authenticate);

router.get('/me', ctrl.getProfile);

router.patch(
  '/me',
  validate(z.object({ body: z.object({ name: z.string().min(2).optional(), phone: z.string().optional() }) })),
  ctrl.updateProfile,
);

router.post(
  '/me/avatar',
  uploadLimiter,
  uploadAvatar.single('avatar'),
  persistSingleUpload(StorageFolder.AVATARS),
  ctrl.updateAvatar,
);

router.get('/me/kyc', ctrl.getKycStatus);
router.get('/me/wallet', ctrl.getWallet);
router.get('/me/transactions', ctrl.getTransactions);
router.get('/me/notifications', ctrl.getNotifications);
router.patch('/me/notifications/read', ctrl.markNotificationsRead);

// ─── Support Tickets ──────────────────────────────────────────────────────────
router.post(
  '/me/tickets',
  validate(z.object({
    body: z.object({
      subject: z.string().min(5).max(200),
      description: z.string().min(10),
      priority: z.enum(['LOW', 'MEDIUM', 'HIGH']).optional(),
    }),
  })),
  ctrl.createTicket,
);
router.get('/me/tickets', ctrl.listMyTickets);

export default router;
