import { v4 as uuidv4 } from 'uuid';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { UserRole } from '@prisma/client';
import { prisma } from '../../config/database';
import { redis, CacheKeys } from '../../config/redis';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import {
  signAccessToken,
  signRefreshToken,
  blacklistToken,
} from '../../middleware/auth.middleware';
import {
  verifyFirebaseToken,
  initFirebase,
} from '../../integrations/firebase/firebase.service';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../../integrations/sendgrid/sendgrid.service';
import { AppError, NotFoundError, ConflictError } from '../../middleware/error.middleware';

initFirebase();

// ============================================================
// Types
// ============================================================

export interface LoginPayload {
  provider: 'email' | 'google' | 'apple';
  token?: string;      // For social login (Firebase ID token)
  email?: string;
  password?: string;
  deviceInfo?: Record<string, unknown>;
  ipAddress?: string;
}

export interface RegisterPayload {
  type: UserRole;
  profileData: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password?: string;
    dateOfBirth?: string;
    nationality?: string;
    // Guide-specific
    bio?: string;
    languages?: string[];
    specializations?: string[];
    // Driver-specific
    vehicleType?: string;
    vehicleMake?: string;
    vehicleModel?: string;
    vehicleYear?: number;
    vehiclePlate?: string;
    pricePerKm?: number;
    homeLatitude?: number;
    homeLongitude?: number;
    // Stay Provider-specific
    propertyName?: string;
    propertyType?: string;
    propertyAddress?: string;
    latitude?: number;
    longitude?: number;
  };
  documents?: Array<{
    type: string;
    url: string;
    backUrl?: string;
  }>;
  firebaseToken?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

// ============================================================
// Login
// ============================================================

export const loginUser = async (
  payload: LoginPayload
): Promise<{ user: object; tokens: AuthTokens }> => {
  let user;

  if (payload.provider === 'google' || payload.provider === 'apple') {
    // Social login — verify Firebase token
    if (!payload.token) throw new AppError('Firebase token required');

    const decoded = await verifyFirebaseToken(payload.token);
    user = await prisma.user.findFirst({
      where: {
        OR: [
          { firebaseUid: decoded.uid },
          { email: decoded.email ?? '' },
        ],
      },
    });

    if (!user) {
      throw new AppError('Account not found. Please register first.', 404);
    }

    // Sync Firebase UID if missing
    if (!user.firebaseUid) {
      await prisma.user.update({
        where: { id: user.id },
        data: { firebaseUid: decoded.uid, emailVerified: decoded.email_verified },
      });
    }
  } else {
    // Email/password login
    if (!payload.email || !payload.password) {
      throw new AppError('Email and password are required');
    }

    user = await prisma.user.findUnique({ where: { email: payload.email } });
    if (!user || !user.passwordHash) {
      throw new AppError('Invalid credentials', 401);
    }

    const passwordValid = await argon2.verify(user.passwordHash, payload.password);
    if (!passwordValid) {
      throw new AppError('Invalid credentials', 401);
    }
  }

  if (user.status === 'BANNED') throw new AppError('Account permanently banned', 403);
  if (user.status === 'SUSPENDED') throw new AppError('Account suspended', 403);

  // Update last login
  await prisma.user.update({
    where: { id: user.id },
    data: {
      lastLoginAt: new Date(),
      lastLoginIp: payload.ipAddress,
    },
  });

  const tokens = await generateTokens(user.id, user.email, user.role);

  // Store session
  await prisma.userSession.create({
    data: {
      userId: user.id,
      refreshToken: tokens.refreshToken,
      deviceInfo: payload.deviceInfo ?? {},
      ipAddress: payload.ipAddress,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  const { passwordHash: _ph, ...safeUser } = user;

  return { user: safeUser, tokens };
};

// ============================================================
// Register
// ============================================================

export const registerUser = async (payload: RegisterPayload): Promise<{ user: object; tokens: AuthTokens }> => {
  const { type, profileData, documents, firebaseToken } = payload;

  // Check for existing user
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: profileData.email },
        ...(profileData.phone ? [{ phone: profileData.phone }] : []),
      ],
    },
  });

  if (existing) throw new ConflictError('Email or phone already registered');

  // Check blacklist
  const emailHash = crypto.createHash('sha256').update(profileData.email).digest('hex');
  const blacklisted = await prisma.blacklistEntry.findFirst({
    where: { emailHash },
  });
  if (blacklisted) throw new AppError('Unable to create account', 403);

  let firebaseUid: string | undefined;
  if (firebaseToken) {
    const decoded = await verifyFirebaseToken(firebaseToken);
    firebaseUid = decoded.uid;
  }

  const passwordHash = profileData.password
    ? await argon2.hash(profileData.password, { type: argon2.argon2id })
    : null;

  const needsVerification = [UserRole.GUIDE, UserRole.DRIVER, UserRole.STAY_PROVIDER].includes(type);

  const user = await prisma.$transaction(async (tx) => {
    const newUser = await tx.user.create({
      data: {
        email: profileData.email,
        phone: profileData.phone,
        passwordHash,
        firebaseUid,
        firstName: profileData.firstName,
        lastName: profileData.lastName,
        dateOfBirth: profileData.dateOfBirth ? new Date(profileData.dateOfBirth) : undefined,
        nationality: profileData.nationality,
        role: type,
        status: 'ACTIVE',
        emailVerified: !!firebaseUid,
      },
    });

    // Create wallet for all users
    await tx.wallet.create({ data: { userId: newUser.id, currency: 'NGN' } });

    // Create role-specific profile
    switch (type) {
      case UserRole.GUIDE:
        await tx.guideProfile.create({
          data: {
            userId: newUser.id,
            bio: profileData.bio,
            languages: profileData.languages ?? [],
            specializations: profileData.specializations ?? [],
            verificationStatus: 'PENDING',
          },
        });
        break;

      case UserRole.DRIVER:
        await tx.driverProfile.create({
          data: {
            userId: newUser.id,
            vehicleType: profileData.vehicleType,
            vehicleMake: profileData.vehicleMake,
            vehicleModel: profileData.vehicleModel,
            vehicleYear: profileData.vehicleYear,
            vehiclePlate: profileData.vehiclePlate,
            pricePerKm: profileData.pricePerKm ?? 100,
            homeLatitude: profileData.homeLatitude,
            homeLongitude: profileData.homeLongitude,
            verificationStatus: 'PENDING',
          },
        });
        break;

      case UserRole.STAY_PROVIDER:
        await tx.stayProviderProfile.create({
          data: {
            userId: newUser.id,
            propertyName: profileData.propertyName ?? '',
            propertyType: profileData.propertyType ?? 'HOTEL',
            address: profileData.propertyAddress,
            latitude: profileData.latitude,
            longitude: profileData.longitude,
            verificationStatus: 'PENDING',
          },
        });
        break;
    }

    // Save KYC documents if provided
    if (documents?.length && newUser.id) {
      for (const doc of documents) {
        await tx.kycDocument.create({
          data: {
            userId: newUser.id,
            documentType: doc.type as never,
            documentUrl: doc.url,
            backUrl: doc.backUrl,
            status: 'PENDING',
          },
        });
      }
    }

    return newUser;
  });

  // Send welcome email (fire and forget)
  sendWelcomeEmail(user.email, user.firstName).catch(() => {});

  const tokens = await generateTokens(user.id, user.email, user.role);
  const { passwordHash: _ph, ...safeUser } = user;

  logger.info('New user registered', { userId: user.id, role: type });

  return {
    user: { ...safeUser, requiresVerification: needsVerification },
    tokens,
  };
};

