import { prisma } from '@config/database';
import { redisClient } from '@config/redis';
import { AppError, NotFoundError, ForbiddenError } from '@middleware/error.middleware';
import { pushNotification } from '@sockets/notification.socket';
import { emitToUser } from '@sockets/index';
import { SocketEvent } from '@app-types/index';
import { logger } from '@config/logger';

const GEO_KEY = 'drivers:geo';

// ─── Visibility ───────────────────────────────────────────────────────────────

export const setDriverVisibility = async (
  driverUserId: string,
  isOnline: boolean,
  currentLocation?: { lat: number; lng: number },
) => {
  const driver = await prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
  if (!driver) throw new NotFoundError('Driver profile not found');
  if (isOnline && driver.verificationStatus !== 'VERIFIED')
    throw new ForbiddenError('Profile must be verified to go online');

  await prisma.driverProfile.update({
    where: { id: driver.id },
    data: {
      isOnline,
      ...(currentLocation && {
        currentLatitude: currentLocation.lat,
        currentLongitude: currentLocation.lng,
        lastLocationAt: new Date(),
      }),
    },
  });

  if (isOnline && currentLocation) {
    await redisClient.geoadd(GEO_KEY, currentLocation.lng, currentLocation.lat, driverUserId);
    await redisClient.set(`driver:location:${driverUserId}`, JSON.stringify(currentLocation), 'EX', 3600);
  } else {
    await redisClient.zrem(GEO_KEY, driverUserId);
    await redisClient.del(`driver:location:${driverUserId}`);
  }

  return { isOnline, driverId: driver.id };
};

// ─── Accept Ride ──────────────────────────────────────────────────────────────

export const acceptRide = async (driverUserId: string, rideId: string) => {
  const driver = await prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
  if (!driver) throw new NotFoundError('Driver profile not found');
  if (!driver.isOnline) throw new AppError('You must be online to accept rides', 400);

  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    include: { booking: { select: { travelerId: true } } },
  });
  if (!ride) throw new NotFoundError('Ride not found');
  if (ride.status !== 'PENDING') throw new AppError('This ride is no longer available', 409);
  if (ride.driverProfileId !== driver.id) throw new ForbiddenError('This ride was not assigned to you');

  const updated = await prisma.ride.update({
    where: { id: rideId },
    data: { status: 'ACCEPTED' },
  });

  if (ride.booking?.travelerId) {
    await pushNotification(ride.booking.travelerId, {
      title: 'Driver Accepted Your Ride',
      body: 'Your driver is on the way!',
      type: 'RIDE_ACCEPTED',
      data: { rideId },
    });
    emitToUser(ride.booking.travelerId, SocketEvent.BOOKING_UPDATE, { rideId, status: 'ACCEPTED' });
  }
  return updated;
};

// ─── Transfer Ride ────────────────────────────────────────────────────────────

export const transferRide = async (
  driverUserId: string, rideId: string, targetDriverProfileId: string,
) => {
  const fromDriver = await prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
  if (!fromDriver) throw new NotFoundError('Driver profile not found');

  const ride = await prisma.ride.findUnique({ where: { id: rideId } });
  if (!ride) throw new NotFoundError('Ride not found');
  if (ride.driverProfileId !== fromDriver.id) throw new ForbiddenError('You cannot transfer a ride not assigned to you');
  if (ride.status === 'IN_PROGRESS' || ride.status === 'COMPLETED')
    throw new AppError('Cannot transfer an active or completed ride', 400);

  const targetDriver = await prisma.driverProfile.findUnique({ where: { id: targetDriverProfileId } });
  if (!targetDriver) throw new NotFoundError('Target driver not found');
  if (!targetDriver.isOnline) throw new AppError('Target driver is currently offline', 400);
  if (targetDriver.verificationStatus !== 'VERIFIED')
    throw new AppError('Target driver is not verified', 400);

  // Proximity check via Redis
  if (targetDriver.userId) {
    const loc = await redisClient.get(`driver:location:${targetDriver.userId}`);
    if (loc) {
      const { lat, lng } = JSON.parse(loc);
      const distKm = haversineKm(lat, lng, ride.pickupLatitude, ride.pickupLongitude);
      if (distKm > 20) throw new AppError('Target driver is too far from the pickup location (>20km)', 400);
    }
  }

  const updated = await prisma.ride.update({
    where: { id: rideId },
    data: { driverProfileId: targetDriverProfileId, status: 'PENDING', transferredFrom: fromDriver.id },
  });

  await pushNotification(targetDriver.userId, {
    title: 'New Ride Transferred to You',
    body: 'A ride has been transferred to you',
    type: 'RIDE_TRANSFERRED',
    data: { rideId },
  });

  return updated;
};

// ─── Update Ride Status ───────────────────────────────────────────────────────

export const updateRideStatus = async (
  driverUserId: string,
  rideId: string,
  status: 'IN_PROGRESS' | 'COMPLETED',
  gpsCoords?: { lat: number; lng: number },
) => {
  const driver = await prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
  if (!driver) throw new NotFoundError('Driver profile not found');

  const ride = await prisma.ride.findUnique({
    where: { id: rideId },
    include: { booking: { select: { id: true, travelerId: true } } },
  });
  if (!ride) throw new NotFoundError('Ride not found');
  if (ride.driverProfileId !== driver.id) throw new ForbiddenError('This ride is not assigned to you');

  const validTransitions: Record<string, string[]> = {
    ACCEPTED: ['IN_PROGRESS'],
    IN_PROGRESS: ['COMPLETED'],
  };
  if (!validTransitions[ride.status]?.includes(status))
    throw new AppError(`Cannot transition ride from ${ride.status} to ${status}`, 400);

  const updated = await prisma.ride.update({
    where: { id: rideId },
    data: {
      status,
      ...(status === 'IN_PROGRESS' && { startedAt: new Date() }),
      ...(status === 'COMPLETED' && {
        completedAt: new Date(),
        ...(gpsCoords && { endGps: { lat: gpsCoords.lat, lng: gpsCoords.lng } }),
      }),
    },
  });

  if (ride.booking?.travelerId) {
    emitToUser(ride.booking.travelerId, SocketEvent.BOOKING_UPDATE, { rideId, status });
  }
  return updated;
};

// ─── Get My Rides ─────────────────────────────────────────────────────────────

export const getMyRides = async (driverUserId: string, status?: string, page = 1, limit = 20) => {
  const driver = await prisma.driverProfile.findUnique({ where: { userId: driverUserId } });
  if (!driver) throw new NotFoundError('Driver profile not found');
  const where: any = { driverProfileId: driver.id };
  if (status) where.status = status;
  const [items, total] = await Promise.all([
    prisma.ride.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }),
    prisma.ride.count({ where }),
  ]);
  return { items, total, page, limit };
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
