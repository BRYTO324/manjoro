import { prisma } from '@config/database';
import { NotFoundError, ForbiddenError, AppError } from '@middleware/error.middleware';
import { pushNotification } from '@sockets/notification.socket';
import { StayReservationStatus } from '@prisma/client';

// ─── Rooms ────────────────────────────────────────────────────────────────────

export const createRoom = async (
  stayProviderUserId: string,
  data: {
    name: string;
    type: string;
    price: number;
    amenities: string[];
    count: number;
    description?: string;
    mediaUrls?: string[];
    capacity?: number;
  },
) => {
  const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: stayProviderUserId } });
  if (!provider) throw new NotFoundError('Stay provider profile not found');
  if (provider.verificationStatus !== 'VERIFIED')
    throw new ForbiddenError('Profile must be verified to list rooms');

  return prisma.room.create({
    data: {
      stayProviderId: provider.id,
      name: data.name,
      type: data.type,
      pricePerNight: data.price,
      amenities: data.amenities,
      totalInventory: data.count,
      availableInventory: data.count,
      description: data.description,
      mediaUrls: data.mediaUrls ?? [],
      capacity: data.capacity ?? 2,
    },
  });
};

export const updateRoom = async (
  roomId: string,
  stayProviderUserId: string,
  updates: Partial<{
    name: string; type: string; price: number; amenities: string[];
    count: number; description: string; mediaUrls: string[]; capacity: number; isActive: boolean;
  }>,
) => {
  const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: stayProviderUserId } });
  if (!provider) throw new NotFoundError('Stay provider profile not found');
  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) throw new NotFoundError('Room not found');
  if (room.stayProviderId !== provider.id) throw new ForbiddenError('You do not own this room');

  return prisma.room.update({
    where: { id: roomId },
    data: {
      ...(updates.name && { name: updates.name }),
      ...(updates.type && { type: updates.type }),
      ...(updates.price !== undefined && { pricePerNight: updates.price }),
      ...(updates.amenities && { amenities: updates.amenities }),
      ...(updates.count !== undefined && { totalInventory: updates.count, availableInventory: updates.count }),
      ...(updates.description !== undefined && { description: updates.description }),
      ...(updates.mediaUrls && { mediaUrls: updates.mediaUrls }),
      ...(updates.capacity !== undefined && { capacity: updates.capacity }),
      ...(updates.isActive !== undefined && { isActive: updates.isActive }),
    },
  });
};

export const getMyRooms = async (stayProviderUserId: string, page = 1, limit = 20) => {
  const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: stayProviderUserId } });
  if (!provider) throw new NotFoundError('Stay provider profile not found');
  const [items, total] = await Promise.all([
    prisma.room.findMany({
      where: { stayProviderId: provider.id },
      skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' },
    }),
    prisma.room.count({ where: { stayProviderId: provider.id } }),
  ]);
  return { items, total, page, limit };
};

// ─── Reservations ─────────────────────────────────────────────────────────────

export const getMyReservations = async (stayProviderUserId: string, page = 1, limit = 20) => {
  const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: stayProviderUserId } });
  if (!provider) throw new NotFoundError('Stay provider profile not found');
  const [items, total] = await Promise.all([
    prisma.stayReservation.findMany({
      where: { room: { stayProviderId: provider.id } },
      include: {
        room: { select: { name: true, type: true, pricePerNight: true } },
        booking: {
          include: {
            traveler: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        },
      },
      skip: (page - 1) * limit, take: limit, orderBy: { checkInDate: 'asc' },
    }),
    prisma.stayReservation.count({ where: { room: { stayProviderId: provider.id } } }),
  ]);
  return { items, total, page, limit };
};

// ─── Checkout ─────────────────────────────────────────────────────────────────

export const completeReservation = async (
  stayProviderUserId: string,
  reservationId: string,
  manual = true,
) => {
  // Allow system-level auto-checkout
  if (manual) {
    const provider = await prisma.stayProviderProfile.findUnique({ where: { userId: stayProviderUserId } });
    if (!provider) throw new NotFoundError('Stay provider profile not found');
    const reservation = await prisma.stayReservation.findUnique({ where: { id: reservationId } });
    if (!reservation) throw new NotFoundError('Reservation not found');
    if (reservation.room && (reservation as any).room?.stayProviderId !== provider.id)
      throw new ForbiddenError('You do not own this reservation');
  }

  const reservation = await prisma.stayReservation.findUnique({
    where: { id: reservationId },
    include: {
      room: { select: { id: true, stayProviderId: true } },
      booking: { select: { id: true, travelerId: true } },
    },
  });
  if (!reservation) throw new NotFoundError('Reservation not found');
  if (reservation.status === StayReservationStatus.CHECKED_OUT)
    throw new AppError('Reservation already completed', 409);

  await prisma.$transaction([
    prisma.stayReservation.update({
      where: { id: reservationId },
      data: { status: StayReservationStatus.CHECKED_OUT, completedAt: new Date() },
    }),
    prisma.room.update({
      where: { id: reservation.roomId },
      data: { availableInventory: { increment: reservation.guestCount } },
    }),
  ]);

  if (reservation.booking?.travelerId) {
    await pushNotification(reservation.booking.travelerId, {
      title: 'Check-out Completed',
      body: 'Your stay has been checked out.',
      type: 'STAY_COMPLETED',
      data: { reservationId },
    });
  }

  return { reservationId, status: 'CHECKED_OUT' };
};
