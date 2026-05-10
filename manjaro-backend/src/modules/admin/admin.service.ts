import { prisma } from '@config/database';
import { redisClient } from '@config/redis';
import { AppError, NotFoundError, ConflictError } from '@middleware/error.middleware';
import { sendgridService } from '@integrations/sendgrid/sendgrid.service';
import { sendSms } from '@integrations/twilio/twilio.service';
import { logger } from '@config/logger';
import crypto from 'crypto';
import { UserRole, UserStatus } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`.trim();

// ─── Staff Management ─────────────────────────────────────────────────────────

export const addStaff = async (data: {
  firstName: string; lastName: string; email: string;
  role: 'ADMIN' | 'SUPER_ADMIN'; region?: string; jurisdiction?: string;
}) => {
  const exists = await prisma.user.findUnique({ where: { email: data.email } });
  if (exists) throw new ConflictError('A user with this email already exists');

  const tempPassword = crypto.randomBytes(12).toString('hex');
  const argon2 = await import('argon2');
  const hashedPw = await argon2.hash(tempPassword, { type: argon2.argon2id });

  const user = await prisma.user.create({
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      email: data.email,
      passwordHash: hashedPw,
      role: data.role as UserRole,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      staffProfile: { create: { region: data.region, jurisdiction: data.jurisdiction } },
      wallet: { create: { availableBalance: 0, currency: 'USD' } },
    },
    select: { id: true, firstName: true, lastName: true, email: true, role: true },
  });

  // Fire-and-forget — don't fail staff creation if email service isn't configured
  sendgridService.sendStaffInviteEmail(data.email, fullName(user), tempPassword).catch(() => {});
  return { ...user, name: fullName(user) };
};

export const editStaff = async (staffId: string, updates: { role?: string; jurisdiction?: string }) => {
  const user = await prisma.user.findUnique({ where: { id: staffId } });
  if (!user) throw new NotFoundError('Staff member not found');
  return prisma.user.update({
    where: { id: staffId },
    data: {
      ...(updates.role && { role: updates.role as UserRole }),
      ...(updates.jurisdiction && { staffProfile: { update: { jurisdiction: updates.jurisdiction } } }),
    },
  });
};

export const deleteStaff = async (staffId: string) => {
  const user = await prisma.user.findUnique({ where: { id: staffId } });
  if (!user) throw new NotFoundError('Staff member not found');
  if (!['ADMIN', 'SUPER_ADMIN'].includes(user.role))
    throw new AppError('User is not a staff member', 400);
  await prisma.userSession.deleteMany({ where: { userId: staffId } });
  await prisma.user.update({ where: { id: staffId }, data: { status: UserStatus.SUSPENDED } });
  return { success: true };
};

// ─── User Management ──────────────────────────────────────────────────────────

export const listUsers = async (params: {
  role?: string; status?: string; q?: string; page?: number; limit?: number;
}) => {
  const { role, status, q, page = 1, limit = 20 } = params;
  const where: any = {};
  if (role) where.role = role;
  if (status) where.status = status;
  if (q) where.OR = [
    { firstName: { contains: q, mode: 'insensitive' } },
    { lastName: { contains: q, mode: 'insensitive' } },
    { email: { contains: q, mode: 'insensitive' } },
  ];
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' },
      select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true, createdAt: true, avatarUrl: true },
    }),
    prisma.user.count({ where }),
  ]);
  return { items: items.map((u) => ({ ...u, name: fullName(u) })), total, page, limit };
};

export const exportUsers = async (filter: Record<string, any>) => {
  const users = await prisma.user.findMany({
    where: filter, take: 10000,
    select: { id: true, firstName: true, lastName: true, email: true, role: true, status: true, createdAt: true },
  });
  const headers = ['ID', 'Name', 'Email', 'Role', 'Status', 'Joined'];
  const rows = users.map((u) => [u.id, fullName(u), u.email, u.role, u.status, u.createdAt.toISOString()]);
  return [headers, ...rows].map((r) => r.join(',')).join('\n');
};

export const actOnUser = async (
  adminId: string, userId: string, action: 'suspend' | 'ban' | 'activate', reason: string,
  fingerprint?: { deviceId?: string; paymentFingerprint?: string },
) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError('User not found');
  const statusMap = { suspend: UserStatus.SUSPENDED, ban: UserStatus.BANNED, activate: UserStatus.ACTIVE };
  await prisma.user.update({ where: { id: userId }, data: { status: statusMap[action] } });

  if (action === 'ban') {
    const emailHash = crypto.createHash('sha256').update(user.email.toLowerCase()).digest('hex');
    const deviceHash = fingerprint?.deviceId
      ? crypto.createHash('sha256').update(fingerprint.deviceId).digest('hex') : null;
    const paymentHash = fingerprint?.paymentFingerprint
      ? crypto.createHash('sha256').update(fingerprint.paymentFingerprint).digest('hex') : null;

    await prisma.blacklistEntry.create({
      data: {
        bannedUserId: userId,
        emailHash,
        deviceIdHash: deviceHash,
        paymentFingerprint: paymentHash,
        reason,
        bannedByAdminId: adminId,
      },
    });
    await prisma.userSession.deleteMany({ where: { userId } });
    logger.warn(`User ${userId} banned by admin ${adminId}. Reason: ${reason}`);
  }
  return { userId, newStatus: statusMap[action], action };
};

// ─── KYC ─────────────────────────────────────────────────────────────────────

export const approveKyc = async (
  adminId: string, entityType: 'guide' | 'driver' | 'stay', entityId: string,
  step: string, status: 'VERIFIED' | 'REJECTED', rejectionReason?: string,
) => {
  await prisma.kycDocument.updateMany({
    where: { userId: entityId, documentType: step as any },
    data: { status: status as any, reviewedBy: adminId, ...(rejectionReason && { rejectionReason }) },
  });

  const allDocs = await prisma.kycDocument.findMany({ where: { userId: entityId } });
  const verificationStatus = status === 'REJECTED' ? 'REJECTED'
    : allDocs.length > 0 && allDocs.every((d) => d.status === 'VERIFIED') ? 'VERIFIED' : 'PENDING';

  if (entityType === 'guide') await prisma.guideProfile.updateMany({ where: { userId: entityId }, data: { verificationStatus: verificationStatus as any } });
  else if (entityType === 'driver') await prisma.driverProfile.updateMany({ where: { userId: entityId }, data: { verificationStatus: verificationStatus as any } });
  else await prisma.stayProviderProfile.updateMany({ where: { userId: entityId }, data: { verificationStatus: verificationStatus as any } });

  if (verificationStatus === 'VERIFIED') {
    const u = await prisma.user.findUnique({ where: { id: entityId }, select: { email: true, firstName: true, lastName: true } });
    // Fire-and-forget — don't fail KYC approval if email service isn't configured
    if (u) sendgridService.sendKycApprovedEmail(u.email, fullName(u)).catch(() => {});
  }
  return { entityId, step, verificationStatus };
};

// ─── Listings ─────────────────────────────────────────────────────────────────

export const toggleListingVisibility = async (
  listingId: string, listingType: 'experience' | 'room', visibility: 'live' | 'removed',
) => {
  if (listingType === 'experience') {
    return prisma.experience.update({ where: { id: listingId }, data: { status: visibility === 'live' ? 'LIVE' : 'SUSPENDED' } });
  }
  return prisma.room.update({ where: { id: listingId }, data: { isActive: visibility === 'live' } });
};

// ─── Logistics Fund Requests ──────────────────────────────────────────────────

export const actOnFundRequest = async (
  adminId: string, requestId: string, action: 'approved' | 'rejected', amount?: number,
) => {
  const request = await prisma.logisticsRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new NotFoundError('Fund request not found');
  if (request.status !== 'PENDING') throw new AppError('Request already processed', 409);

  const updated = await prisma.logisticsRequest.update({
    where: { id: requestId },
    data: { status: action === 'approved' ? 'APPROVED' : 'REJECTED', reviewedBy: adminId, reviewedAt: new Date() },
  });

  if (action === 'approved' && amount) {
    const wallet = await prisma.wallet.findUnique({ where: { userId: request.requesterId } });
    if (wallet) {
      const decimalAmount = new Decimal(amount);
      const newBalance = new Decimal(wallet.availableBalance).add(decimalAmount);
      const updated = await prisma.wallet.updateMany({
        where: { id: wallet.id, version: wallet.version },
        data: { availableBalance: { increment: decimalAmount }, version: { increment: 1 } },
      });
      if (updated.count === 0) throw new AppError('Wallet was modified concurrently, please retry', 409);
      await prisma.walletTransaction.create({
        data: {
          walletId: wallet.id, userId: request.requesterId,
          type: 'LOGISTICS_ADVANCE', amount: decimalAmount,
          balanceBefore: wallet.availableBalance,
          balanceAfter: newBalance,
          reference: `LOGISTICS-${requestId}-${Date.now()}`,
          description: `Logistics fund approved: ${request.type}`,
        },
      });
    }
  }
  return updated;
};

// ─── Dispute Mediation ────────────────────────────────────────────────────────

export const getDisputeEvidence = async (disputeId: string) => {
  const dispute = await prisma.dispute.findUnique({
    where: { id: disputeId },
    include: {
      booking: {
        include: {
          experienceItems: { include: { experience: { select: { title: true } } } },
          rides: { select: { id: true, status: true, startedAt: true, completedAt: true, startGps: true, endGps: true } },
          stayReservations: { select: { id: true, status: true, checkInDate: true, checkOutDate: true } },
          traveler: { select: { id: true, firstName: true, lastName: true, email: true } },
        },
      },
      raisedBy: { select: { firstName: true, lastName: true } },
    },
  });
  if (!dispute) throw new NotFoundError('Dispute not found');

  const chatHistory = await prisma.message.findMany({
    where: {
      senderId: dispute.booking.travelerId,
      createdAt: { lte: dispute.createdAt },
    },
    orderBy: { createdAt: 'asc' },
    take: 100,
    select: { senderId: true, content: true, createdAt: true },
  });

  const rideGpsLogs = await redisClient.lrange(`gps:logs:${dispute.bookingId}`, 0, -1).catch(() => [] as string[]);

  const ridesCompleted = dispute.booking.rides.every((r) => r.status === 'COMPLETED');
  const staysCompleted = dispute.booking.stayReservations.every((s) => s.status === 'CHECKED_OUT');

  let suggestedWinner: string | null = null;
  let suggestionReason = '';
  if (ridesCompleted && staysCompleted) {
    suggestedWinner = 'PROVIDER';
    suggestionReason = 'All services marked complete before dispute was raised';
  } else {
    suggestedWinner = 'TRAVELER';
    suggestionReason = 'Not all services were completed — refund likely warranted';
  }

  return {
    dispute,
    evidence: {
      chatHistory,
      rideGpsLogs: rideGpsLogs.map((l) => { try { return JSON.parse(l); } catch { return l; } }),
      bookingTimeline: {
        created: dispute.booking.createdAt,
        rides: dispute.booking.rides,
        stays: dispute.booking.stayReservations,
      },
    },
    aiSuggestion: { suggestedWinner, suggestionReason },
  };
};

export const resolveDispute = async (
  adminId: string, disputeId: string,
  resolution: 'RESOLVED_PROVIDER' | 'RESOLVED_TRAVELER' | 'CLOSED', notes: string,
) => {
  const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
  if (!dispute) throw new NotFoundError('Dispute not found');

  const updated = await prisma.dispute.update({
    where: { id: disputeId },
    data: { status: resolution, mediationNotes: notes, resolvedBy: adminId, resolvedAt: new Date() },
  });

  const escrow = await import('@modules/bookings/escrow.service');
  if (resolution === 'RESOLVED_PROVIDER') {
    await escrow.EscrowService.releaseEscrow(dispute.bookingId, adminId);
  } else if (resolution === 'RESOLVED_TRAVELER') {
    await escrow.EscrowService.refundEscrow(dispute.bookingId, 'Dispute resolved in traveller\'s favour', adminId);
  }
  return updated;
};

// ─── Broadcast ────────────────────────────────────────────────────────────────

export const broadcastMessage = async (params: {
  channel: 'email' | 'sms' | 'both';
  target: 'all' | 'guides' | 'drivers' | 'travelers';
  message: string; subject?: string;
}) => {
  const roleMap: Record<string, UserRole> = {
    guides: UserRole.GUIDE, drivers: UserRole.DRIVER, travelers: UserRole.TRAVELER,
  };
  const where: any = { status: UserStatus.ACTIVE };
  if (params.target !== 'all') where.role = roleMap[params.target];

  const users = await prisma.user.findMany({
    where, take: 5000,
    select: { email: true, phone: true, firstName: true, lastName: true },
  });

  let emailCount = 0, smsCount = 0;
  if (params.channel === 'email' || params.channel === 'both') {
    // Fire-and-forget — don't fail broadcast if email service isn't configured
    sendgridService.sendBroadcastEmail(
      users.map((u) => u.email),
      params.subject ?? 'Announcement from Manjaro',
      params.message,
    );
    emailCount = users.length;
  }
  if (params.channel === 'sms' || params.channel === 'both') {
    const phones = users.map((u) => u.phone).filter(Boolean) as string[];
    for (const phone of phones) {
      await sendSms(phone, params.message).catch(() => {});
    }
    smsCount = phones.length;
  }
  return { emailCount, smsCount, target: params.target };
};

// ─── Payment Settings (key-value store) ──────────────────────────────────────

export const updateFeeSettings = async (settings: {
  commissionRate?: number; serviceFee?: number; escrowReleaseDays?: number;
}) => {
  const results = [];
  if (settings.commissionRate !== undefined) {
    results.push(await prisma.platformSettings.upsert({
      where: { key: 'commission_rate' },
      update: { value: { rate: settings.commissionRate, unit: 'percent' } },
      create: { key: 'commission_rate', value: { rate: settings.commissionRate, unit: 'percent' }, description: 'Platform commission (%)' },
    }));
  }
  if (settings.serviceFee !== undefined) {
    results.push(await prisma.platformSettings.upsert({
      where: { key: 'service_fee' },
      update: { value: { amount: settings.serviceFee, unit: 'percent' } },
      create: { key: 'service_fee', value: { amount: settings.serviceFee, unit: 'percent' }, description: 'Service fee (%)' },
    }));
  }
  if (settings.escrowReleaseDays !== undefined) {
    results.push(await prisma.platformSettings.upsert({
      where: { key: 'escrow_release_hours' },
      update: { value: { hours: settings.escrowReleaseDays * 24 } },
      create: { key: 'escrow_release_hours', value: { hours: settings.escrowReleaseDays * 24 }, description: 'Escrow release hours' },
    }));
  }
  return results;
};

// ─── Support Tickets ──────────────────────────────────────────────────────────

export const listTickets = async (status?: string, page = 1, limit = 20) => {
  const where: any = {};
  if (status) where.status = status;
  const [items, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' },
    }),
    prisma.supportTicket.count({ where }),
  ]);
  return { items, total, page, limit };
};

export const resolveTicket = async (adminId: string, ticketId: string) => {
  const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
  if (!ticket) throw new NotFoundError('Ticket not found');
  return prisma.supportTicket.update({
    where: { id: ticketId },
    data: { status: 'RESOLVED', resolvedBy: adminId, resolvedAt: new Date() },
  });
};

// ─── Dashboard Stats ──────────────────────────────────────────────────────────

export const getDashboardStats = async () => {
  const [
    totalUsers, totalGuides, totalDrivers, totalStays,
    activeBookings, completedBookings, pendingKyc, openDisputes,
    totalRevenue, activeSos, recentAlerts,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.guideProfile.count(),
    prisma.driverProfile.count(),
    prisma.stayProviderProfile.count(),
    prisma.booking.count({ where: { status: { in: ['CONFIRMED', 'IN_PROGRESS'] } } }),
    prisma.booking.count({ where: { status: 'COMPLETED' } }),
    prisma.kycDocument.count({ where: { status: 'PENDING' } }),
    prisma.dispute.count({ where: { status: 'OPEN' } }),
    prisma.walletTransaction.aggregate({ _sum: { amount: true }, where: { type: 'PLATFORM_FEE' } }),
    prisma.panicAlert.count({ where: { isResolved: false } }),
    prisma.panicAlert.findMany({
      where: { isResolved: false },
      take: 8,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { firstName: true, lastName: true } } },
    }),
  ]);

  return {
    totalUsers,
    totalGuides,
    totalDrivers,
    totalStays,
    activeBookings,
    activeTrips: activeBookings,
    completedBookings,
    totalBookings: activeBookings + completedBookings,
    pendingKyc,
    openDisputes,
    totalRevenue: Number(totalRevenue._sum.amount ?? 0),
    activeSos,
    recentAlerts: recentAlerts.map(a => ({
      id: a.id,
      title: `SOS Alert — ${a.user?.firstName ?? 'Unknown'} ${a.user?.lastName ?? ''}`.trim(),
      description: `Type: ${a.type}`,
      type: 'critical',
      severity: 'HIGH',
      createdAt: a.createdAt,
    })),
  };
};
