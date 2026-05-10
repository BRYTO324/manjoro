import { Server as SocketServer, Socket } from 'socket.io';
import { prisma } from '../config/database';
import { SocketEvent } from '@app-types/index';

export const setupNotificationSocket = (io: SocketServer, socket: Socket): void => {
  const userId = socket.data.userId as string;

  socket.on('notifications:unread-count', async () => {
    const count = await prisma.notification.count({ where: { userId, isRead: false } });
    socket.emit('notifications:unread-count', { count });
  });

  socket.on('notification:read', async (notificationId: string) => {
    await prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true, readAt: new Date() },
    });
  });

  socket.on('notifications:read-all', async () => {
    await prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
  });
};

// ─── Push notification helper (called from services) ─────────────────────────
export interface PushNotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  type?: string;
}

export const pushNotification = async (
  userId: string,
  payload: PushNotificationPayload,
): Promise<void> => {
  const { title, body, data, type = 'GENERAL' } = payload;

  const notification = await prisma.notification.create({
    data: {
      userId,
      title,
      body,
      type,
      channel: 'IN_APP',
      data: data ?? {},
      sentAt: new Date(),
    },
  });

  try {
    const { getIO } = await import('./index');
    const io = getIO();
    io.to(`user:${userId}`).emit(SocketEvent.NOTIFICATION, notification);
  } catch {
    // Socket may not be initialized yet — notification persisted in DB regardless
  }
};
