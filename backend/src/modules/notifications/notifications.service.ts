import { prisma } from '../../db/prisma.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { emitToUser } from '../../sockets/io.js';
import type { AuthContext } from '../../types/auth.js';

export async function createNotification(input: {
  universityId: string;
  userId: string;
  type:
    | 'SYSTEM'
    | 'POST'
    | 'COMMENT'
    | 'REACTION'
    | 'MESSAGE'
    | 'ELECTION'
    | 'CARPOOL'
    | 'MARKETPLACE'
    | 'HUB';
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  const notification = await prisma.notification.create({
    data: {
      universityId: input.universityId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      data: input.data as object | undefined,
    },
  });
  emitToUser(input.universityId, input.userId, 'notification:new', notification);
  return notification;
}

export async function listNotifications(auth: AuthContext, page: PageQuery) {
  const notifications = await prisma.notification.findMany({
    where: { userId: auth.userId, universityId: auth.universityId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  });
  const unreadCount = await prisma.notification.count({
    where: { userId: auth.userId, readAt: null },
  });
  return { ...pageResult(notifications, page.limit), unreadCount };
}

export async function markNotificationRead(auth: AuthContext, id: string) {
  await prisma.notification.updateMany({
    where: { id, userId: auth.userId },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(auth: AuthContext) {
  await prisma.notification.updateMany({
    where: { userId: auth.userId, readAt: null },
    data: { readAt: new Date() },
  });
}
