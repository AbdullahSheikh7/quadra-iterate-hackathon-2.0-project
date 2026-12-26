import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { assertEduPkDomain, normalizeEmail } from '../../lib/university-id.js';
import { env } from '../../config/env.js';
import type { AuthContext } from '../../types/auth.js';

export interface FlagFilters extends PageQuery {
  status?: 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED';
  contentType?: string;
}

type ContentType = 'POST' | 'COMMENT' | 'CHAT_MESSAGE' | 'LISTING' | 'STARTUP' | 'PROFILE';

async function contentExists(auth: AuthContext, contentType: ContentType, contentId: string) {
  switch (contentType) {
    case 'POST':
      return Boolean(
        await prisma.post.findFirst({
          where: { id: contentId, universityId: auth.universityId },
          select: { id: true },
        }),
      );
    case 'COMMENT':
      return Boolean(
        await prisma.comment.findFirst({
          where: { id: contentId, post: { universityId: auth.universityId } },
          select: { id: true },
        }),
      );
    case 'CHAT_MESSAGE':
      return Boolean(
        await prisma.chatMessage.findFirst({
          where: { id: contentId, group: { universityId: auth.universityId } },
          select: { id: true },
        }),
      );
    case 'LISTING':
      return Boolean(
        await prisma.listing.findFirst({
          where: { id: contentId, universityId: auth.universityId },
          select: { id: true },
        }),
      );
    case 'STARTUP':
      return Boolean(
        await prisma.startup.findFirst({
          where: { id: contentId, universityId: auth.universityId },
          select: { id: true },
        }),
      );
    case 'PROFILE':
      return Boolean(
        await prisma.user.findFirst({
          where: { id: contentId, universityId: auth.universityId },
          select: { id: true },
        }),
      );
    default:
      return false;
  }
}

