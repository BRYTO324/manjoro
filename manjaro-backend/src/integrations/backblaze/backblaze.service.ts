import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { v4 as uuidv4 } from 'uuid';

// ─── Derive extension strictly from server-validated mimetype ────────────────

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'application/pdf': '.pdf',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

const extFromMime = (mimeType: string): string => MIME_TO_EXT[mimeType] ?? '.bin';

// Backblaze B2 is S3-compatible
const s3Client = new S3Client({
  endpoint: env.BACKBLAZE_ENDPOINT,
  region: env.BACKBLAZE_REGION,
  credentials: {
    accessKeyId: env.BACKBLAZE_KEY_ID,
    secretAccessKey: env.BACKBLAZE_APPLICATION_KEY,
  },
});

export enum StorageFolder {
  AVATARS = 'avatars',
  PROFILE_PHOTOS = 'profiles',
  KYC_DOCUMENTS = 'kyc',
  EXPERIENCE_MEDIA = 'experiences',
  TRIP_MEDIA = 'trips',
  STAY_MEDIA = 'stays',
  CHAT_MEDIA = 'chat',
  INVOICES = 'invoices',
}

// ============================================================
// Upload File (Buffer / Stream)
// ============================================================

export const uploadFile = async (
  buffer: Buffer,
  mimeType: string,
  folder: StorageFolder,
  userId?: string
): Promise<{ url: string; key: string }> => {
  const ext = extFromMime(mimeType);
  const key = `${folder}/${userId ? `${userId}/` : ''}${uuidv4()}${ext}`;

  const command = new PutObjectCommand({
    Bucket: env.BACKBLAZE_BUCKET_NAME,
    Key: key,
    Body: buffer,
    ContentType: mimeType,
    ContentLength: buffer.length,
    Metadata: {
      uploadedAt: new Date().toISOString(),
      ...(userId && { userId }),
    },
  });

  await s3Client.send(command);

  const url = `${env.BACKBLAZE_ENDPOINT}/${env.BACKBLAZE_BUCKET_NAME}/${key}`;
  logger.info('File uploaded to Backblaze B2', { key, folder });

  return { url, key };
};

// ============================================================
// Generate Presigned URL for temporary access (KYC docs)
// ============================================================

export const getPresignedUrl = async (
  key: string,
  expiresInSeconds = 3600
): Promise<string> => {
  const command = new GetObjectCommand({
    Bucket: env.BACKBLAZE_BUCKET_NAME,
    Key: key,
  });

  return getSignedUrl(s3Client, command, { expiresIn: expiresInSeconds });
};

// ============================================================
// Delete File
// ============================================================

export const deleteFile = async (key: string): Promise<void> => {
  const command = new DeleteObjectCommand({
    Bucket: env.BACKBLAZE_BUCKET_NAME,
    Key: key,
  });
  await s3Client.send(command);
  logger.info('File deleted from Backblaze B2', { key });
};

// ============================================================
// Extract Key from URL
// ============================================================

export const extractKeyFromUrl = (url: string): string => {
  const bucketPrefix = `${env.BACKBLAZE_ENDPOINT}/${env.BACKBLAZE_BUCKET_NAME}/`;
  return url.replace(bucketPrefix, '');
};

// ============================================================
// Sanitize / Validate URL (check it belongs to our bucket)
// ============================================================

export const isValidBackblazeUrl = (url: string): boolean => {
  return url.startsWith(env.BACKBLAZE_ENDPOINT) && url.includes(env.BACKBLAZE_BUCKET_NAME);
};

// ─── Namespace export ────────────────────────────────────────────────────────
export const backblazeService = {
  uploadFile,
  getPresignedUrl,
  deleteFile,
  extractKeyFromUrl,
  isValidBackblazeUrl,
  extFromMime,
};
