import { prisma } from '../../config/database';
import { Decimal } from '@prisma/client/runtime/library';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { AppError, NotFoundError } from '../../middleware/error.middleware';
import { BundleBookingPayload, PricingResult } from '@app-types/index';
import { calculateRidePrice } from '../../integrations/googlemaps/googlemaps.service';
import { lockFundsForBooking, initiateRefund } from '../../integrations/thunes/thunes.service';
import { EscrowService } from './escrow.service';
import { BookingStatus, EscrowStatus } from '@prisma/client';

// ============================================================
// Booking Reference Generator
// ============================================================
const generateBookingRef = (): string => {
  const prefix = 'MNJ';
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${random}`;
};

// ============================================================
// STEP 1: Calculate Bundle Pricing
// ============================================================

export const calculateBundlePrice = async (
  payload: BundleBookingPayload,
  travelerId: string
): Promise<PricingResult> => {
  const breakdown: PricingResult['breakdown'] = [];

  // Safe defaults
  const participants = payload.participants ?? [{ name: 'Guest 1' }];
  const stays = payload.stays ?? [];
  const rides = payload.rides ?? [];

  // Fetch experience
  const experience = await prisma.experience.findUnique({
    where: { id: payload.tripId },
  });
  if (!experience) throw new NotFoundError('Experience');
  if (experience.status !== 'LIVE') throw new AppError('This experience is not currently available', 400);

  const experiencePrice = new Decimal(experience.basePrice).mul(participants.length).toNumber();
  breakdown.push({
    type: 'experience',
    label: experience.title,
    amount: experiencePrice,
    quantity: participants.length,
    unitPrice: new Decimal(experience.basePrice).toNumber(),
  });

  // Calculate accommodation total
  let accommodationTotal = 0;
  for (const stay of stays) {
    const room = await prisma.room.findFirst({
      where: { id: stay.roomId, isActive: true },
    });
    if (!room) throw new NotFoundError(`Room ${stay.roomId}`);
    if (room.availableInventory < 1)
      throw new AppError(`Room ${room.name} is fully booked`);

    const checkIn = new Date(stay.checkInDate);
    const checkOut = new Date(stay.checkOutDate);
    const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
    if (nights <= 0) throw new AppError('Check-out must be after check-in');

    const roomTotal = new Decimal(room.pricePerNight).mul(nights).toNumber();
    accommodationTotal += roomTotal;

    breakdown.push({
      type: 'stay',
      label: `${room.name} × ${nights} night(s)`,
      amount: roomTotal,
      quantity: nights,
      unitPrice: Number(room.pricePerNight),
    });
  }

  // Calculate ride totals
  let ridesTotal = 0;
  for (const rideSelection of rides) {
    const driver = await prisma.driverProfile.findUnique({
      where: { userId: rideSelection.driverId },
    });
    if (!driver || !driver.isOnline) throw new AppError(`Driver ${rideSelection.driverId} is unavailable`);

    const pricing = await calculateRidePrice({
      driverHome: {
        latitude: driver.homeLatitude!,
        longitude: driver.homeLongitude!,
      },
      pickupLocation: {
        latitude: rideSelection.pickupLatitude,
        longitude: rideSelection.pickupLongitude,
      },
      dropoffLocation: {
        latitude: experience.latitude!,
        longitude: experience.longitude!,
      },
      pricePerKm: Number(driver.pricePerKm),
      isRoundTrip: rideSelection.isRoundTrip,
    });

    ridesTotal += pricing.finalPrice;
    breakdown.push({
      type: 'ride',
      label: `Driver ride (${pricing.totalDistanceKm.toFixed(1)} km${rideSelection.isRoundTrip ? ', round-trip' : ''})`,
      amount: pricing.finalPrice,
    });
  }

  const subtotal = experiencePrice + accommodationTotal + ridesTotal;
  const platformFee = new Decimal(subtotal)
    .mul(new Decimal(env.PLATFORM_COMMISSION_RATE))
    .add(new Decimal(env.PLATFORM_SERVICE_FEE))
    .toDecimalPlaces(0)
    .toNumber();
  const totalAmount = subtotal + platformFee;

  breakdown.push({
    type: 'fee',
    label: `Platform service fee (${(env.PLATFORM_COMMISSION_RATE * 100).toFixed(0)}%)`,
    amount: platformFee,
  });

  return {
    experiencePrice,
    accommodationTotal,
    ridesTotal,
    subtotal,
    platformFee,
    totalAmount,
    currency: 'NGN',
    breakdown,
  };
};

// ============================================================
// STEP 2: Create Bundle Booking (Atomic Transaction)
// ============================================================

export const createBundleBooking = async (
  payload: BundleBookingPayload,
  travelerId: string
): Promise<{ booking: object; paymentRef: string }> => {
  // Safe defaults
  const participants = payload.participants ?? [{ name: 'Guest 1' }];
  const stays = payload.stays ?? [];
  const rides = payload.rides ?? [];
  const scheduledDate = payload.scheduledDate || new Date(Date.now() + 86400000).toISOString();

  const pricing = await calculateBundlePrice(payload, travelerId);

  const bookingRef = generateBookingRef();
  const paymentRef = uuidv4();

  const booking = await prisma.$transaction(async (tx) => {
    // Fetch experience for date
    const experience = await tx.experience.findUnique({
      where: { id: payload.tripId },
    });
    if (!experience) throw new NotFoundError('Experience');

    // Create booking header
    const newBooking = await tx.booking.create({
      data: {
        travelerId,
        bookingRef,
        status: 'PENDING_PAYMENT',
        escrowStatus: 'HELD',
        experiencePrice: new Decimal(pricing.experiencePrice),
        accommodationTotal: new Decimal(pricing.accommodationTotal),
        ridesTotal: new Decimal(pricing.ridesTotal),
        subtotal: new Decimal(pricing.subtotal),
        platformFee: new Decimal(pricing.platformFee),
        totalAmount: new Decimal(pricing.totalAmount),
        currency: pricing.currency,
        paymentRef,
        startDate: new Date(scheduledDate),
        metadata: { pricing, breakdown: pricing.breakdown },
      },
    });

    // Book experience
    await tx.bookingExperience.create({
      data: {
        bookingId: newBooking.id,
        experienceId: payload.tripId,
        participants: participants,
        participantCount: participants.length,
        unitPrice: experience.basePrice,
        totalPrice: new Decimal(pricing.experiencePrice),
        scheduledDate: new Date(scheduledDate),
      },
    });

    // Book stays
    for (const stay of stays) {
      const room = await tx.room.findUnique({ where: { id: stay.roomId } });
      if (!room) throw new NotFoundError('Room');

      const checkIn = new Date(stay.checkInDate);
      const checkOut = new Date(stay.checkOutDate);
      const nights = Math.ceil((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24));
      const totalPrice = new Decimal(room.pricePerNight).mul(nights);

      await tx.stayReservation.create({
        data: {
          bookingId: newBooking.id,
          roomId: stay.roomId,
          guestCount: stay.guestCount,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          nights,
          pricePerNight: room.pricePerNight,
          totalPrice: totalPrice,
          status: 'PENDING',
        },
      });

      // Decrement room inventory
      await tx.room.update({
        where: { id: stay.roomId },
        data: { availableInventory: { decrement: 1 } },
      });
    }

    // Book rides
    for (const rideSelection of rides) {
      const driver = await tx.driverProfile.findUnique({
        where: { userId: rideSelection.driverId },
      });
      if (!driver) throw new NotFoundError('Driver');

      const ridePricing = await calculateRidePrice({
        driverHome: { latitude: driver.homeLatitude!, longitude: driver.homeLongitude! },
        pickupLocation: { latitude: rideSelection.pickupLatitude, longitude: rideSelection.pickupLongitude },
        dropoffLocation: { latitude: experience.latitude!, longitude: experience.longitude! },
        pricePerKm: Number(driver.pricePerKm),
        isRoundTrip: rideSelection.isRoundTrip,
      });

      await tx.ride.create({
        data: {
          bookingId: newBooking.id,
          driverProfileId: driver.id,
          pickupLatitude: rideSelection.pickupLatitude,
          pickupLongitude: rideSelection.pickupLongitude,
          pickupAddress: rideSelection.pickupAddress,
          dropoffLatitude: experience.latitude!,
          dropoffLongitude: experience.longitude!,
          dropoffAddress: experience.locationAddress,
          isRoundTrip: rideSelection.isRoundTrip,
          distanceKm: ridePricing.totalDistanceKm,
          pricePerKm: driver.pricePerKm,
          totalPrice: new Decimal(ridePricing.finalPrice),
          status: 'PENDING',
        },
      });
    }

    return newBooking;
  });

  logger.info('Bundle booking created', { bookingRef, travelerId, amount: pricing.totalAmount });

  // In development, auto-confirm the booking since Thunes payment gateway is not configured
  if (env.NODE_ENV !== 'production') {
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: 'CONFIRMED',
        escrowStatus: 'HELD',
        escrowLockedAt: new Date(),
        metadata: {
          ...(booking.metadata as object),
          autoConfirmedAt: new Date().toISOString(),
          note: 'Auto-confirmed in development mode (Thunes not configured)',
        },
      },
    });
    await EscrowService.scheduleEscrowRelease(booking.id).catch(() => {});
    logger.info('Booking auto-confirmed (dev mode)', { bookingRef });
  }

  return {
    booking: {
      ...booking,
      status: env.NODE_ENV !== 'production' ? 'CONFIRMED' : 'PENDING_PAYMENT',
      pricing,
    },
    paymentRef,
  };
};

// ============================================================
// Confirm Booking Payment (after Thunes payment confirmed)
// ============================================================

export const confirmBookingPayment = async (
  bookingId: string,
  thunesTransactionId: string,
  travelerId: string
): Promise<void> => {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, travelerId },
  });

  if (!booking) throw new NotFoundError('Booking');
  if (booking.status !== 'PENDING_PAYMENT') {
    throw new AppError('Booking is not in pending payment state');
  }

  await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: 'CONFIRMED',
      escrowStatus: 'HELD',
      escrowLockedAt: new Date(),
      metadata: {
        ...(booking.metadata as object),
        thunesTransactionId,
        paymentConfirmedAt: new Date().toISOString(),
      },
    },
  });

  // Schedule escrow release job
  await EscrowService.scheduleEscrowRelease(bookingId);

  logger.info('Booking confirmed', { bookingId, thunesTransactionId });
};

// ============================================================
// Create Private Booking Request
// ============================================================

export const createPrivateBooking = async (
  travelerId: string,
  payload: {
    guideId: string;
    requirements: string;
    dateRange: { from: string; to: string };
  }
): Promise<object> => {
  const guide = await prisma.guideProfile.findUnique({
    where: { userId: payload.guideId },
  });
  if (!guide) throw new NotFoundError('Guide');
  if (guide.verificationStatus !== 'VERIFIED') throw new AppError('Guide is not verified', 400);

  const request = await prisma.privateBookingRequest.create({
    data: {
      travelerId,
      guideId: guide.id,
      requirements: payload.requirements,
      dateFrom: new Date(payload.dateRange.from),
      dateTo: new Date(payload.dateRange.to),
      status: 'REQUESTED',
    },
  });

  return request;
};

// ============================================================
// Mark Service Complete
// ============================================================

export const markServiceComplete = async (
  bookingId: string,
  serviceType: 'experience' | 'stay' | 'ride',
  userId: string,
  subResourceId?: string
): Promise<void> => {
  await prisma.$transaction(async (tx) => {
    switch (serviceType) {
      case 'experience': {
        const item = await tx.bookingExperience.findFirst({
          where: { bookingId },
        });
        if (!item) throw new NotFoundError('Experience booking item');
        await tx.bookingExperience.update({
          where: { id: item.id },
          data: { isCompleted: true, completedAt: new Date() },
        });
        break;
      }
      case 'stay': {
        if (!subResourceId) throw new AppError('Reservation ID required');
        await tx.stayReservation.update({
          where: { id: subResourceId, bookingId },
          data: { status: 'CHECKED_OUT', completedAt: new Date() },
        });
        break;
      }
      case 'ride': {
        if (!subResourceId) throw new AppError('Ride ID required');
        await tx.ride.update({
          where: { id: subResourceId, bookingId },
          data: { status: 'COMPLETED', completedAt: new Date() },
        });
        break;
      }
    }

    // Check if ALL services are complete
    const [expItems, stays, rides] = await Promise.all([
      tx.bookingExperience.count({ where: { bookingId, isCompleted: false } }),
      tx.stayReservation.count({
        where: { bookingId, status: { notIn: ['CHECKED_OUT', 'CANCELLED'] } },
      }),
      tx.ride.count({
        where: { bookingId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
      }),
    ]);

    if (expItems === 0 && stays === 0 && rides === 0) {
      const disputeWindowEnd = new Date(Date.now() + env.DISPUTE_WINDOW_HOURS * 3600 * 1000);
      await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          disputeWindowEnd,
        },
      });
      logger.info('All services complete, dispute window opened', { bookingId });
    }
  });
};

// ============================================================
// Cancel Booking
// ============================================================

export const cancelBooking = async (
  bookingId: string,
  userId: string,
  reason: string
): Promise<void> => {
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      travelerId: userId,
      status: { in: ['CONFIRMED', 'PENDING_PAYMENT'] },
    },
    include: { stayReservations: true, rides: true },
  });

  if (!booking) throw new NotFoundError('Booking');

  await prisma.$transaction(async (tx) => {
    await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancellationReason: reason,
        escrowStatus: 'REFUNDED',
      },
    });

    // Restore room inventory
    for (const reservation of booking.stayReservations) {
      await tx.room.update({
        where: { id: reservation.roomId },
        data: { availableInventory: { increment: reservation.guestCount } },
      });
      await tx.stayReservation.update({
        where: { id: reservation.id },
        data: { status: 'CANCELLED' },
      });
    }

    // Cancel rides
    for (const ride of booking.rides) {
      await tx.ride.update({
        where: { id: ride.id },
        data: { status: 'CANCELLED' },
      });
    }
  });

  // Trigger Thunes refund if payment was made
  if (booking.paymentRef && booking.status === 'CONFIRMED') {
    const txRecord = await prisma.walletTransaction.findFirst({
      where: { bookingId: booking.id, type: 'PAYMENT' },
    });
    if (txRecord?.externalRef) {
      await initiateRefund(txRecord.externalRef, reason).catch((err) =>
        logger.error('Refund initiation failed', { bookingId, error: err })
      );
    }
  }
};

// ============================================================
// Get Booking by ID
// ============================================================

export const getBookingById = async (
  bookingId: string,
  userId: string
): Promise<object> => {
  const booking = await prisma.booking.findFirst({
    where: {
      id: bookingId,
      OR: [{ travelerId: userId }],
    },
    include: {
      experienceItems: { include: { experience: true } },
      stayReservations: { include: { room: { include: { stayProvider: true } } } },
      rides: { include: { driverProfile: { include: { user: true } } } },
      dispute: true,
      reviews: true,
    },
  });

  if (!booking) throw new NotFoundError('Booking');
  return booking;
};
