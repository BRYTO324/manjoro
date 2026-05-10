import multer, { FileFilterCallback } from 'multer';
import { Request, Response, NextFunction } from 'express';
import os from 'os';
import fs from 'fs';
import { backblazeService, StorageFolder } from '@integrations/backblaze/backblaze.service';
import { AppError } from '@middleware/error.middleware';
import { logger } from '@config/logger';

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

const extFromMime = (mimeType: string): string => {
  return MIME_TO_EXT[mimeType] ?? '.bin';
};

// ─── Storage engines ──────────────────────────────────────────────────────────

// Small files (images, docs) — keep in memory for fast pass-through to Backblaze
const memStorage = multer.memoryStorage();

// Large files (videos ≥ 50 MB) — write to a temp file on disk to avoid OOM
const diskStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, os.tmpdir()),
  filename: (_req, file, cb) => {
    const ext = extFromMime(file.mimetype);
    cb(null, `manjaro-upload-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

// ─── File filters ─────────────────────────────────────────────────────────────

const imageFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new AppError('Only JPEG, PNG, WebP and GIF images are allowed', 415));
};

const documentFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new AppError('Only JPEG, PNG or PDF documents are allowed', 415));
};

const videoFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  const allowed = ['video/mp4', 'video/webm', 'video/quicktime'];
  if (allowed.includes(file.mimetype)) cb(null, true);
  else cb(new AppError('Only MP4, WebM and MOV videos are allowed', 415));
};

// ─── Multer instances ─────────────────────────────────────────────────────────

export const uploadAvatar = multer({
  storage: memStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: imageFilter,
});

export const uploadMedia = multer({
  storage: memStorage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
  fileFilter: imageFilter,
});

export const uploadDocument = multer({
  storage: memStorage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: documentFilter,
});

// Videos use disk storage — prevents OOM when multiple large uploads run concurrently.
// Temp file is streamed to Backblaze then deleted immediately after upload.
export const uploadVideo = multer({
  storage: diskStorage,
  limits: { fileSize: 200 * 1024 * 1024 }, // 200 MB
  fileFilter: videoFilter,
});

// ─── Upload-to-Backblaze helpers ──────────────────────────────────────────────

interface UploadedFileResult {
  url: string;
  key: string;
}

/**
 * Middleware that reads req.file (single upload) and pushes it to Backblaze.
 * Supports both memory-buffered files (images/docs) and disk-stored files (videos).
 * Temp disk files are deleted after upload.
 * Attaches result to req.uploadedFile.
 */
export const persistSingleUpload =
  (folder: StorageFolder) =>
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.file) return next();
    try {
      let buffer: Buffer;
      const isDisk = !!(req.file as any).path;

      if (isDisk) {
        // Read temp file from disk, then clean up
        buffer = fs.readFileSync((req.file as any).path);
        fs.unlink((req.file as any).path, (err) => {
          if (err) logger.warn('Failed to delete temp upload file', { path: (req.file as any).path });
        });
      } else {
        buffer = req.file.buffer;
      }

      const { url, key } = await backblazeService.uploadFile(buffer, req.file.mimetype, folder);
      (req as any).uploadedFile = { url, key } as UploadedFileResult;
      next();
    } catch (err) {
      logger.error('Backblaze upload error', err);
      next(new AppError('File upload failed', 500));
    }
  };

/**
 * Middleware that reads req.files (array upload) and pushes all to Backblaze.
 * Supports both memory-buffered and disk-stored files.
 * Temp disk files are deleted after upload.
 * Attaches results to req.uploadedFiles.
 */
export const persistMultiUpload =
  (folder: StorageFolder) =>
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const files = req.files as Express.Multer.File[] | undefined;
    if (!files?.length) return next();
    try {
      const results: UploadedFileResult[] = await Promise.all(
        files.map(async (file) => {
          let buffer: Buffer;
          const isDisk = !!(file as any).path;

          if (isDisk) {
            buffer = fs.readFileSync((file as any).path);
            fs.unlink((file as any).path, (err) => {
              if (err) logger.warn('Failed to delete temp upload file', { path: (file as any).path });
            });
          } else {
            buffer = file.buffer;
          }

          const { url, key } = await backblazeService.uploadFile(buffer, file.mimetype, folder);
          return { url, key };
        }),
      );
      (req as any).uploadedFiles = results;
      next();
    } catch (err) {
      logger.error('Backblaze multi-upload error', err);
      next(new AppError('File upload failed', 500));
    }
  };
