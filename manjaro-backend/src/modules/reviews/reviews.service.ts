import { prisma } from '@config/database';
import { AppError, NotFoundError, ForbiddenError, ConflictError } from '@middleware/error.middleware';
import { pushNotification } from '@sockets/notification.socket';

// ─── Create ───────────────────────────────────────────────────────────────────

export const createReview = async (
  reviewerId: string,
  data: {
    targetId: string;
    targetType: 'GUIDE' | 'DRIVER' | 'STAY' | 'TRAVELER';
    rating: number;
    comment: string;
    bookingId?: string;
  },
) => {
  // Strict identity check
  const hasInteraction = await findCompletedInteraction(reviewerId, data.targetId, data.targetType, data.bookingId);
  if (!hasInteraction) throw new ForbiddenError('You can only review services from completed bookings');

  // Prevent duplicate reviews for the same booking
  const existing = await prisma.review.findFirst({
    where: {
      reviewerId,
      targetId: data.targetId,
      targetType: data.targetType,
      ...(data.bookingId && { bookingId: data.bookingId }),
    },
  });
  if (existing) throw new ConflictError('You have already reviewed this user/service');

  const review = await prisma.review.create({
    data: {
      reviewerId,
      targetId: data.targetId,
      targetType: data.targetType,
      rating: data.rating,
      comment: data.comment,
      bookingId: data.bookingId,
    },
    include: { reviewer: { select: { firstName: true, lastName: true, avatarUrl: true } } },
  });

  await updateAverageRating(data.targetId, data.targetType);

  await pushNotification(data.targetId, {
    title: 'New Review Received',
    body: `You received a ${data.rating}-star review`,
    type: 'NEW_REVIEW',
    data: { reviewId: review.id },
  }).catch(() => {});

  return review;
};

// ─── Reply ────────────────────────────────────────────────────────────────────

export const replyToReview = async (userId: string, reviewId: string, text: string) => {
  const review = await prisma.review.findUnique({ where: { id: reviewId } });
  if (!review) throw new NotFoundError('Review not found');
  if (review.targetId !== userId) throw new ForbiddenError('Only the reviewed party can reply');
  if (review.reply) throw new ConflictError('You have already replied to this review');
  return prisma.review.update({ where: { id: reviewId }, data: { reply: text, repliedAt: new Date() } });
};

// ─── List ─────────────────────────────────────────────────────────────────────

export const getReviews = async (targetId: string, targetType?: string, page = 1, limit = 20) => {
  const where: any = { targetId };
  if (targetType) where.targetType = targetType;
  const [items, total] = await Promise.all([
    prisma.review.findMany({
      where,
      skip: (page - 1) * limit, take: limit,
      orderBy: { createdAt: 'desc' },
      include: { reviewer: { select: { firstName: true, lastName: true, avatarUrl: true } } },
    }),
    prisma.review.count({ where }),
  ]);
  const avgRating = items.length ? items.reduce((s, r) => s + r.rating, 0) / items.length : null;
  return { items, total, page, limit, avgRating };
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function findCompletedInteraction(
  reviewerId: string, targetId: string, targetType: string, bookingId?: string,
): Promise<boolean> {
  const bookingWhere: any = { travelerId: reviewerId, status: 'COMPLETED' };
  if (bookingId) bookingWhere.id = bookingId;

  if (targetType === 'GUIDE') {
    const guide = await prisma.guideProfile.findUnique({ where: { userId: targetId } });
    if (!guide) return false;
    return (await prisma.booking.count({
      where: { ...bookingWhere, experienceItems: { some: { experience: { guideId: guide.id } } } },
    })) > 0;
  }
  if (targetType === 'DRIVER') {
    const driver = await prisma.driverProfile.findUnique({ where: { userId: targetId } });
    if (!driver) return false;
    return (await prisma.booking.count({
      where: { ...bookingWhere, rides: { some: { driverProfileId: driver.id } } },
    })) > 0;
  }
  if (targetType === 'STAY') {
    const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: targetId } });
    if (!provider) return false;
    return (await prisma.booking.count({
      where: { ...bookingWhere, stayReservations: { some: { room: { stayProviderId: provider.id } } } },
    })) > 0;
  }
  return false;
}

async function updateAverageRating(targetId: string, targetType: string) {
  const rows = await prisma.review.findMany({ where: { targetId, targetType }, select: { rating: true } });
  if (!rows.length) return;
  const avg = rows.reduce((s, r) => s + r.rating, 0) / rows.length;
  const totalReviews = rows.length;
  if (targetType === 'GUIDE')
    await prisma.guideProfile.updateMany({ where: { userId: targetId }, data: { rating: avg, totalReviews } });
  else if (targetType === 'DRIVER')
    await prisma.driverProfile.updateMany({ where: { userId: targetId }, data: { rating: avg, totalReviews } });
  else if (targetType === 'STAY')
    await prisma.stayProviderProfile.updateMany({ where: { userId: targetId }, data: { rating: avg, totalReviews } });
}
