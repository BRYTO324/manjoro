import { prisma } from '@config/database';
import { redisClient } from '@config/redis';
import { AppError, NotFoundError, ForbiddenError } from '@middleware/error.middleware';
import { backblazeService, StorageFolder } from '@integrations/backblaze/backblaze.service';
import { pushNotification } from '@sockets/notification.socket';
import { emitToUser } from '@sockets/index';
import { SocketEvent } from '@app-types/index';
import { logger } from '@config/logger';
import { Prisma } from '@prisma/client';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const slugify = (title: string) =>
  `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now()}`;

// ─── Experience CRUD ──────────────────────────────────────────────────────────

export const createExperience = async (
  guideUserId: string,
  data: {
    title: string;
    description: string;
    price: number;
    duration: number;
    category: string;
    maxParticipants: number;
    location: { lat: number; lng: number; address?: string };
    itinerary: Array<{ time: string; activity: string; location?: string }>;
    requiredEquipment?: string[];
    emergencyProviders: Array<{ name: string; phone: string; relationship: string }>;
    mediaUrls?: string[];
  },
) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  if (guide.verificationStatus !== 'VERIFIED')
    throw new ForbiddenError('Your profile must be verified to create experiences');

  return prisma.experience.create({
    data: {
      guideId: guide.id,
      title: data.title,
      slug: slugify(data.title),
      description: data.description,
      basePrice: data.price,
      durationHours: data.duration,
      category: data.category,
      maxParticipants: data.maxParticipants,
      latitude: data.location.lat,
      longitude: data.location.lng,
      locationAddress: data.location.address,
      itinerary: data.itinerary as Prisma.JsonArray,
      requiredEquipment: data.requiredEquipment ?? [],
      emergencyProviders: data.emergencyProviders as Prisma.JsonArray,
      mediaUrls: data.mediaUrls ?? [],
      status: 'DRAFT',
    },
    include: { guide: { include: { user: { select: { firstName: true, lastName: true, avatarUrl: true } } } } },
  });
};

export const updateExperience = async (
  experienceId: string,
  guideUserId: string,
  updates: Partial<{
    title: string; description: string; price: number; duration: number;
    category: string; maxParticipants: number;
    location: { lat: number; lng: number; address?: string };
    itinerary: Prisma.JsonArray; requiredEquipment: string[];
    emergencyProviders: Prisma.JsonArray; mediaUrls: string[];
    isActive: boolean;
  }>,
) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const experience = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!experience) throw new NotFoundError('Experience not found');
  if (experience.guideId !== guide.id) throw new ForbiddenError('You do not own this experience');

  const d: Prisma.ExperienceUpdateInput = {};
  if (updates.title) { d.title = updates.title; d.slug = slugify(updates.title); }
  if (updates.description) d.description = updates.description;
  if (updates.price !== undefined) d.basePrice = updates.price;
  if (updates.duration !== undefined) d.durationHours = updates.duration;
  if (updates.category) d.category = updates.category;
  if (updates.maxParticipants !== undefined) d.maxParticipants = updates.maxParticipants;
  if (updates.location) {
    d.latitude = updates.location.lat;
    d.longitude = updates.location.lng;
    d.locationAddress = updates.location.address;
  }
  if (updates.itinerary) d.itinerary = updates.itinerary;
  if (updates.requiredEquipment) d.requiredEquipment = updates.requiredEquipment;
  if (updates.emergencyProviders) d.emergencyProviders = updates.emergencyProviders;
  if (updates.mediaUrls) d.mediaUrls = updates.mediaUrls;
  if (updates.isActive !== undefined) d.status = updates.isActive ? 'LIVE' : 'ARCHIVED';

  return prisma.experience.update({ where: { id: experienceId }, data: d });
};

export const deleteExperience = async (experienceId: string, guideUserId: string) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const exp = await prisma.experience.findUnique({ where: { id: experienceId } });
  if (!exp) throw new NotFoundError('Experience not found');
  if (exp.guideId !== guide.id) throw new ForbiddenError('You do not own this experience');
  return prisma.experience.update({ where: { id: experienceId }, data: { status: 'ARCHIVED' } });
};

export const getMyExperiences = async (guideUserId: string, page = 1, limit = 20) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const [items, total] = await Promise.all([
    prisma.experience.findMany({
      where: { guideId: guide.id },
      skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' },
    }),
    prisma.experience.count({ where: { guideId: guide.id } }),
  ]);
  return { items, total, page, limit };
};

// ─── Private booking offer ────────────────────────────────────────────────────

export const respondToPrivateRequest = async (
  guideUserId: string, requestId: string, price: number, details: string,
) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const request = await prisma.privateBookingRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new NotFoundError('Request not found');
  if (request.guideId !== guide.id) throw new ForbiddenError('This request was not sent to you');
  if (request.status !== 'REQUESTED') throw new AppError('This request has already been responded to', 400);

  const updated = await prisma.privateBookingRequest.update({
    where: { id: requestId },
    data: {
      status: 'OFFERED',
      guidePrice: price,
      guideDetails: details,
      offerExpiry: new Date(Date.now() + 48 * 3600_000),
    },
  });

  await pushNotification(request.travelerId, {
    title: 'Guide Offer Received',
    body: `Your private trip request has a new offer`,
    type: 'BOOKING_OFFER',
    data: { requestId },
  });

  return updated;
};

export const getBookingParticipants = async (guideUserId: string, bookingId: string) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      experienceItems: { include: { experience: { select: { guideId: true, title: true } } } },
      traveler: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
    },
  });
  if (!booking) throw new NotFoundError('Booking not found');
  const owned = booking.experienceItems.some((be) => be.experience.guideId === guide.id);
  if (!owned) throw new ForbiddenError('This booking does not involve your experience');
  return booking;
};

// ─── Logistics request ────────────────────────────────────────────────────────

export const createLogisticsRequest = async (
  guideUserId: string, bookingId: string, type: string, amount: number, reason: string,
) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
  if (!booking) throw new NotFoundError('Booking not found');
  if (booking.status === 'CANCELLED') throw new AppError('Cannot request logistics for a cancelled booking', 400);
  return prisma.logisticsRequest.create({
    data: { bookingId, requesterId: guideUserId, type, amount, reason, status: 'PENDING' },
  });
};

// ─── Broadcast ────────────────────────────────────────────────────────────────

export const broadcastToParticipants = async (
  guideUserId: string, bookingId: string, message: string,
) => {
  const guide = await prisma.guideProfile.findUnique({ where: { userId: guideUserId } });
  if (!guide) throw new NotFoundError('Guide profile not found');
  const booking = await prisma.booking.findUnique({ where: { id: bookingId }, select: { travelerId: true } });
  if (!booking) throw new NotFoundError('Booking not found');

  await pushNotification(booking.travelerId, {
    title: 'Message from your Guide',
    body: message,
    type: 'GUIDE_BROADCAST',
    data: { bookingId },
  });
  emitToUser(booking.travelerId, SocketEvent.NOTIFICATION, { type: 'GUIDE_BROADCAST', bookingId, message });
  logger.info(`Guide broadcast sent for booking ${bookingId}`);
  return { sent: true, bookingId };
};
