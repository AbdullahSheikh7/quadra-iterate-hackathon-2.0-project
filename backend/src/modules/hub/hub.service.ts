import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { sanitizeSingleLine, sanitizeText } from '../../lib/sanitize.js';
import type { AuthContext } from '../../types/auth.js';
import { createNotification } from '../notifications/notifications.service.js';

function canPublish(auth: AuthContext) {
  return (
    auth.isPlatformAdmin ||
    auth.permissions.includes('hub:manage') ||
    auth.permissions.includes('notice:manage')
  );
}

export interface NoticeFilters extends PageQuery {
  category?: 'EXAM' | 'SCHOLARSHIP' | 'HACKATHON' | 'GENERAL';
  q?: string;
}

export async function listNotices(auth: AuthContext, filters: NoticeFilters) {
  const notices = await prisma.notice.findMany({
    where: {
      universityId: auth.universityId,
      ...(filters.category ? { category: filters.category } : {}),
      ...(filters.q
        ? {
            OR: [
              { title: { contains: filters.q, mode: 'insensitive' as const } },
              { body: { contains: filters.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: { author: { include: { profile: true } } },
  });
  return {
    ...pageResult(notices, filters.limit),
    items: notices.map((notice) => ({
      id: notice.id,
      title: notice.title,
      body: notice.body,
      category: notice.category,
      pinned: notice.pinned,
      publishedAt: notice.publishedAt,
      author: {
        id: notice.author.id,
        displayName: notice.author.profile?.displayName ?? 'QUADRA member',
      },
    })),
  };
}

export async function createNotice(
  auth: AuthContext,
  input: {
    title: string;
    body: string;
    category?: 'EXAM' | 'SCHOLARSHIP' | 'HACKATHON' | 'GENERAL';
    pinned?: boolean;
  },
) {
  if (!canPublish(auth)) throw forbidden('Hub management permission required');
  const title = sanitizeSingleLine(input.title, 180);
  const body = sanitizeText(input.body, 6000);
  if (!title || !body) throw badRequest('Title and body are required');
  const notice = await prisma.notice.create({
    data: {
      universityId: auth.universityId,
      authorId: auth.userId,
      title,
      body,
      category: input.category ?? 'GENERAL',
      pinned: input.pinned ?? false,
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'HUB_NOTICE_CREATED',
    entityType: 'Notice',
    entityId: notice.id,
    metadata: { category: notice.category },
  });
  return notice;
}

export async function deleteNotice(auth: AuthContext, noticeId: string) {
  const notice = await prisma.notice.findFirst({
    where: { id: noticeId, universityId: auth.universityId },
  });
  if (!notice) throw notFound('Notice not found');
  if (!canPublish(auth) && notice.authorId !== auth.userId) {
    throw forbidden('You cannot delete this notice');
  }
  await prisma.notice.delete({ where: { id: noticeId } });
  writeAudit({
    actorId: auth.userId,
    action: 'HUB_NOTICE_DELETED',
    entityType: 'Notice',
    entityId: noticeId,
  });
}

/* ------------------------------ faculty labs ----------------------------- */

export interface LabFilters extends PageQuery {
  departmentId?: string;
  status?: 'OPEN' | 'CLOSED';
  q?: string;
}

async function isFacultyOrManager(auth: AuthContext) {
  if (auth.isPlatformAdmin) return true;
  if (auth.permissions.includes('faculty:manage') || auth.permissions.includes('hub:manage')) {
    return true;
  }
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    include: { roles: { include: { role: true } } },
  });
  return Boolean(user?.roles.some((entry) => ['FACULTY', 'ADMIN'].includes(entry.role.key)));
}

export async function listLabs(auth: AuthContext, filters: LabFilters) {
  const labs = await prisma.facultyLab.findMany({
    where: {
      universityId: auth.universityId,
      ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.q
        ? {
            OR: [
              { title: { contains: filters.q, mode: 'insensitive' as const } },
              { description: { contains: filters.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: {
      faculty: { include: { profile: true } },
      department: { select: { code: true, name: true } },
      _count: { select: { applications: true } },
    },
  });
  return {
    ...pageResult(labs, filters.limit),
    items: labs.map((lab) => ({
      id: lab.id,
      title: lab.title,
      description: lab.description,
      positions: lab.positions,
      status: lab.status,
      createdAt: lab.createdAt,
      applicationCount: lab._count.applications,
      department: lab.department,
      faculty: {
        id: lab.faculty.id,
        displayName: lab.faculty.profile?.displayName ?? 'Faculty member',
        headline: lab.faculty.profile?.headline ?? null,
        avatarUrl: lab.faculty.profile?.avatarUrl ?? null,
      },
    })),
  };
}

export async function createLab(
  auth: AuthContext,
  input: { title: string; description: string; positions?: number; departmentId?: string },
) {
  if (!(await isFacultyOrManager(auth))) throw forbidden('Faculty access required');
  if (input.departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: input.departmentId, universityId: auth.universityId },
      select: { id: true },
    });
    if (!department) throw badRequest('Department not found in your university');
  }
  const title = sanitizeSingleLine(input.title, 180);
  const description = sanitizeText(input.description, 4000);
  if (!title || !description) throw badRequest('Title and description are required');
  const lab = await prisma.facultyLab.create({
    data: {
      universityId: auth.universityId,
      facultyId: auth.userId,
      departmentId: input.departmentId,
      title,
      description,
      positions: Math.min(Math.max(input.positions ?? 1, 1), 50),
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'FACULTY_LAB_CREATED',
    entityType: 'FacultyLab',
    entityId: lab.id,
  });
  return lab;
}

export async function applyToLab(auth: AuthContext, labId: string, message?: string) {
  const lab = await prisma.facultyLab.findFirst({
    where: { id: labId, universityId: auth.universityId },
  });
  if (!lab) throw notFound('Lab not found');
  if (lab.status !== 'OPEN') throw badRequest('This lab is not accepting applications');
  if (lab.facultyId === auth.userId) throw badRequest('You cannot apply to your own lab');
  const existing = await prisma.labApplication.findUnique({
    where: { labId_applicantId: { labId, applicantId: auth.userId } },
  });
  if (existing) throw badRequest('You have already applied to this lab');
  const application = await prisma.labApplication.create({
    data: {
      labId,
      applicantId: auth.userId,
      message: message ? sanitizeText(message, 1000) : undefined,
    },
  });
  await createNotification({
    universityId: auth.universityId,
    userId: lab.facultyId,
    type: 'HUB',
    title: 'New lab application',
    body: `A student applied to ${lab.title}.`,
    data: { labId, applicationId: application.id },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'FACULTY_LAB_APPLIED',
    entityType: 'LabApplication',
    entityId: application.id,
    metadata: { labId },
  });
  return { applicationId: application.id, status: application.status };
}

export async function listMyLabApplications(auth: AuthContext) {
  return prisma.labApplication.findMany({
    where: { applicantId: auth.userId, lab: { universityId: auth.universityId } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { lab: { select: { id: true, title: true, status: true } } },
  });
}

export async function hubOverview(auth: AuthContext) {
  const [notices, labs, pinned, departments] = await Promise.all([
    prisma.notice.count({ where: { universityId: auth.universityId } }),
    prisma.facultyLab.count({ where: { universityId: auth.universityId, status: 'OPEN' } }),
    prisma.notice.findMany({
      where: { universityId: auth.universityId, pinned: true },
      orderBy: { publishedAt: 'desc' },
      take: 5,
      select: { id: true, title: true, category: true, publishedAt: true },
    }),
    prisma.department.findMany({
      where: { universityId: auth.universityId },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
  ]);
  return { noticeCount: notices, openLabs: labs, pinnedNotices: pinned, departments };
}
