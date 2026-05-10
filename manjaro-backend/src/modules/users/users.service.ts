import { prisma } from '@config/database';
import { redisClient, CacheKeys } from '@config/redis';
import { NotFoundError } from '@middleware/error.middleware';
import { backblazeService, StorageFolder } from '@integrations/backblaze/backblaze.service';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fullName = (u: { firstName: string; lastName: string }) =>
  `${u.firstName} ${u.lastName}`.trim();

// ─── Profile ──────────────────────────────────────────────────────────────────

export const getProfile = async (userId: string) => {
  const cacheKey = CacheKeys.userSession(userId);
  const cached = await redisClient.get(cacheKey).catch(() => null);
  if (cached) return JSON.parse(cached);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true, firstName: true, lastName: true,
      email: true, phone: true, avatarUrl: true,
      role: true, status: true, createdAt: true,
      guideProfile: { select: { verificationStatus: true, rating: true } },
      driverProfile: { select: { verificationStatus: true, rating: true } },
      stayProviderProfile: { select: { verificationStatus: true, rating: true } },
      wallet: { select: { availableBalance: true, pendingBalance: true, currency: true } },
    },
  });
  if (!user) throw new NotFoundError('User not found');

  const result = { ...user, name: fullName(user) };
  await redisClient.set(cacheKey, JSON.stringify(result), 'EX', 300).catch(() => {});
  return result;
};

export const updateProfile = async (
  userId: string,
  updates: { firstName?: string; lastName?: string; phone?: string },
) => {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(updates.firstName && { firstName: updates.firstName }),
      ...(updates.lastName && { lastName: updates.lastName }),
      ...(updates.phone && { phone: updates.phone }),
    },
    select: { id: true, firstName: true, lastName: true, email: true, phone: true, avatarUrl: true, role: true },
  });
  await redisClient.del(CacheKeys.userSession(userId)).catch(() => {});
  return { ...user, name: fullName(user) };
};

export const updateAvatar = async (
  userId: string,
  oldAvatarUrl: string | null,
  buffer: Buffer,
  mimeType: string,
) => {
  if (oldAvatarUrl && backblazeService.isValidBackblazeUrl(oldAvatarUrl)) {
    const key = backblazeService.extractKeyFromUrl(oldAvatarUrl);
    if (key) await backblazeService.deleteFile(key).catch(() => {});
  }
  const { url } = await backblazeService.uploadFile(buffer, mimeType, StorageFolder.AVATARS, userId);
  await prisma.user.update({ where: { id: userId }, data: { avatarUrl: url } });
  await redisClient.del(CacheKeys.userSession(userId)).catch(() => {});
  return { avatarUrl: url };
};

// ─── KYC ──────────────────────────────────────────────────────────────────────

export const getKycStatus = async (userId: string) => {
  return prisma.kycDocument.findMany({
    where: { userId },
    select: { id: true, documentType: true, status: true, createdAt: true, reviewedBy: true },
  });
};

// ─── Wallet ───────────────────────────────────────────────────────────────────

export const getWallet = async (userId: string) => {
  return prisma.wallet.findUnique({
    where: { userId },
    select: {
      availableBalance: true, pendingBalance: true, escrowBalance: true, currency: true,
      transactions: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, type: true, amount: true, description: true, createdAt: true, reference: true },
      },
    },
  });
};

export const getTransactions = async (userId: string, page = 1, limit = 20) => {
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) throw new NotFoundError('Wallet not found');
  const [items, total] = await Promise.all([
    prisma.walletTransaction.findMany({
      where: { walletId: wallet.id },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
  ]);
  return { items, total, page, limit };
};

// ─── Notifications ────────────────────────────────────────────────────────────

export const getNotifications = async (userId: string, page = 1, limit = 30) => {
  const [items, total] = await Promise.all([
    prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { userId } }),
  ]);
  return { items, total, page, limit };
};

export const markAllNotificationsRead = async (userId: string) => {
  await prisma.notification.updateMany({ where: { userId, isRead: false }, data: { isRead: true } });
  return { success: true };
};
