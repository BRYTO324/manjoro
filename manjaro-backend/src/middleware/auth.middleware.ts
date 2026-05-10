import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { prisma } from '../config/database';
import { redis, CacheKeys } from '../config/redis';
import { sendUnauthorized } from '../utils/response.util';
import { AuthenticatedRequest, AuthUser } from '@app-types/index';
import { logger } from '../config/logger';
import { UserStatus } from '@prisma/client';

interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  jti?: string;
  iat?: number;
  exp?: number;
}

// ============================================================
// Core Token Verification
// ============================================================

export const verifyAccessToken = (token: string): JwtPayload => {
  return jwt.verify(token, env.JWT_ACCESS_SECRET) as JwtPayload;
};

export const verifyRefreshToken = (token: string): JwtPayload => {
  return jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtPayload;
};

export const signAccessToken = (payload: {
  sub: string;
  email: string;
  role: string;
  jti?: string;
}): string => {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'manjaro-api',
    audience: 'manjaro-client',
  });
};

export const signRefreshToken = (payload: { sub: string; jti: string }): string => {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    issuer: 'manjaro-api',
  });
};

// ============================================================
// Authentication Middleware
// ============================================================

export const authenticate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      sendUnauthorized(res, 'No token provided');
      return;
    }

    const token = authHeader.split(' ')[1];

    let decoded: JwtPayload;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      sendUnauthorized(res, 'Invalid or expired token');
      return;
    }

    // Check token blacklist (for logged-out tokens)
    if (decoded.jti) {
      const isBlacklisted = await redis.exists(CacheKeys.blacklistedToken(decoded.jti));
      if (isBlacklisted) {
        sendUnauthorized(res, 'Token has been revoked');
        return;
      }
    }

    // Load user from DB (or cache)
    const cacheKey = CacheKeys.userSession(decoded.sub);
    let user = await redis.get(cacheKey);
    let authUser: AuthUser;

    if (user) {
      authUser = JSON.parse(user) as AuthUser;
    } else {
      const dbUser = await prisma.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          firebaseUid: true,
        },
      });

      if (!dbUser) {
        sendUnauthorized(res, 'User not found');
        return;
      }

      authUser = dbUser;
      // Cache user for 5 minutes
      await redis.setex(cacheKey, 300, JSON.stringify(authUser));
    }

    // Status checks
    if (authUser.status === UserStatus.BANNED) {
      sendUnauthorized(res, 'Your account has been permanently banned');
      return;
    }

    if (authUser.status === UserStatus.SUSPENDED) {
      sendUnauthorized(res, 'Your account has been suspended');
      return;
    }

    req.user = authUser;
    next();
  } catch (error) {
    logger.error('Authentication middleware error:', error);
    sendUnauthorized(res, 'Authentication failed');
  }
};

// Optional auth - doesn't fail if no token, just attaches user if present
export const optionalAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    next();
    return;
  }
  return authenticate(req, res, next);
};

// Blacklist a JWT token (on logout)
export const blacklistToken = async (token: string): Promise<void> => {
  try {
    const decoded = jwt.decode(token) as JwtPayload | null;
    if (decoded?.jti && decoded.exp) {
      const ttl = decoded.exp - Math.floor(Date.now() / 1000);
      if (ttl > 0) {
        await redis.setex(CacheKeys.blacklistedToken(decoded.jti), ttl, '1');
      }
    }
  } catch {
    // Silently fail
  }
};
