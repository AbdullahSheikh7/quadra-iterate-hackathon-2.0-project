import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { moderateText } from '../../lib/moderation.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { sanitizeSingleLine, sanitizeText } from '../../lib/sanitize.js';
import type { Prisma } from '@prisma/client';
import type { AuthContext } from '../../types/auth.js';
import { createNotification } from '../notifications/notifications.service.js';

export interface ListingFilters extends PageQuery {
  category?: string;
  condition?: 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR';
  minPriceCents?: number;
  maxPriceCents?: number;
  q?: string;
  sellerId?: string;
  includeSold?: boolean;
}

export interface StartupFilters extends PageQuery {
  q?: string;
  skill?: string;
  founderId?: string;
}

function isMarketplaceModerator(auth: AuthContext) {
  return auth.isPlatformAdmin || auth.permissions.includes('marketplace:moderate');
}

function serializeListing(listing: {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  currency: string;
  condition: string;
  category: string;
  status: string;
  featuredUntil: Date | null;
  createdAt: Date;
  seller?: {
    id: string;
    universityIdNumber: string | null;
    profile: { displayName: string; avatarUrl: string | null } | null;
  } | null;
}) {
  return {
    id: listing.id,
    title: listing.title,
    description: listing.description,
    priceCents: listing.priceCents,
    currency: listing.currency,
    condition: listing.condition,
    category: listing.category,
    status: listing.status,
    featured: Boolean(listing.featuredUntil && listing.featuredUntil > new Date()),
    featuredUntil: listing.featuredUntil,
    createdAt: listing.createdAt,
    seller: listing.seller
      ? {
          id: listing.seller.id,
          displayName: listing.seller.profile?.displayName ?? 'QUADRA member',
          avatarUrl: listing.seller.profile?.avatarUrl ?? null,
          universityIdNumber: listing.seller.universityIdNumber,
        }
      : undefined,
  };
}

const sellerInclude = {
  seller: { include: { profile: true } },
} as const;

export async function listListings(auth: AuthContext, filters: ListingFilters) {
  const where: Prisma.ListingWhereInput = {
    universityId: auth.universityId,
    deletedAt: null,
    ...(filters.includeSold ? { status: { in: ['ACTIVE', 'SOLD'] } } : { status: 'ACTIVE' }),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.condition ? { condition: filters.condition } : {}),
    ...(filters.sellerId ? { sellerId: filters.sellerId } : {}),
    ...(filters.minPriceCents !== undefined || filters.maxPriceCents !== undefined
      ? {
          priceCents: {
            ...(filters.minPriceCents !== undefined ? { gte: filters.minPriceCents } : {}),
            ...(filters.maxPriceCents !== undefined ? { lte: filters.maxPriceCents } : {}),
          },
        }
      : {}),
    ...(filters.q
      ? {
          OR: [
            { title: { contains: filters.q, mode: 'insensitive' as const } },
            { description: { contains: filters.q, mode: 'insensitive' as const } },
            { category: { contains: filters.q, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };
  const listings = await prisma.listing.findMany({
    where,
    orderBy: [{ featuredUntil: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: sellerInclude,
  });
  return { ...pageResult(listings, filters.limit), items: listings.map(serializeListing) };
}

export async function getListing(auth: AuthContext, listingId: string) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, universityId: auth.universityId, deletedAt: null },
    include: sellerInclude,
  });
  if (!listing) throw notFound('Listing not found');
  return serializeListing(listing);
}

export async function createListing(
  auth: AuthContext,
  input: {
    title: string;
    description: string;
    priceCents: number;
    category: string;
    condition?: 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR';
    currency?: string;
  },
) {
  const title = sanitizeSingleLine(input.title, 120);
  const description = sanitizeText(input.description, 3000);
  if (!title || !description) throw badRequest('Title and description are required');
  if (input.priceCents < 0 || input.priceCents > 100_000_000) throw badRequest('Invalid price');
  const moderation = moderateText(`${title}\n${description}`);
  if (!moderation.allowed) {
    throw unprocessable(moderation.reason ?? 'Listing blocked by moderation', [
      { path: 'description', message: moderation.reason ?? 'Listing blocked' },
    ]);
  }
  const listing = await prisma.listing.create({
    data: {
      universityId: auth.universityId,
      sellerId: auth.userId,
      title,
      description,
      priceCents: input.priceCents,
      currency: input.currency ?? 'PKR',
      category: sanitizeSingleLine(input.category, 60),
      condition: input.condition ?? 'GOOD',
      moderationStatus: moderation.status === 'APPROVED' ? 'APPROVED' : 'FLAGGED',
    },
    include: sellerInclude,
  });
  writeAudit({
    actorId: auth.userId,
    action: 'MARKETPLACE_LISTING_CREATED',
    entityType: 'Listing',
    entityId: listing.id,
  });
  return serializeListing(listing);
}

export async function updateListing(
  auth: AuthContext,
  listingId: string,
  input: {
    title?: string;
    description?: string;
    priceCents?: number;
    category?: string;
    condition?: 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR';
  },
) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, universityId: auth.universityId, deletedAt: null },
  });
  if (!listing) throw notFound('Listing not found');
  if (listing.sellerId !== auth.userId && !isMarketplaceModerator(auth)) {
    throw forbidden('You can only edit your own listings');
  }
  if (listing.status !== 'ACTIVE') throw conflict('Only active listings can be edited');
  if (input.priceCents !== undefined && (input.priceCents < 0 || input.priceCents > 100_000_000)) {
    throw badRequest('Invalid price');
  }
  const title = input.title !== undefined ? sanitizeSingleLine(input.title, 120) : undefined;
  const description =
    input.description !== undefined ? sanitizeText(input.description, 3000) : undefined;
  if (title !== undefined || description !== undefined) {
    const moderation = moderateText(
      `${title ?? listing.title}\n${description ?? listing.description}`,
    );
    if (!moderation.allowed)
      throw unprocessable(moderation.reason ?? 'Listing blocked by moderation');
  }
  const updated = await prisma.listing.update({
    where: { id: listingId },
    data: {
      title,
      description,
      priceCents: input.priceCents,
      category: input.category ? sanitizeSingleLine(input.category, 60) : undefined,
      condition: input.condition,
    },
    include: sellerInclude,
  });
  writeAudit({
    actorId: auth.userId,
    action: 'MARKETPLACE_LISTING_UPDATED',
    entityType: 'Listing',
    entityId: listingId,
  });
  return serializeListing(updated);
}

