import { Router } from 'express';
import { validate } from '@middleware/validate.middleware';
import { z } from 'zod';
import * as ctrl from './search.controller';

const router = Router();

const geoQuery = z.object({
  lat: z.string().regex(/^-?\d+(\.\d+)?$/, 'Invalid latitude').optional(),
  lng: z.string().regex(/^-?\d+(\.\d+)?$/, 'Invalid longitude').optional(),
});

router.get(
  '/experiences',
  validate(z.object({ query: geoQuery.extend({ q: z.string().optional(), category: z.string().optional(), priceMin: z.string().optional(), priceMax: z.string().optional(), dateStart: z.string().optional(), dateEnd: z.string().optional(), sortBy: z.enum(['price_asc', 'price_desc', 'rating', 'newest']).optional() }) })),
  ctrl.searchExperiences,
);

router.get(
  '/stays',
  validate(z.object({ query: geoQuery.required({ lat: true, lng: true }).extend({ radius: z.string().optional(), checkIn: z.string().optional(), checkOut: z.string().optional(), guests: z.string().optional() }) })),
  ctrl.searchNearbyStays,
);

router.get(
  '/drivers',
  validate(z.object({ query: geoQuery.required({ lat: true, lng: true }).extend({ radius: z.string().optional() }) })),
  ctrl.searchNearbyDrivers,
);

export default router;