export async function reportContent(
  auth: AuthContext,
  input: { contentType: ContentType; contentId: string; reason: string },
) {
  if (!(await contentExists(auth, input.contentType, input.contentId))) {
    throw notFound('Reported content was not found');
  }
  const existing = await prisma.moderationFlag.findFirst({
    where: {
      universityId: auth.universityId,
      contentType: input.contentType,
      contentId: input.contentId,
      reporterId: auth.userId,
      status: { in: ['OPEN', 'REVIEWING'] },
    },
  });
  if (existing) throw conflict('You have already reported this content');
  const flagged = await prisma.moderationFlag.create({
    data: {
      universityId: auth.universityId,
      contentType: input.contentType,
      contentId: input.contentId,
      reporterId: auth.userId,
      reason: input.reason.trim().slice(0, 1000),
      severity: ['HATE', 'HARASSMENT', 'SCAM'].some((keyword) =>
        input.reason.toUpperCase().includes(keyword),
      )
        ? 'HIGH'
        : 'MEDIUM',
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'MODERATION_REPORT_CREATED',
    entityType: 'ModerationFlag',
    entityId: flagged.id,
    metadata: { contentType: input.contentType, contentId: input.contentId },
  });
  return { reportId: flagged.id, status: flagged.status };
}

export async function listFlags(auth: AuthContext, filters: FlagFilters) {
  const canReview =
    auth.isPlatformAdmin ||
    auth.permissions.includes('moderation:manage') ||
    auth.permissions.includes('admin:manage');
  if (!canReview) throw forbidden('Moderation permission required');
  const flags = await prisma.moderationFlag.findMany({
    where: {
      universityId: auth.universityId,
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.contentType ? { contentType: filters.contentType } : {}),
    },
    orderBy: [{ severity: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: {
      reporter: { include: { profile: true } },
      reviewedBy: { include: { profile: true } },
    },
  });
  return {
    ...pageResult(flags, filters.limit),
    items: flags.map((flag) => ({
      id: flag.id,
      contentType: flag.contentType,
      contentId: flag.contentId,
      reason: flag.reason,
      severity: flag.severity,
      status: flag.status,
      reviewNote: flag.reviewNote,
      createdAt: flag.createdAt,
      reporter: flag.reporter
        ? {
            id: flag.reporter.id,
            displayName: flag.reporter.profile?.displayName ?? 'QUADRA member',
          }
        : null,
      reviewedBy: flag.reviewedBy
        ? {
            id: flag.reviewedBy.id,
            displayName: flag.reviewedBy.profile?.displayName ?? 'Moderator',
          }
        : null,
    })),
  };
}

export async function resolveFlag(
  auth: AuthContext,
  flagId: string,
  input: { status: 'REVIEWING' | 'RESOLVED' | 'DISMISSED'; note?: string; removeContent?: boolean },
) {
  const canReview =
    auth.isPlatformAdmin ||
    auth.permissions.includes('moderation:manage') ||
    auth.permissions.includes('admin:manage');
  if (!canReview) throw forbidden('Moderation permission required');
  const flag = await prisma.moderationFlag.findFirst({
    where: { id: flagId, universityId: auth.universityId },
  });
  if (!flag) throw notFound('Report not found');
  if (input.removeContent) {
    await removeContent(auth, flag.contentType, flag.contentId);
  }
  const updated = await prisma.moderationFlag.update({
    where: { id: flagId },
    data: {
      status: input.status,
      reviewNote: input.note?.trim().slice(0, 2000),
      reviewedById: auth.userId,
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'MODERATION_REPORT_RESOLVED',
    entityType: 'ModerationFlag',
    entityId: flagId,
    metadata: { status: input.status, removedContent: Boolean(input.removeContent) },
  });
  return updated;
}

async function removeContent(auth: AuthContext, contentType: string, contentId: string) {
  switch (contentType) {
    case 'POST':
      await prisma.post.updateMany({
        where: { id: contentId, universityId: auth.universityId },
        data: { deletedAt: new Date(), moderationStatus: 'REJECTED' },
      });
      return;
    case 'COMMENT':
      await prisma.comment.updateMany({
        where: { id: contentId, post: { universityId: auth.universityId } },
        data: { deletedAt: new Date() },
      });
      return;
    case 'CHAT_MESSAGE':
      await prisma.chatMessage.updateMany({
        where: { id: contentId, group: { universityId: auth.universityId } },
        data: { deletedAt: new Date(), moderationStatus: 'REJECTED' },
      });
      return;
    case 'LISTING':
      await prisma.listing.updateMany({
        where: { id: contentId, universityId: auth.universityId },
        data: { deletedAt: new Date(), status: 'REMOVED', moderationStatus: 'REJECTED' },
      });
      return;
    case 'STARTUP':
      await prisma.startup.updateMany({
        where: { id: contentId, universityId: auth.universityId },
        data: { status: 'PAUSED' },
      });
      return;
    default:
      return;
  }
}

export async function listAuditLogs(auth: AuthContext, page: PageQuery & { action?: string }) {
  const canView =
    auth.isPlatformAdmin ||
    auth.permissions.includes('audit:read') ||
    auth.permissions.includes('admin:manage');
  if (!canView) throw forbidden('Audit log permission required');
  const logs = await prisma.auditLog.findMany({
    where: {
      universityId: auth.universityId,
      ...(page.action ? { action: { contains: page.action } } : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  });
  return pageResult(logs, page.limit);
}

export async function universityStats(auth: AuthContext) {
  const canView =
    auth.isPlatformAdmin ||
    auth.permissions.includes('admin:manage') ||
    auth.permissions.includes('audit:read');
  if (!canView) throw forbidden('Admin permission required');
  const universityId = auth.universityId;
  const [
    users,
    activeUsers,
    alumni,
    posts,
    groups,
    messages,
    listings,
    startups,
    societies,
    elections,
    openFlags,
  ] = await Promise.all([
    prisma.user.count({ where: { universityId, deletedAt: null } }),
    prisma.user.count({ where: { universityId, status: 'ACTIVE', deletedAt: null } }),
    prisma.user.count({ where: { universityId, alumniAt: { not: null }, deletedAt: null } }),
    prisma.post.count({ where: { universityId, deletedAt: null } }),
    prisma.group.count({ where: { universityId } }),
    prisma.chatMessage.count({ where: { group: { universityId }, deletedAt: null } }),
    prisma.listing.count({ where: { universityId, deletedAt: null } }),
    prisma.startup.count({ where: { universityId } }),
    prisma.society.count({ where: { universityId } }),
    prisma.election.count({ where: { universityId } }),
    prisma.moderationFlag.count({ where: { universityId, status: 'OPEN' } }),
  ]);
  return {
    users,
    activeUsers,
    alumni,
    posts,
    groups,
    messages,
    listings,
    startups,
    societies,
    elections,
    openFlags,
  };
}

export async function listUsers(
  auth: AuthContext,
  page: PageQuery & {
    status?: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
    q?: string;
    role?: string;
  },
) {
  const canView = auth.isPlatformAdmin || auth.permissions.includes('admin:manage');
  if (!canView) throw forbidden('Admin permission required');
  const users = await prisma.user.findMany({
    where: {
      universityId: auth.universityId,
      ...(page.status ? { status: page.status } : {}),
      ...(page.role ? { roles: { some: { role: { key: page.role } } } } : {}),
      ...(page.q
        ? {
            OR: [
              { universityIdNumber: { contains: page.q, mode: 'insensitive' as const } },
              { profile: { displayName: { contains: page.q, mode: 'insensitive' as const } } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    include: {
      profile: true,
      emails: { where: { type: 'UNIVERSITY' }, take: 1 },
      roles: { include: { role: true } },
    },
  });
  return {
    ...pageResult(users, page.limit),
    items: users.map((user) => ({
      id: user.id,
      universityIdNumber: user.universityIdNumber,
      status: user.status,
      displayName: user.profile?.displayName ?? 'QUADRA member',
      universityEmail: user.emails[0]?.email ?? null,
      alumniAt: user.alumniAt,
      roles: user.roles.map((entry) => entry.role.key),
      createdAt: user.createdAt,
    })),
  };
}

export async function setUserStatus(
  auth: AuthContext,
  userId: string,
  status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED',
  reason?: string,
) {
  const canManage = auth.isPlatformAdmin || auth.permissions.includes('admin:manage');
  if (!canManage) throw forbidden('Admin permission required');
  if (userId === auth.userId) throw badRequest('You cannot change your own account status');
  const user = await prisma.user.findFirst({
    where: { id: userId, universityId: auth.universityId },
  });
  if (!user) throw notFound('User not found');
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        status,
        tokenVersion: status === 'ACTIVE' ? user.tokenVersion : { increment: 1 },
      },
    });
    if (status !== 'ACTIVE') {
      await tx.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: `admin_${status.toLowerCase()}` },
      });
    }
  });
  writeAudit({
    actorId: auth.userId,
    action: 'ADMIN_USER_STATUS_CHANGED',
    entityType: 'User',
    entityId: userId,
    metadata: { status, reason },
  });
  return { userId, status };
}

export async function assignRole(
  auth: AuthContext,
  userId: string,
  roleKey: string,
  action: 'add' | 'remove',
) {
  const canManage = auth.isPlatformAdmin || auth.permissions.includes('admin:manage');
  if (!canManage) throw forbidden('Admin permission required');
  const [user, role] = await Promise.all([
    prisma.user.findFirst({ where: { id: userId, universityId: auth.universityId } }),
    prisma.role.findUnique({ where: { key: roleKey } }),
  ]);
  if (!user) throw notFound('User not found');
  if (!role) throw notFound('Role not found');
  if (role.key === 'PLATFORM_ADMIN' && !auth.isPlatformAdmin) {
    throw forbidden('Only platform administrators can assign that role');
  }
  if (action === 'add') {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: {
        userId,
        roleId: role.id,
        universityId: auth.universityId,
        assignedById: auth.userId,
      },
      update: {},
    });
  } else {
    await prisma.userRole.deleteMany({ where: { userId, roleId: role.id } });
  }
  writeAudit({
    actorId: auth.userId,
    action: action === 'add' ? 'ADMIN_ROLE_ASSIGNED' : 'ADMIN_ROLE_REVOKED',
    entityType: 'UserRole',
    entityId: userId,
    metadata: { role: role.key },
  });
  return { userId, role: role.key, action };
}

