import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { moderateText } from '../../lib/moderation.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { sanitizeText } from '../../lib/sanitize.js';
import { emitToGroup } from '../../sockets/io.js';
import type { AuthContext } from '../../types/auth.js';

export async function assertGroupAccess(auth: AuthContext, groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group || group.universityId !== auth.universityId) throw notFound('Group not found');
  if (!auth.isPlatformAdmin) {
    const membership = await prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId: auth.userId } },
    });
    if (!membership) throw forbidden('You are not a member of this group');
  }
  return group;
}

export async function getMyGroups(auth: AuthContext) {
  const memberships = await prisma.groupMembership.findMany({
    where: { userId: auth.userId, group: { universityId: auth.universityId } },
    include: {
      group: {
        include: {
          _count: { select: { members: true, messages: true } },
        },
      },
    },
    orderBy: { joinedAt: 'desc' },
  });
  return memberships.map((membership) => ({
    ...membership.group,
    role: membership.role,
    joinedAt: membership.joinedAt,
    memberCount: membership.group._count.members,
    messageCount: membership.group._count.messages,
  }));
}

export async function getHierarchy(auth: AuthContext) {
  const [batches, departments, sections, groups, memberships] = await Promise.all([
    prisma.batch.findMany({
      where: { universityId: auth.universityId },
      orderBy: { year: 'desc' },
    }),
    prisma.department.findMany({
      where: { universityId: auth.universityId },
      orderBy: { code: 'asc' },
    }),
    prisma.section.findMany({
      where: { universityId: auth.universityId },
      include: { department: { select: { code: true } }, batch: { select: { year: true } } },
      orderBy: [{ name: 'asc' }],
    }),
    prisma.group.findMany({
      where: { universityId: auth.universityId },
      include: { _count: { select: { members: true } } },
    }),
    prisma.groupMembership.findMany({ where: { userId: auth.userId }, select: { groupId: true } }),
  ]);
  const joined = new Set(memberships.map((membership) => membership.groupId));
  return {
    batches,
    departments,
    sections,
    groups: groups.map((group) => ({
      id: group.id,
      type: group.type,
      name: group.name,
      batchId: group.batchId,
      departmentId: group.departmentId,
      sectionId: group.sectionId,
      societyId: group.societyId,
      memberCount: group._count.members,
      joined: joined.has(group.id),
    })),
  };
}

export async function getMessages(auth: AuthContext, groupId: string, page: PageQuery) {
  const group = await assertGroupAccess(auth, groupId);
  const messages = await prisma.chatMessage.findMany({
    where: { groupId, deletedAt: null },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    include: {
      author: {
        include: {
          profile: true,
          emails: { where: { type: 'UNIVERSITY', verifiedAt: { not: null } }, take: 1 },
        },
      },
      replyTo: { select: { id: true, body: true, authorId: true } },
    },
  });
  return {
    group,
    ...pageResult(messages, page.limit),
    items: messages.reverse(),
  };
}

export async function sendMessage(
  auth: AuthContext,
  groupId: string,
  input: { body: string; attachmentUrl?: string; replyToId?: string },
) {
  const group = await assertGroupAccess(auth, groupId);
  const body = sanitizeText(input.body, 2000);
  if (!body) throw badRequest('Message cannot be empty');
  const moderation = moderateText(body);
  if (!moderation.allowed) {
    throw unprocessable(moderation.reason ?? 'Message blocked by moderation', [
      { path: 'body', message: moderation.reason ?? 'Message blocked' },
    ]);
  }
  if (input.replyToId) {
    const reply = await prisma.chatMessage.findFirst({
      where: { id: input.replyToId, groupId },
      select: { id: true },
    });
    if (!reply) throw badRequest('Reply target was not found in this group');
  }

  const message = await prisma.chatMessage.create({
    data: {
      groupId,
      authorId: auth.userId,
      body,
      attachmentUrl: input.attachmentUrl,
      replyToId: input.replyToId,
      moderationStatus: moderation.status === 'APPROVED' ? 'APPROVED' : 'FLAGGED',
    },
    include: {
      author: {
        include: {
          profile: true,
          emails: { where: { type: 'UNIVERSITY', verifiedAt: { not: null } }, take: 1 },
        },
      },
      replyTo: { select: { id: true, body: true, authorId: true } },
    },
  });

  const payload = {
    id: message.id,
    groupId,
    body: message.body,
    attachmentUrl: message.attachmentUrl,
    replyTo: message.replyTo,
    moderationStatus: message.moderationStatus,
    createdAt: message.createdAt,
    author: {
      id: message.author.id,
      displayName: message.author.profile?.displayName ?? 'QUADRA member',
      universityIdNumber: message.author.universityIdNumber,
      avatarUrl: message.author.profile?.avatarUrl ?? null,
    },
  };
  emitToGroup(group.universityId, groupId, 'message:new', payload);
  writeAudit({
    actorId: auth.userId,
    action: 'CHAT_MESSAGE_SENT',
    entityType: 'ChatMessage',
    entityId: message.id,
    metadata: { groupId },
  });
  return payload;
}

export async function markRead(auth: AuthContext, groupId: string, messageId: string) {
  await assertGroupAccess(auth, groupId);
  const message = await prisma.chatMessage.findFirst({
    where: { id: messageId, groupId },
    select: { id: true },
  });
  if (!message) throw notFound('Message not found');
  await prisma.messageRead.upsert({
    where: { messageId_userId: { messageId, userId: auth.userId } },
    create: { messageId, userId: auth.userId },
    update: { readAt: new Date() },
  });
  emitToGroup(auth.universityId, groupId, 'message:read', {
    messageId,
    userId: auth.userId,
    readAt: new Date().toISOString(),
  });
}

export async function joinGroup(auth: AuthContext, groupId: string) {
  const group = await prisma.group.findUnique({ where: { id: groupId } });
  if (!group || group.universityId !== auth.universityId) throw notFound('Group not found');
  if (group.societyId) {
    const membership = await prisma.societyMembership.findUnique({
      where: { societyId_userId: { societyId: group.societyId, userId: auth.userId } },
    });
    if (!membership) throw forbidden('Join the society before joining its chat');
  }
  await prisma.groupMembership.upsert({
    where: { groupId_userId: { groupId, userId: auth.userId } },
    create: { groupId, userId: auth.userId, role: 'MEMBER' },
    update: {},
  });
  return { joined: true, groupId };
}

export async function getMembers(auth: AuthContext, groupId: string) {
  await assertGroupAccess(auth, groupId);
  const members = await prisma.groupMembership.findMany({
    where: { groupId },
    include: { user: { include: { profile: true, roles: { include: { role: true } } } } },
    orderBy: { joinedAt: 'asc' },
    take: 200,
  });
  return members.map((membership) => ({
    id: membership.user.id,
    role: membership.role,
    joinedAt: membership.joinedAt,
    displayName: membership.user.profile?.displayName ?? 'QUADRA member',
    universityIdNumber: membership.user.universityIdNumber,
    avatarUrl: membership.user.profile?.avatarUrl ?? null,
    roles: membership.user.roles.map((entry) => entry.role.key),
  }));
}