export async function markListingSold(auth: AuthContext, listingId: string) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, universityId: auth.universityId, deletedAt: null },
  });
  if (!listing) throw notFound('Listing not found');
  if (listing.sellerId !== auth.userId && !isMarketplaceModerator(auth)) {
    throw forbidden('You can only update your own listings');
  }
  await prisma.listing.update({ where: { id: listingId }, data: { status: 'SOLD' } });
  writeAudit({
    actorId: auth.userId,
    action: 'MARKETPLACE_LISTING_SOLD',
    entityType: 'Listing',
    entityId: listingId,
  });
}

export async function removeListing(auth: AuthContext, listingId: string) {
  const listing = await prisma.listing.findFirst({
    where: { id: listingId, universityId: auth.universityId, deletedAt: null },
  });
  if (!listing) throw notFound('Listing not found');
  if (listing.sellerId !== auth.userId && !isMarketplaceModerator(auth)) {
    throw forbidden('You can only remove your own listings');
  }
  await prisma.listing.update({
    where: { id: listingId },
    data: { deletedAt: new Date(), status: 'REMOVED' },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'MARKETPLACE_LISTING_REMOVED',
    entityType: 'Listing',
    entityId: listingId,
  });
}

export async function listStartups(auth: AuthContext, filters: StartupFilters) {
  const startups = await prisma.startup.findMany({
    where: {
      universityId: auth.universityId,
      status: 'ACTIVE',
      ...(filters.founderId ? { founderId: filters.founderId } : {}),
      ...(filters.skill ? { skillsNeeded: { has: filters.skill } } : {}),
      ...(filters.q
        ? {
            OR: [
              { name: { contains: filters.q, mode: 'insensitive' as const } },
              { tagline: { contains: filters.q, mode: 'insensitive' as const } },
              { problem: { contains: filters.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: {
      founder: { include: { profile: true } },
      _count: { select: { applications: true } },
    },
  });
  return {
    ...pageResult(startups, filters.limit),
    items: startups.map((startup) => ({
      id: startup.id,
      name: startup.name,
      tagline: startup.tagline,
      problem: startup.problem,
      solution: startup.solution,
      skillsNeeded: startup.skillsNeeded,
      supportGoalCents: startup.supportGoalCents,
      supportCount: startup.supportCount,
      demoUrl: startup.demoUrl,
      createdAt: startup.createdAt,
      applicationCount: startup._count.applications,
      founder: {
        id: startup.founder.id,
        displayName: startup.founder.profile?.displayName ?? 'QUADRA member',
        avatarUrl: startup.founder.profile?.avatarUrl ?? null,
        universityIdNumber: startup.founder.universityIdNumber,
      },
    })),
  };
}

export async function getStartup(auth: AuthContext, startupId: string) {
  const startup = await prisma.startup.findFirst({
    where: { id: startupId, universityId: auth.universityId },
    include: {
      founder: { include: { profile: true } },
      applications: {
        where: { applicantId: auth.userId },
        select: { id: true, status: true, role: true, createdAt: true },
      },
      _count: { select: { applications: true } },
    },
  });
  if (!startup) throw notFound('Startup not found');
  return {
    id: startup.id,
    name: startup.name,
    tagline: startup.tagline,
    problem: startup.problem,
    solution: startup.solution,
    skillsNeeded: startup.skillsNeeded,
    supportGoalCents: startup.supportGoalCents,
    supportCount: startup.supportCount,
    status: startup.status,
    demoUrl: startup.demoUrl,
    createdAt: startup.createdAt,
    applicationCount: startup._count.applications,
    myApplication: startup.applications[0] ?? null,
    founder: {
      id: startup.founder.id,
      displayName: startup.founder.profile?.displayName ?? 'QUADRA member',
      avatarUrl: startup.founder.profile?.avatarUrl ?? null,
      universityIdNumber: startup.founder.universityIdNumber,
    },
  };
}

export async function createStartup(
  auth: AuthContext,
  input: {
    name: string;
    tagline: string;
    problem: string;
    solution: string;
    skillsNeeded?: string[];
    supportGoalCents?: number;
    demoUrl?: string | null;
  },
) {
  const name = sanitizeSingleLine(input.name, 80);
  const tagline = sanitizeSingleLine(input.tagline, 140);
  const problem = sanitizeText(input.problem, 2000);
  const solution = sanitizeText(input.solution, 2000);
  if (!name || !tagline || !problem || !solution)
    throw badRequest('All startup fields are required');
  const moderation = moderateText(`${name}\n${tagline}\n${problem}\n${solution}`);
  if (!moderation.allowed)
    throw unprocessable(moderation.reason ?? 'Startup blocked by moderation');
  const startup = await prisma.startup.create({
    data: {
      universityId: auth.universityId,
      founderId: auth.userId,
      name,
      tagline,
      problem,
      solution,
      skillsNeeded: (input.skillsNeeded ?? [])
        .map((skill) => sanitizeSingleLine(skill, 40))
        .slice(0, 12),
      supportGoalCents: input.supportGoalCents,
      demoUrl: input.demoUrl ?? undefined,
    },
    include: { founder: { include: { profile: true } } },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'STARTUP_CREATED',
    entityType: 'Startup',
    entityId: startup.id,
  });
  return {
    id: startup.id,
    name: startup.name,
    tagline: startup.tagline,
    createdAt: startup.createdAt,
  };
}

export async function applyToStartup(
  auth: AuthContext,
  startupId: string,
  input: { role?: string; message?: string },
) {
  const startup = await prisma.startup.findFirst({
    where: { id: startupId, universityId: auth.universityId },
  });
  if (!startup) throw notFound('Startup not found');
  if (startup.founderId === auth.userId) throw badRequest('You cannot apply to your own startup');
  const existing = await prisma.startupApplication.findUnique({
    where: { startupId_applicantId: { startupId, applicantId: auth.userId } },
  });
  if (existing) throw conflict('You have already applied to this startup');
  const application = await prisma.startupApplication.create({
    data: {
      startupId,
      applicantId: auth.userId,
      role: input.role ? sanitizeSingleLine(input.role, 80) : undefined,
      message: input.message ? sanitizeText(input.message, 1000) : undefined,
    },
  });
  await createNotification({
    universityId: auth.universityId,
    userId: startup.founderId,
    type: 'MARKETPLACE',
    title: 'New startup application',
    body: `A student applied to join ${startup.name}.`,
    data: { startupId, applicationId: application.id },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'STARTUP_APPLICATION_SUBMITTED',
    entityType: 'StartupApplication',
    entityId: application.id,
    metadata: { startupId },
  });
  return { applicationId: application.id, status: application.status };
}

export async function listMyApplications(auth: AuthContext) {
  const applications = await prisma.startupApplication.findMany({
    where: { applicantId: auth.userId, startup: { universityId: auth.universityId } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: { startup: { select: { id: true, name: true, tagline: true, status: true } } },
  });
  return applications;
}

export async function supportStartup(auth: AuthContext, startupId: string) {
  const startup = await prisma.startup.findFirst({
    where: { id: startupId, universityId: auth.universityId },
    select: { id: true, founderId: true, name: true, supportCount: true },
  });
  if (!startup) throw notFound('Startup not found');
  if (startup.founderId === auth.userId) throw badRequest('You cannot support your own startup');
  const updated = await prisma.startup.update({
    where: { id: startupId },
    data: { supportCount: { increment: 1 } },
    select: { supportCount: true },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'STARTUP_SUPPORTED',
    entityType: 'Startup',
    entityId: startupId,
  });
  return { supported: true, supportCount: updated.supportCount };
}
