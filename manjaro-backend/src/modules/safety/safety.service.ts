import { prisma } from '../../config/database';
import { redis, CacheKeys } from '../../config/redis';
import { logger } from '../../config/logger';
import { AppError, NotFoundError } from '../../middleware/error.middleware';
import { broadcastPanicAlert } from '../../integrations/twilio/twilio.service';
import { reverseGeocode } from '../../integrations/googlemaps/googlemaps.service';
import { PanicPayload } from '@app-types/index';
import { getIO } from '../../sockets';
import { SocketEvent } from '@app-types/index';

// ============================================================
// PANIC BUTTON — Emergency Broadcast Service
// ============================================================

export const triggerPanic = async (
  userId: string,
  payload: PanicPayload
): Promise<object> => {
  const { bookingId, location, type } = payload;

  // Get user info
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, firstName: true, lastName: true, phone: true },
  });
  if (!user) throw new NotFoundError('User');

  let emergencyContacts: Array<{ name: string; phone: string; relationship?: string }> = [];
  let activeBooking = null;

  // If booking provided, fetch guide emergency contacts
  if (bookingId) {
    activeBooking = await prisma.booking.findFirst({
      where: { id: bookingId, travelerId: userId },
      include: {
        experienceItems: {
          include: {
            experience: {
              include: {
                guide: { select: { emergencyProviders: true } },
              },
            },
          },
        },
      },
    });

    if (activeBooking?.experienceItems?.[0]?.experience?.guide?.emergencyProviders) {
      const providers = activeBooking.experienceItems[0].experience.guide.emergencyProviders;
      emergencyContacts = Array.isArray(providers)
        ? (providers as Array<{ name: string; phone: string; relationship?: string }>)
        : [];
    }
  }

  // Resolve address if not provided
  let locationAddress = location.address;
  if (!locationAddress) {
    locationAddress =
      (await reverseGeocode(location.latitude, location.longitude)) ?? undefined;
  }

  // Create panic alert record
  const panicAlert = await prisma.panicAlert.create({
    data: {
      userId,
      bookingId: bookingId ?? undefined,
      type,
      latitude: location.latitude,
      longitude: location.longitude,
      locationName: locationAddress,
      notifiedContacts: emergencyContacts,
    },
  });

  // Set active panic flag in Redis
  if (bookingId) {
    await redis.setex(CacheKeys.panicActive(bookingId), 86400, '1');

    // Lock escrow immediately
    await prisma.booking.update({
      where: { id: bookingId },
      data: { escrowStatus: 'DISPUTE_HOLD' },
    }).catch(() => {});
  }

  const travelerName = `${user.firstName} ${user.lastName}`;

  // Broadcast SMS to emergency contacts
  let smsResult = { sent: [] as string[], failed: [] as string[] };
  if (emergencyContacts.length > 0) {
    smsResult = await broadcastPanicAlert(
      travelerName,
      { latitude: location.latitude, longitude: location.longitude, address: locationAddress },
      emergencyContacts,
      activeBooking?.bookingRef
    );
  }

  // Also send to platform admin via WebSocket
  const io = getIO();
  io.to('admin-room').emit(SocketEvent.PANIC_ALERT, {
    alertId: panicAlert.id,
    userId,
    travelerName,
    bookingId,
    location: { ...location, address: locationAddress },
    type,
    timestamp: new Date().toISOString(),
  });

  // Update panic alert with SMS log
  await prisma.panicAlert.update({
    where: { id: panicAlert.id },
    data: {
      smsLog: {
        sent: smsResult.sent,
        failed: smsResult.failed,
        timestamp: new Date().toISOString(),
      },
    },
  });

  logger.warn('PANIC ALERT TRIGGERED', {
    alertId: panicAlert.id,
    userId,
    bookingId,
    type,
    smsSent: smsResult.sent.length,
    smsFailed: smsResult.failed.length,
  });

  return {
    alertId: panicAlert.id,
    status: 'BROADCAST_SENT',
    contactsNotified: smsResult.sent.length,
    locationResolved: locationAddress,
  };
};

// ============================================================
// Resolve Panic Alert (Admin)
// ============================================================

export const resolvePanic = async (
  alertId: string,
  adminId: string
): Promise<void> => {
  const alert = await prisma.panicAlert.findUnique({ where: { id: alertId } });
  if (!alert) throw new NotFoundError('Panic alert');

  await prisma.panicAlert.update({
    where: { id: alertId },
    data: {
      isResolved: true,
      resolvedAt: new Date(),
      resolvedBy: adminId,
    },
  });

  if (alert.bookingId) {
    await redis.del(CacheKeys.panicActive(alert.bookingId));
  }

  const io = getIO();
  io.to('admin-room').emit(SocketEvent.SOS_RESOLVED, { alertId });
};

// ============================================================
// Get SOS Location (Admin Real-Time)
// ============================================================

export const getSosLocation = async (alertId: string): Promise<object> => {
  const alert = await prisma.panicAlert.findUnique({
    where: { id: alertId },
    include: {
      user: { select: { firstName: true, lastName: true, phone: true } },
      booking: { select: { bookingRef: true } },
    },
  });

  if (!alert) throw new NotFoundError('SOS Alert');

  // Try Redis for latest GPS from socket
  let liveLocation = null;
  if (alert.userId) {
    const socketLoc = await redis.get(`live-location:${alert.userId}`);
    if (socketLoc) liveLocation = JSON.parse(socketLoc);
  }

  return {
    alertId: alert.id,
    traveler: alert.user,
    bookingRef: alert.booking?.bookingRef,
    staticLocation: {
      latitude: alert.latitude,
      longitude: alert.longitude,
      address: alert.locationName,
    },
    liveLocation,
    type: alert.type,
    isResolved: alert.isResolved,
    createdAt: alert.createdAt,
  };
};
