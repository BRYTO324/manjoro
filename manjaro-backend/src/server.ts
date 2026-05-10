import { createServer } from 'http';
import { createApp } from './app';
import { initializeSockets } from '@sockets/index';
import { connectDatabase } from '@config/database';
import { connectRedis } from '@config/redis';
import { env } from '@config/env';
import { logger } from '@config/logger';
import { startWorkers, stopWorkers } from '@workers/index';

const PORT = env.PORT;

async function bootstrap() {
  // ─── Connect infrastructure ────────────────────────────────────────────────
  logger.info('Connecting to database...');
  await connectDatabase();
  logger.info('✓ Database connected');

  logger.info('Connecting to Redis...');
  await connectRedis();
  logger.info('✓ Redis connected');

  // ─── Create HTTP server ────────────────────────────────────────────────────
  const app = createApp();
  const httpServer = createServer(app);

  // ─── Initialize Socket.io ──────────────────────────────────────────────────
  initializeSockets(httpServer);
  logger.info('✓ Socket.io initialized');

  // ─── Start background workers ──────────────────────────────────────────────
  startWorkers();

  // ─── Listen ────────────────────────────────────────────────────────────────
  httpServer.listen(PORT, () => {
    logger.info(`
╔════════════════════════════════════════════╗
║        🌍  Manjaro Backend API             ║
║  Environment : ${env.NODE_ENV.padEnd(28)}║
║  Port        : ${String(PORT).padEnd(28)}║
║  API Docs    : /api-docs                   ║
║  Health      : /health                     ║
╚════════════════════════════════════════════╝
    `.trim());
  });

  // ─── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}. Shutting down gracefully...`);

    httpServer.close(async () => {
      logger.info('HTTP server closed');

      try {
        await stopWorkers();
        const { disconnectDatabase } = await import('@config/database');
        await disconnectDatabase();
        logger.info('Database disconnected');
        process.exit(0);
      } catch (err) {
        logger.error('Error during shutdown', err);
        process.exit(1);
      }
    });

    // Force exit after 30s if graceful shutdown hangs
    setTimeout(() => {
      logger.error('Forced shutdown after timeout');
      process.exit(1);
    }, 30_000);
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('uncaughtException', (err) => {
    logger.error('Uncaught exception', err);
    process.exit(1);
  });

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', { reason });
    process.exit(1);
  });
}

bootstrap().catch((err) => {
  logger.error('Bootstrap failed', err);
  process.exit(1);
});