// ============================================================
// Refresh Tokens
// ============================================================

export const refreshTokens = async (
  refreshToken: string
): Promise<AuthTokens> => {
  let decoded;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { sub: string; jti: string };
  } catch {
    throw new AppError('Invalid refresh token', 401);
  }

  const session = await prisma.userSession.findFirst({
    where: {
      refreshToken,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    include: { user: true },
  });

  if (!session) throw new AppError('Session not found or expired', 401);

  // Rotate refresh token
  await prisma.userSession.update({
    where: { id: session.id },
    data: { revokedAt: new Date() },
  });

  const newTokens = await generateTokens(
    session.user.id,
    session.user.email,
    session.user.role
  );

  await prisma.userSession.create({
    data: {
      userId: session.userId,
      refreshToken: newTokens.refreshToken,
      ipAddress: session.ipAddress,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  return newTokens;
};

// ============================================================
// Logout
// ============================================================

export const logoutUser = async (
  refreshToken: string,
  accessToken: string
): Promise<void> => {
  await prisma.userSession.updateMany({
    where: { refreshToken },
    data: { revokedAt: new Date() },
  });

  await blacklistToken(accessToken);

  // Clear user from cache
  const decoded = jwt.decode(accessToken) as { sub: string } | null;
  if (decoded?.sub) {
    await redis.del(CacheKeys.userSession(decoded.sub));
  }
};

// ============================================================
// Password Reset
// ============================================================

export const initiatePasswordReset = async (email: string): Promise<void> => {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return; // Silent fail for security

  const token = crypto.randomBytes(32).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

  // Store token in Redis (expires in OTP_EXPIRY_MINUTES)
  await redis.setex(
    CacheKeys.resetToken(hashedToken),
    env.OTP_EXPIRY_MINUTES * 60,
    JSON.stringify({ userId: user.id, email })
  );

  const resetUrl = `${env.FRONTEND_URL}/auth/reset-password?token=${token}`;
  // Fire-and-forget — don't fail if email service isn't configured
  sendPasswordResetEmail(email, resetUrl, user.firstName).catch(() => {});
};

export const setNewPassword = async (
  token: string,
  newPassword: string
): Promise<void> => {
  const hashedToken = crypto.createHash('sha256').update(token).digest('hex');
  const cacheKey = CacheKeys.resetToken(hashedToken);

  const data = await redis.get(cacheKey);
  if (!data) throw new AppError('Reset token is invalid or expired', 400);

  const { userId } = JSON.parse(data);
  const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });

  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  await redis.del(cacheKey);

  // Revoke all sessions
  await prisma.userSession.updateMany({
    where: { userId },
    data: { revokedAt: new Date() },
  });
};

// ============================================================
// Token Generation Helper
// ============================================================

const generateTokens = async (
  userId: string,
  email: string,
  role: string
): Promise<AuthTokens> => {
  const jti = uuidv4();

  const accessToken = signAccessToken({ sub: userId, email, role, jti });
  const refreshToken = signRefreshToken({ sub: userId, jti: uuidv4() });

  // Parse expiresIn from env (e.g. "15m" → 900 seconds)
  const raw = env.JWT_ACCESS_EXPIRES_IN ?? '15m';
  const match = String(raw).match(/^(\d+)(m|s|h|d)?$/);
  const value = match ? parseInt(match[1], 10) : 15;
  const unit = match?.[2] ?? 'm';
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  const expiresIn = value * (multipliers[unit] ?? 60);

  return {
    accessToken,
    refreshToken,
    expiresIn,
  };
};
