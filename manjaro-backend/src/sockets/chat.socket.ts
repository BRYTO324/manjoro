import { Server as SocketServer, Socket } from 'socket.io';
import { prisma } from '../config/database';
import { logger } from '../config/logger';
import { SocketEvent } from '@app-types/index';

export const setupChatSocket = (io: SocketServer, socket: Socket): void => {
  const userId = socket.data.userId as string;

  // Join a chat room
  socket.on(SocketEvent.JOIN_ROOM, async (roomId: string) => {
    const room = await prisma.chatRoom.findFirst({
      where: { id: roomId, participantIds: { has: userId } },
    });
    if (!room) {
      socket.emit('error', { message: 'Room not found or access denied' });
      return;
    }
    socket.join(`room:${roomId}`);
    logger.debug('User joined chat room', { userId, roomId });
  });

  // Leave a chat room
  socket.on(SocketEvent.LEAVE_ROOM, (roomId: string) => {
    socket.leave(`room:${roomId}`);
  });

  // Send a message
  socket.on(SocketEvent.NEW_MESSAGE, async (data: {
    roomId: string;
    recipientId?: string;
    text?: string;
    mediaUrl?: string;
    type?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  }) => {
    try {
      // Verify sender is in the room
      const room = await prisma.chatRoom.findFirst({
        where: { id: data.roomId, participantIds: { has: userId } },
      });
      if (!room) { socket.emit('error', { message: 'Room access denied' }); return; }

      const recipientId = data.recipientId ?? room.participantIds.find((id) => id !== userId);

      const message = await prisma.message.create({
        data: {
          roomId: data.roomId,
          senderId: userId,
          receiverId: recipientId,
          type: data.type ?? 'TEXT',
          content: data.text || null,
          mediaUrl: data.mediaUrl || null,
        },
        include: {
          sender: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
        },
      });

      await prisma.chatRoom.update({
        where: { id: data.roomId },
        data: { lastMessageAt: new Date() },
      });

      io.to(`room:${data.roomId}`).emit(SocketEvent.NEW_MESSAGE, message);
    } catch (error) {
      logger.error('Chat message error:', error);
      socket.emit('error', { message: 'Failed to send message' });
    }
  });

  // Mark messages as read
  socket.on(SocketEvent.MESSAGE_READ, async (data: { roomId: string }) => {
    await prisma.message.updateMany({
      where: { roomId: data.roomId, receiverId: userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    io.to(`room:${data.roomId}`).emit(SocketEvent.MESSAGE_READ, { roomId: data.roomId, readBy: userId });
  });

  // Typing indicator
  socket.on(SocketEvent.TYPING, (data: { roomId: string; isTyping: boolean }) => {
    socket.to(`room:${data.roomId}`).emit(SocketEvent.TYPING, {
      userId,
      roomId: data.roomId,
      isTyping: data.isTyping,
    });
  });
};
