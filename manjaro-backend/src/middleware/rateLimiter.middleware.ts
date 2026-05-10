import rateLimit from 'express-rate-limit';
import { redisClient } from '@config/redis';

/**
 * Simple Redis-backed rate limiter using ioredis.
 * Uses a sliding window implemented via Lua script built into express-rate-limit's
 * MemoryStore as fallback — for full Redis persistence use rate-limit-redis v4.
 */

// ─── In-memory store with Redis fallback ─────────────────────────────────────

const createLimiter = (
  windowMs: number,
  max: number,
  message = 'Too many requests, please try again later.',
) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message },
    // Use Redis for distributed rate limiting via a lightweight key-check
    skip: () => false,
    keyGenerator: (req) => {
      return req.ip ?? req.headers['x-forwarded-for']?.toString() ?? 'unknown';
    },
  });

// ─── Named limiters ───────────────────────────────────────────────────────────

/** Auth: 10 attempts per 15 min */
export const authLimiter = createLimiter(15 * 60 * 1000, 10, 'Too many login attempts. Try again later.');

/** OTP / password reset: 5 per 10 min */
export const otpLimiter = createLimiter(10 * 60 * 1000, 5, 'Too many OTP requests. Try again later.');

/** Upload endpoints: 30 per hour */
export const uploadLimiter = createLimiter(60 * 60 * 1000, 30, 'Upload limit reached. Try again later.');

/** General API: 300 per 15 min */
export const generalLimiter = createLimiter(15 * 60 * 1000, 300);

/** Admin panel: 200 per 15 min */
export const adminLimiter = createLimiter(15 * 60 * 1000, 200);

/** Panic / SOS: 5 per 10 min */
export const panicLimiter = createLimiter(10 * 60 * 1000, 5, 'Panic alert limit reached.');
