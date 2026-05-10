import Redis from 'ioredis';
import { env } from './env';
import { logger } from './logger';

const redisConfig = {
  host: env.REDIS_HOST,
  port: env.REDIS_PORT,
  password: env.REDIS_PASSWORD || undefined,
  tls: env.REDIS_TLS ? {} : undefined,
  maxRetriesPerRequest: 3,
  retryStrategy: (times: number) => {
    if (times > 10) {
      logger.error('Redis retry limit exceeded');
      return null;
    }
    return Math.min(times * 100, 3000);
  },
  reconnectOnError: (err: Error) => {
    const targetError = 'READONLY';
    if (err.message.includes(targetError)) return true;
    return false;
  },
  enableReadyCheck: true,
  lazyConnect: false,
};

// Primary client (for general caching, sessions, rate limiting)
export const redis = new Redis(redisConfig);

// BullMQ dedicated connection (must be separate instance)
export const bullRedis = new Redis({
  ...redisConfig,
  maxRetriesPerRequest: null, // Required for BullMQ
  enableReadyCheck: false,    // Required for BullMQ
});

// Subscriber client (for pub/sub in socket events)
export const redisSub = new Redis(redisConfig);

redis.on('connect', () => logger.info('✅ Redis (primary) connected'));
redis.on('error', (err) => logger.error('❌ Redis (primary) error:', err));

bullRedis.on('connect', () => logger.info('✅ Redis (BullMQ) connected'));
bullRedis.on('error', (err) => logger.error('❌ Redis (BullMQ) error:', err));

// ============================================================
// Redis Cache Utilities
// ============================================================

export const cacheGet = async <T>(key: string): Promise<T | null> => {
  const data = await redis.get(key);
  if (!data) return null;
  return JSON.parse(data) as T;
};

export const cacheSet = async (
  key: string,
  value: unknown,
  ttlSeconds?: number
): Promise<void> => {
  const serialized = JSON.stringify(value);
  if (ttlSeconds) {
    await redis.setex(key, ttlSeconds, serialized);
  } else {
    await redis.set(key, serialized);
  }
};

export const cacheDel = async (...keys: string[]): Promise<void> => {
  if (keys.length > 0) await redis.del(...keys);
};

export const cacheExists = async (key: string): Promise<boolean> => {
  return (await redis.exists(key)) === 1;
};

// ============================================================
// Redis Keys (namespaced for consistency)
// ============================================================
export const CacheKeys = {
  userSession: (userId: string) => `session:${userId}`,
  refreshToken: (token: string) => `refresh:${token}`,
  resetToken: (token: string) => `reset:${token}`,
  otpCode: (identifier: string) => `otp:${identifier}`,
  driverLocation: (driverId: string) => `driver:location:${driverId}`,
  onlineDrivers: () => `drivers:online`,
  rateLimit: (ip: string) => `rate:${ip}`,
  experienceCache: (id: string) => `experience:${id}`,
  searchCache: (query: string) => `search:${query}`,
  blacklistedToken: (jti: string) => `blacklist:jwt:${jti}`,
  panicActive: (bookingId: string) => `panic:${bookingId}`,
  socketUser: (userId: string) => `socket:user:${userId}`,
};

// ─── Compatibility aliases used throughout the codebase ──────────────────────
export const redisClient = redis;
export const bullMQConnection = bullRedis;

// connectRedis — resolves once the primary client is ready
export const connectRedis = (): Promise<void> =>
  new Promise((resolve, reject) => {
    if (redis.status === 'ready') { resolve(); return; }
    redis.once('ready', resolve);
    redis.once('error', reject);
  });

// CacheKeys alias used in search service
CacheKeys.searchResults = (key: string) => `search:${key}`;
