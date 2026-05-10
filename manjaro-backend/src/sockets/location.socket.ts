import { Server as SocketServer, Socket } from 'socket.io';
import { redis } from '../config/redis';
import { prisma } from '../config/database';
import { logger } from '../config/logger';
import { SocketEvent } from '@app-types/index';

export const setupLocationSocket = (io: SocketServer, socket: Socket): void => {
  const userId = socket.data.userId as string;
  const role = socket.data.role as string;

  if (role !== 'DRIVER') return;

  // Driver sends live location
  socket.on(SocketEvent.DRIVER_LOCATION, async (data: {
    latitude: number;
    longitude: number;
    heading?: number;
    speed?: number;
    bookingId?: string;
  }) => {
    const locationPayload = {
      userId,
      ...data,
      timestamp: new Date().toISOString(),
    };

    // Store latest location in Redis (TTL 5 minutes)
    await redis.setex(
      `live-location:${userId}`,
      300,
      JSON.stringify(locationPayload)
    );

    // Also update driver profile in DB (throttled via Redis)
    const throttleKey = `location-db-update:${userId}`;
    const shouldUpdate = !(await redis.exists(throttleKey));

    if (shouldUpdate) {
      await prisma.driverProfile.updateMany({
        where: { userId },
        data: {
          currentLatitude: data.latitude,
          currentLongitude: data.longitude,
          lastLocationAt: new Date(),
        },
      }).catch(() => {});

      await redis.setex(throttleKey, 30, '1'); // Throttle DB updates to once per 30s
    }

    // If linked to a booking, emit to traveler(s)
    if (data.bookingId) {
      const booking = await prisma.booking.findUnique({
        where: { id: data.bookingId },
        select: { travelerId: true },
      });

      if (booking) {
        io.to(`user:${booking.travelerId}`).emit(SocketEvent.DRIVER_LOCATION, {
          driverId: userId,
          bookingId: data.bookingId,
          ...data,
        });
      }
    }
  });

  // Driver goes online
  socket.on(SocketEvent.DRIVER_ONLINE, async (data: {
    latitude: number;
    longitude: number;
  }) => {
    await prisma.driverProfile.updateMany({
      where: { userId },
      data: {
        isOnline: true,
        currentLatitude: data.latitude,
        currentLongitude: data.longitude,
        lastLocationAt: new Date(),
      },
    });

    // Add to online drivers set in Redis with geospatial index
    await redis.geoadd('drivers:geo', data.longitude, data.latitude, userId);

    logger.info('Driver came online', { userId, ...data });
    io.emit(SocketEvent.DRIVER_ONLINE, { driverId: userId });
  });

  // Driver goes offline
  socket.on(SocketEvent.DRIVER_OFFLINE, async () => {
    await prisma.driverProfile.updateMany({
      where: { userId },
      data: { isOnline: false },
    });

    await redis.zrem('drivers:geo', userId);
    logger.info('Driver went offline', { userId });
    io.emit(SocketEvent.DRIVER_OFFLINE, { driverId: userId });
  });
};
