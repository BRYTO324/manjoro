import 'express-async-errors';
import express, { Express, Request, Response } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import hpp from 'hpp';

import { env } from '@config/env';
import { logger, httpLogStream as morganStream } from '@config/logger';
import { setupSwagger } from '@config/swagger';
import { generalLimiter } from '@middleware/rateLimiter.middleware';
import { errorHandler, notFoundHandler } from '@middleware/error.middleware';

// ─── Route imports ────────────────────────────────────────────────────────────
import authRoutes from '@modules/auth/auth.routes';
import usersRoutes from '@modules/users/users.routes';
import searchRoutes from '@modules/search/search.routes';
import guidesRoutes from '@modules/guides/guides.routes';
import driversRoutes from '@modules/drivers/drivers.routes';
import staysRoutes from '@modules/stays/stays.routes';
import bookingsRoutes from '@modules/bookings/bookings.routes';
import reviewsRoutes from '@modules/reviews/reviews.routes';
import chatRoutes from '@modules/chat/chat.routes';
import safetyRoutes from '@modules/safety/safety.routes';
import paymentsRoutes from '@modules/payments/payments.routes';
import adminRoutes from '@modules/admin/admin.routes';

export const createApp = (): Express => {
  const app = express();

  // ─── Security ───────────────────────────────────────────────────────────────
  app.use(
    helmet({
      crossOriginEmbedderPolicy: false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          scriptSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', '*.backblazeb2.com'],
        },
      },
    }),
  );

  app.use(
    cors({
      origin: (origin, cb) => {
        const allowed: string[] = env.ALLOWED_ORIGINS ?? ['*'];
        if (!origin || allowed.includes('*') || allowed.includes(origin)) {
          cb(null, true);
        } else {
          cb(new Error(`CORS: origin ${origin} not allowed`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    }),
  );

  app.use(hpp()); // prevent HTTP parameter pollution

  // ─── Raw body capture for webhook HMAC verification ────────────────────────
  app.use(
    '/api/v1/payments/webhook',
    express.raw({ type: 'application/json' }),
    (req: Request, _res, next) => {
      (req as any).rawBody = req.body;
      next();
    },
  );

  // ─── Parsers ────────────────────────────────────────────────────────────────
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  app.use(cookieParser());
  app.use(compression());

  // ─── Logging ────────────────────────────────────────────────────────────────
  if (env.NODE_ENV !== 'test') {
    app.use(
      morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev', {
        stream: morganStream,
        skip: (req) => req.url === '/health',
      }),
    );
  }

  // ─── Global rate limit ──────────────────────────────────────────────────────
  app.use('/api', generalLimiter);

  // ─── Health check ───────────────────────────────────────────────────────────
  app.get('/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'manjaro-backend',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
    });
  });

  // ─── Swagger docs ───────────────────────────────────────────────────────────
  setupSwagger(app);

  // ─── Bull Board (queue monitoring) ─────────────────────────────────────────
  if (env.NODE_ENV !== 'production') {
    setupBullBoard(app);
  }

  // ─── API routes v1 ──────────────────────────────────────────────────────────
  const api = express.Router();

  api.use('/auth', authRoutes);
  api.use('/users', usersRoutes);
  api.use('/experiences', searchRoutes);          // GET /experiences/search etc.
  api.use('/guide', guidesRoutes);
  api.use('/driver', driversRoutes);
  api.use('/stay', staysRoutes);
  api.use('/bookings', bookingsRoutes);
  api.use('/reviews', reviewsRoutes);
  api.use('/chat', chatRoutes);
  api.use('/safety', safetyRoutes);
  api.use('/payments', paymentsRoutes);
  api.use('/admin', adminRoutes);

  app.use('/api/v1', api);

  // ─── 404 & error handlers ───────────────────────────────────────────────────
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

// ─── Bull Board setup ────────────────────────────────────────────────────────

function setupBullBoard(app: Express) {
  try {
    const { createBullBoard } = require('@bull-board/api');
    const { BullMQAdapter } = require('@bull-board/api/bullMQAdapter');
    const { ExpressAdapter } = require('@bull-board/express');
    const { Queue } = require('bullmq');
    const { bullMQConnection } = require('../config/redis');
    const { QueueName } = require('../types/index');

    const serverAdapter = new ExpressAdapter();
    serverAdapter.setBasePath('/admin/queues');

    const queues = Object.values(QueueName).map(
      (name) => new BullMQAdapter(new Queue(name as string, { connection: bullMQConnection })),
    );

    createBullBoard({ queues, serverAdapter });
    app.use('/admin/queues', serverAdapter.getRouter());
    logger.info('Bull Board queue monitor available at /admin/queues');
  } catch (err) {
    logger.warn('Bull Board setup failed (non-fatal)', err);
  }
}
