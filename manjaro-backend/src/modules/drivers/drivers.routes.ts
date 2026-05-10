import { Router } from 'express';
import { authenticate } from '@middleware/auth.middleware';
import { isDriver } from '@middleware/rbac.middleware';
import { validate } from '@middleware/validate.middleware';
import { z } from 'zod';
import * as ctrl from './drivers.controller';

const router = Router();
router.use(authenticate, isDriver);

router.patch(
  '/visibility',
  validate(
    z.object({
      body: z.object({
        isOnline: z.boolean(),
        currentLocation: z.object({ lat: z.number(), lng: z.number() }).optional(),
      }),
    }),
  ),
  ctrl.setVisibility,
);

router.put(
  '/rides/:id/accept',
  validate(z.object({ params: z.object({ id: z.string().uuid() }) })),
  ctrl.acceptRide,
);

router.post(
  '/rides/:id/transfer',
  validate(
    z.object({
      params: z.object({ id: z.string().uuid() }),
      body: z.object({ targetDriverId: z.string().uuid() }),
    }),
  ),
  ctrl.transferRide,
);

router.put(
  '/status',
  validate(
    z.object({
      body: z.object({
        rideId: z.string().uuid(),
        status: z.enum(['IN_PROGRESS', 'COMPLETE']),
        gpsCoords: z.object({ lat: z.number(), lng: z.number() }).optional(),
      }),
    }),
  ),
  ctrl.updateRideStatus,
);

router.get('/rides', ctrl.getMyRides);

export default router;