export async function listEmailDomains(auth: AuthContext) {
  const canView = auth.isPlatformAdmin || auth.permissions.includes('admin:manage');
  if (!canView) throw forbidden('Admin permission required');
  return prisma.universityEmailDomain.findMany({
    where: auth.isPlatformAdmin ? {} : { universityId: auth.universityId },
    orderBy: { domain: 'asc' },
    include: { university: { select: { id: true, name: true, slug: true } } },
  });
}

export async function addEmailDomain(
  auth: AuthContext,
  input: { universityId?: string; domain: string; allowSubdomains?: boolean; verify?: boolean },
) {
  if (!auth.isPlatformAdmin) throw forbidden('Platform administrator access required');
  const email = normalizeEmail(`probe@${input.domain.trim().toLowerCase()}`);
  const domain = email.split('@')[1]!;
  assertEduPkDomain(domain, env.UNIVERSITY_EMAIL_SUFFIX);
  const universityId = input.universityId ?? auth.universityId;
  const university = await prisma.university.findUnique({ where: { id: universityId } });
  if (!university) throw notFound('University not found');
  const existing = await prisma.universityEmailDomain.findUnique({ where: { domain } });
  if (existing) throw conflict('That domain is already registered');
  const record = await prisma.universityEmailDomain.create({
    data: {
      universityId,
      domain,
      allowSubdomains: input.allowSubdomains ?? false,
      verifiedAt: input.verify ? new Date() : null,
    },
  });
  writeAudit({
    universityId,
    actorId: auth.userId,
    action: 'ADMIN_EMAIL_DOMAIN_ADDED',
    entityType: 'UniversityEmailDomain',
    entityId: record.id,
    metadata: { domain, verified: Boolean(input.verify) },
  });
  return record;
}

export async function verifyEmailDomain(auth: AuthContext, domainId: string) {
  if (!auth.isPlatformAdmin) throw forbidden('Platform administrator access required');
  const domain = await prisma.universityEmailDomain.findUnique({ where: { id: domainId } });
  if (!domain) throw notFound('Domain not found');
  const updated = await prisma.universityEmailDomain.update({
    where: { id: domainId },
    data: { verifiedAt: new Date() },
  });
  writeAudit({
    universityId: domain.universityId,
    actorId: auth.userId,
    action: 'ADMIN_EMAIL_DOMAIN_VERIFIED',
    entityType: 'UniversityEmailDomain',
    entityId: domainId,
    metadata: { domain: domain.domain },
  });
  return updated;
}
