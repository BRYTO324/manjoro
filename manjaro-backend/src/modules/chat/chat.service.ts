import { prisma } from '@config/database';
import { ForbiddenError } from '@middleware/error.middleware';
import { emitToUser } from '@sockets/index';
import { SocketEvent } from '@app-types/index';
import { pushNotification } from '@sockets/notification.socket';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const fullName = (u: { firstName: string; lastName: string }) =>
  `${u.firstName} ${u.lastName}`.trim();

// ─── Rooms ────────────────────────────────────────────────────────────────────

/** Find or create a 1-to-1 direct chat room (stored as participantIds array) */
export const getOrCreateRoom = async (userAId: string, userBId: string) => {
  const sorted = [userAId, userBId].sort(); // canonical order for dedup

  const existing = await prisma.chatRoom.findFirst({
    where: {
      isGroup: false,
      participantIds: { hasEvery: sorted },
    },
  });
  if (existing) return existing;

  return prisma.chatRoom.create({
    data: {
      isGroup: false,
      participantIds: sorted,
    },
  });
};

export const getMyRooms = async (userId: string, page = 1, limit = 20) => {
  const [items, total] = await Promise.all([
    prisma.chatRoom.findMany({
      where: { participantIds: { has: userId } },
      include: {
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { content: true, createdAt: true, senderId: true },
        },
      },
      orderBy: { lastMessageAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.chatRoom.count({ where: { participantIds: { has: userId } } }),
  ]);

  // Enrich: unread count per room
  const enriched = await Promise.all(
    items.map(async (room) => {
      const unread = await prisma.message.count({
        where: { roomId: room.id, receiverId: userId, isRead: false },
      });
      // Fetch other participant's user info
      const otherIds = room.participantIds.filter((id) => id !== userId);
      const otherUsers = await prisma.user.findMany({
        where: { id: { in: otherIds } },
        select: { id: true, firstName: true, lastName: true, avatarUrl: true },
      });
      return {
        ...room,
        participants: otherUsers.map((u) => ({ ...u, name: fullName(u) })),
        unreadCount: unread,
      };
    }),
  );

  return { items: enriched, total, page, limit };
};

// ─── Messages ─────────────────────────────────────────────────────────────────

export const sendMessage = async (
  senderId: string,
  recipientId: string,
  text: string,
  mediaUrl?: string,
) => {
  const room = await getOrCreateRoom(senderId, recipientId);

  const msg = await prisma.message.create({
    data: {
      roomId: room.id,
      senderId,
      receiverId: recipientId,
      content: text || null,
      mediaUrl: mediaUrl || null,
      type: mediaUrl ? 'IMAGE' : 'TEXT',
    },
    include: {
      sender: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
    },
  });

  // Update room last-message timestamp
  await prisma.chatRoom.update({
    where: { id: room.id },
    data: { lastMessageAt: new Date() },
  });

  // Real-time delivery
  emitToUser(recipientId, SocketEvent.NEW_MESSAGE, {
    roomId: room.id,
    message: { ...msg, sender: { ...msg.sender, name: fullName(msg.sender) } },
  });

  // Push notification
  const senderName = fullName(msg.sender);
  await pushNotification(recipientId, {
    title: senderName || 'New Message',
    body: (text || '📎 Attachment').slice(0, 80),
    type: 'NEW_MESSAGE',
    data: { roomId: room.id, messageId: msg.id },
  }).catch(() => {});

  return { ...msg, sender: { ...msg.sender, name: senderName } };
};

export const getRoomMessages = async (
  userId: string,
  roomId: string,
  page = 1,
  limit = 50,
) => {
  // Verify participant
  const room = await prisma.chatRoom.findFirst({
    where: { id: roomId, participantIds: { has: userId } },
  });
  if (!room) throw new ForbiddenError('You are not a participant in this room');

  const [items, total] = await Promise.all([
    prisma.message.findMany({
      where: { roomId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        sender: { select: { id: true, firstName: true, lastName: true, avatarUrl: true } },
      },
    }),
    prisma.message.count({ where: { roomId, isDeleted: false } }),
  ]);

  // Mark messages to me as read
  await prisma.message.updateMany({
    where: { roomId, receiverId: userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  return {
    items: items.reverse().map((m) => ({
      ...m,
      sender: { ...m.sender, name: fullName(m.sender) },
    })),
    total,
    page,
    limit,
  };
};
