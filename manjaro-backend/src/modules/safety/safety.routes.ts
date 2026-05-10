import { Router } from 'express';
import { Request, Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess } from '@utils/response.util';
import { authenticate } from '@middleware/auth.middleware';
import { isAdmin } from '@middleware/rbac.middleware';
import { validate } from '@middleware/validate.middleware';
import { panicLimiter } from '@middleware/rateLimiter.middleware';
import { z } from 'zod';
import { triggerPanic, resolvePanic, getSosLocation } from './safety.service';

const router = Router();
router.use(authenticate);

router.post(
  '/panic',
  panicLimiter,
  validate(
    z.object({
      body: z.object({
        bookingId: z.string().uuid(),
        location: z.object({ latitude: z.number(), longitude: z.number() }),
        type: z.enum(['MEDICAL', 'SECURITY', 'ACCIDENT', 'LOST', 'OTHER']).optional().default('OTHER'),
      }),
    }),
  ),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authReq = req as AuthenticatedRequest;
      const result = await triggerPanic(authReq.user!.id, {
        bookingId: req.body.bookingId,
        location: req.body.location,
        type: req.body.type,
      });
      sendSuccess(res, result, 'Emergency alert triggered');
    } catch (err) { next(err); }
  },
);

router.patch(
  '/panic/:id/resolve',
  isAdmin,
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await resolvePanic(req.params.id, (req as AuthenticatedRequest).user!.id);
      sendSuccess(res, null, 'SOS resolved');
    } catch (err) { next(err); }
  },
);

router.get(
  '/sos/:id/location',
  isAdmin,
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendSuccess(res, await getSosLocation(req.params.id));
    } catch (err) { next(err); }
  },
);

export default router;
