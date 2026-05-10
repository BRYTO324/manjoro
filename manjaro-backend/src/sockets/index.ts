import { Server as SocketServer } from 'socket.io';
import { Server as HttpServer } from 'http';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { redis, CacheKeys } from '../config/redis';
import { logger } from '../config/logger';
import { SocketEvent } from '@app-types/index';
import { setupChatSocket } from './chat.socket';
import { setupLocationSocket } from './location.socket';
import { setupNotificationSocket } from './notification.socket';

let io: SocketServer;

export const getIO = (): SocketServer => {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
};

export const initializeSockets = (httpServer: HttpServer): SocketServer => {
  io = new SocketServer(httpServer, {
    cors: {
      origin: env.ALLOWED_ORIGINS,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // ============================================================
  // Authentication Middleware
  // ============================================================
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ??
        socket.handshake.headers?.authorization?.split(' ')[1];

      if (!token) {
        return next(new Error('Authentication token required'));
      }

      const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as {
        sub: string;
        role: string;
        email: string;
      };

      // Check blacklist
      const isBlacklisted = await redis.exists(CacheKeys.blacklistedToken(decoded.sub));
      if (isBlacklisted) return next(new Error('Token revoked'));

      socket.data.userId = decoded.sub;
      socket.data.role = decoded.role;
      socket.data.email = decoded.email;

      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  // ============================================================
  // Connection Handler
  // ============================================================
  io.on('connection', async (socket) => {
    const userId = socket.data.userId as string;
    const role = socket.data.role as string;

    logger.info('Socket connected', { userId, socketId: socket.id });

    // Register socket → user mapping
    await redis.set(CacheKeys.socketUser(userId), socket.id, 'EX', 86400);

    // Join personal room (for targeted notifications)
    socket.join(`user:${userId}`);

    // Join admin room if admin
    if (['ADMIN', 'SUPER_ADMIN'].includes(role)) {
      socket.join('admin-room');
    }

    // Setup feature handlers
    setupChatSocket(io, socket);
    setupLocationSocket(io, socket);
    setupNotificationSocket(io, socket);

    // Disconnect handler
    socket.on('disconnect', async () => {
      logger.info('Socket disconnected', { userId, socketId: socket.id });
      await redis.del(CacheKeys.socketUser(userId));

      // If driver, mark offline
      if (role === 'DRIVER') {
        const { prisma } = await import('../config/database');
        await prisma.driverProfile.updateMany({
          where: { userId },
          data: { isOnline: false },
        }).catch(() => {});
      }
    });
  });

  logger.info('✅ Socket.io initialized');
  return io;
};

// ============================================================
// Helper: Emit to specific user
// ============================================================
export const emitToUser = async (
  userId: string,
  event: SocketEvent | string,
  data: unknown
): Promise<void> => {
  const socketId = await redis.get(CacheKeys.socketUser(userId));
  if (socketId) {
    io.to(`user:${userId}`).emit(event, data);
  }
};
