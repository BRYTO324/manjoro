import { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import { AuthenticatedRequest } from '@app-types/index';
import { sendSuccess, sendCreated, parsePagination } from '@utils/response.util';
import { authenticate } from '@middleware/auth.middleware';
import { validate, uuidParamSchema } from '@middleware/validate.middleware';
import { z } from 'zod';
import * as reviewsService from './reviews.service';

// ─── Controller ───────────────────────────────────────────────────────────────

const createReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const review = await reviewsService.createReview(authReq.user!.id, req.body);
    sendCreated(res, review, 'Review submitted');
  } catch (err) { next(err); }
};

const replyToReview = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authReq = req as AuthenticatedRequest;
    const review = await reviewsService.replyToReview(authReq.user!.id, req.params.id, req.body.text);
    sendSuccess(res, review, 'Reply added');
  } catch (err) { next(err); }
};

const getReviews = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page, limit } = parsePagination(req.query);
    const result = await reviewsService.getReviews(
      req.query.targetId as string,
      req.query.targetType as string,
      page,
      limit,
    );
    sendSuccess(res, result);
  } catch (err) { next(err); }
};

// ─── Routes ───────────────────────────────────────────────────────────────────

const router = Router();
router.use(authenticate);

router.post(
  '/',
  validate(
    z.object({
      body: z.object({
        targetId: z.string().uuid(),
        targetType: z.enum(['GUIDE', 'DRIVER', 'STAY', 'TRAVELER']),
        rating: z.number().int().min(1).max(5),
        comment: z.string().min(10).max(1000),
        bookingId: z.string().uuid().optional(),
      }),
    }),
  ),
  createReview,
);

router.post(
  '/:id/reply',
  validate(z.object({ params: z.object({ id: z.string().uuid() }), body: z.object({ text: z.string().min(5).max(500) }) })),
  replyToReview,
);

router.get(
  '/',
  validate(z.object({ query: z.object({ targetId: z.string().uuid(), targetType: z.string().optional(), page: z.string().optional(), limit: z.string().optional() }) })),
  getReviews,
);

export default router;
