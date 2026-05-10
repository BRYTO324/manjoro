import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
  PORT: z.string().transform(Number).default('5000'),
  API_VERSION: z.string().default('v1'),
  FRONTEND_URL: z.string().url(),
  ADMIN_URL: z.string().url(),
  ALLOWED_ORIGINS: z.string().transform((val) => val.split(',')),

  DATABASE_URL: z.string(),
  DATABASE_POOL_MIN: z.string().transform(Number).default('2'),
  DATABASE_POOL_MAX: z.string().transform(Number).default('10'),

  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.string().transform(Number).default('6379'),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_TLS: z.string().transform((v) => v === 'true').default('false'),
  REDIS_URL: z.string().optional(),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  JWT_RESET_SECRET: z.string().min(32),

  FIREBASE_PROJECT_ID: z.string(),
  FIREBASE_PRIVATE_KEY: z.string(),
  FIREBASE_CLIENT_EMAIL: z.string().email(),

  SENDGRID_API_KEY: z.string(),
  SENDGRID_FROM_EMAIL: z.string().email(),
  SENDGRID_FROM_NAME: z.string().default('Manjaro Platform'),
  SENDGRID_TEMPLATE_BOOKING_CONFIRM: z.string().optional(),
  SENDGRID_TEMPLATE_RESET_PASSWORD: z.string().optional(),
  SENDGRID_TEMPLATE_WELCOME: z.string().optional(),
  SENDGRID_TEMPLATE_KYC_APPROVED: z.string().optional(),
  SENDGRID_TEMPLATE_PAYOUT: z.string().optional(),
  SENDGRID_TEMPLATE_STAFF_INVITE: z.string().optional(),

  TWILIO_ACCOUNT_SID: z.string(),
  TWILIO_AUTH_TOKEN: z.string(),
  TWILIO_PHONE_NUMBER: z.string(),
  TWILIO_VERIFY_SERVICE_SID: z.string().optional(),

  THUNES_API_KEY: z.string(),
  THUNES_API_SECRET: z.string(),
  THUNES_BASE_URL: z.string().url(),
  THUNES_WALLET_ID: z.string(),
  THUNES_WEBHOOK_SECRET: z.string(),
  THUNES_SANDBOX: z.string().transform((v) => v === 'true').default('true'),

  BACKBLAZE_KEY_ID: z.string(),
  BACKBLAZE_APPLICATION_KEY: z.string(),
  BACKBLAZE_BUCKET_NAME: z.string(),
  BACKBLAZE_BUCKET_ID: z.string(),
  BACKBLAZE_ENDPOINT: z.string().url(),
  BACKBLAZE_REGION: z.string(),

  GOOGLE_MAPS_API_KEY: z.string(),

  PLATFORM_COMMISSION_RATE: z.string().transform(Number).default('0.10'),
  PLATFORM_SERVICE_FEE: z.string().transform(Number).default('500'),
  ESCROW_RELEASE_DELAY_HOURS: z.string().transform(Number).default('24'),
  DISPUTE_WINDOW_HOURS: z.string().transform(Number).default('24'),
  LOGISTICS_MAX_REQUEST_AMOUNT: z.string().transform(Number).default('500000'),

  RATE_LIMIT_WINDOW_MS: z.string().transform(Number).default('900000'),
  RATE_LIMIT_MAX_REQUESTS: z.string().transform(Number).default('100'),
  AUTH_RATE_LIMIT_MAX: z.string().transform(Number).default('10'),

  MAX_FILE_SIZE_MB: z.string().transform(Number).default('10'),
  ALLOWED_FILE_TYPES: z.string().default('image/jpeg,image/png,image/webp,application/pdf'),

  BULL_BOARD_USERNAME: z.string().min(1),
  BULL_BOARD_PASSWORD: z.string().min(16),

  OTP_EXPIRY_MINUTES: z.string().transform(Number).default('10'),
  OTP_LENGTH: z.string().transform(Number).default('6'),

  ENCRYPTION_KEY: z.string().min(32),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.flatten().fieldErrors, null, 2));
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
