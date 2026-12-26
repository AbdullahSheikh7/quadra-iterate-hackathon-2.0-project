import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { moderateText } from '../../lib/moderation.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { sanitizeSingleLine, sanitizeText } from '../../lib/sanitize.js';
import { emitToElection } from '../../sockets/io.js';
import type { AuthContext } from '../../types/auth.js';
import { createNotification } from '../notifications/notifications.service.js';

function isSocietyManager(auth: AuthContext) {
  return auth.isPlatformAdmin || auth.permissions.includes('society:manage');
}

async function assertSocietyInTenant(auth: AuthContext, societyId: string) {
  const society = await prisma.society.findUnique({ where: { id: societyId } });
  if (!society || society.universityId !== auth.universityId) throw notFound('Society not found');
  return society;
}

async function assertOfficer(auth: AuthContext, societyId: string) {
  const society = await assertSocietyInTenant(auth, societyId);
  if (isSocietyManager(auth) || society.adminUserId === auth.userId) return society;
  const membership = await prisma.societyMembership.findUnique({
    where: { societyId_userId: { societyId, userId: auth.userId } },
  });
  if (!membership || (membership.role !== 'OFFICER' && membership.role !== 'ADMIN')) {
    throw forbidden('Society officer access required');
  }
  return society;
}

export async function listSocieties(auth: AuthContext, page: PageQuery & { q?: string }) {
  const societies = await prisma.society.findMany({
    where: {
      universityId: auth.universityId,
      ...(page.q
        ? {
            OR: [
              { name: { contains: page.q, mode: 'insensitive' as const } },
              { description: { contains: page.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    include: { _count: { select: { memberships: true, events: true } } },
  });
  const memberships = await prisma.societyMembership.findMany({
    where: { userId: auth.userId, societyId: { in: societies.map((society) => society.id) } },
    select: { societyId: true, role: true },
  });
  const bySociety = new Map(
    memberships.map((membership) => [membership.societyId, membership.role]),
  );
  return {
    ...pageResult(societies, page.limit),
    items: societies.map((society) => ({
      id: society.id,
      name: society.name,
      slug: society.slug,
      description: society.description,
      memberCount: society._count.memberships,
      eventCount: society._count.events,
      role: bySociety.get(society.id) ?? null,
    })),
  };
}

export async function getSociety(auth: AuthContext, societyId: string) {
  const society = await prisma.society.findUnique({
    where: { id: societyId },
    include: {
      department: { select: { code: true, name: true } },
      adminUser: { include: { profile: true } },
      memberships: {
        take: 100,
        orderBy: { joinedAt: 'asc' },
        include: { user: { include: { profile: true } } },
      },
      events: {
        orderBy: { startsAt: 'asc' },
        take: 20,
        include: { _count: { select: { rsvps: true } } },
      },
      announcements: { orderBy: { createdAt: 'desc' }, take: 20 },
      _count: { select: { memberships: true } },
    },
  });
  if (!society || society.universityId !== auth.universityId) throw notFound('Society not found');
  const myMembership = society.memberships.find((membership) => membership.userId === auth.userId);
  return {
    id: society.id,
    name: society.name,
    slug: society.slug,
    description: society.description,
    department: society.department,
    admin: society.adminUser
      ? {
          id: society.adminUser.id,
          displayName: society.adminUser.profile?.displayName ?? 'QUADRA member',
        }
      : null,
    memberCount: society._count.memberships,
    myRole: myMembership?.role ?? null,
    members: society.memberships.map((membership) => ({
      id: membership.user.id,
      role: membership.role,
      displayName: membership.user.profile?.displayName ?? 'QUADRA member',
      avatarUrl: membership.user.profile?.avatarUrl ?? null,
      universityIdNumber: membership.user.universityIdNumber,
    })),
    events: society.events.map((event) => ({
      id: event.id,
      title: event.title,
      description: event.description,
      startsAt: event.startsAt,
      location: event.location,
      rsvpCount: event._count.rsvps,
    })),
    announcements: society.announcements,
  };
}

export async function createSociety(
  auth: AuthContext,
  input: {
    name: string;
    slug?: string;
    description?: string;
    departmentId?: string;
    adminUserId?: string;
  },
) {
  if (!isSocietyManager(auth)) throw forbidden('Society management permission required');
  const name = sanitizeSingleLine(input.name, 100);
  if (!name) throw badRequest('Society name is required');
  const baseSlug =
    input.slug?.trim().toLowerCase() ??
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  const slug = baseSlug.slice(0, 60) || `society-${Date.now()}`;
  if (input.departmentId) {
    const department = await prisma.department.findFirst({
      where: { id: input.departmentId, universityId: auth.universityId },
      select: { id: true },
    });
    if (!department) throw badRequest('Department not found in your university');
  }
  const society = await prisma.society.create({
    data: {
      universityId: auth.universityId,
      name,
      slug,
      description: input.description ? sanitizeText(input.description, 2000) : undefined,
      departmentId: input.departmentId,
      adminUserId: input.adminUserId ?? auth.userId,
    },
  });
  await prisma.societyMembership.upsert({
    where: { societyId_userId: { societyId: society.id, userId: auth.userId } },
    create: { societyId: society.id, userId: auth.userId, role: 'ADMIN' },
    update: { role: 'ADMIN' },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'SOCIETY_CREATED',
    entityType: 'Society',
    entityId: society.id,
  });
  return society;
}

export async function joinSociety(auth: AuthContext, societyId: string) {
  await assertSocietyInTenant(auth, societyId);
  await prisma.societyMembership.upsert({
    where: { societyId_userId: { societyId, userId: auth.userId } },
    create: { societyId, userId: auth.userId, role: 'MEMBER' },
    update: {},
  });
  return { joined: true, societyId };
}

export async function leaveSociety(auth: AuthContext, societyId: string) {
  const society = await assertSocietyInTenant(auth, societyId);
  if (society.adminUserId === auth.userId)
    throw badRequest('Transfer society admin before leaving');
  await prisma.societyMembership.deleteMany({
    where: { societyId, userId: auth.userId },
  });
  return { left: true, societyId };
}

export async function createAnnouncement(
  auth: AuthContext,
  societyId: string,
  input: { title: string; body: string; isOfficial?: boolean },
) {
  const society = await assertOfficer(auth, societyId);
  const title = sanitizeSingleLine(input.title, 160);
  const body = sanitizeText(input.body, 4000);
  if (!title || !body) throw badRequest('Title and body are required');
  const moderation = moderateText(`${title}\n${body}`);
  if (!moderation.allowed) throw unprocessable(moderation.reason ?? 'Announcement blocked');
  const announcement = await prisma.announcement.create({
    data: {
      societyId,
      authorId: auth.userId,
      title,
      body,
      isOfficial: input.isOfficial ?? true,
    },
  });
  const members = await prisma.societyMembership.findMany({
    where: { societyId, userId: { not: auth.userId } },
    select: { userId: true },
    take: 500,
  });
  await Promise.all(
    members.map((member) =>
      createNotification({
        universityId: society.universityId,
        userId: member.userId,
        type: 'SYSTEM',
        title: `${society.name}: ${title}`,
        body: body.slice(0, 140),
        data: { societyId, announcementId: announcement.id },
      }),
    ),
  );
  writeAudit({
    actorId: auth.userId,
    action: 'SOCIETY_ANNOUNCEMENT_CREATED',
    entityType: 'Announcement',
    entityId: announcement.id,
  });
  return announcement;
}

export async function createEvent(
  auth: AuthContext,
  societyId: string,
  input: { title: string; description?: string; startsAt: string; location?: string },
) {
  await assertOfficer(auth, societyId);
  const startsAt = new Date(input.startsAt);
  if (Number.isNaN(startsAt.getTime())) throw badRequest('Invalid event start time');
  const title = sanitizeSingleLine(input.title, 160);
  if (!title) throw badRequest('Event title is required');
  const event = await prisma.societyEvent.create({
    data: {
      societyId,
      title,
      description: input.description ? sanitizeText(input.description, 2000) : undefined,
      startsAt,
      location: input.location ? sanitizeSingleLine(input.location, 160) : undefined,
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'SOCIETY_EVENT_CREATED',
    entityType: 'SocietyEvent',
    entityId: event.id,
  });
  return event;
}

export async function rsvpEvent(
  auth: AuthContext,
  societyId: string,
  eventId: string,
  status: 'GOING' | 'INTERESTED' | 'NOT_GOING',
) {
  await assertSocietyInTenant(auth, societyId);
  const event = await prisma.societyEvent.findFirst({ where: { id: eventId, societyId } });
  if (!event) throw notFound('Event not found');
  await prisma.eventRsvp.upsert({
    where: { eventId_userId: { eventId, userId: auth.userId } },
    create: { eventId, userId: auth.userId, status },
    update: { status },
  });
  return { eventId, status };
}

/* ------------------------------- elections ------------------------------- */

export interface ElectionFilters extends PageQuery {
  status?: 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED';
  societyId?: string;
}

function electionInclude(auth: AuthContext) {
  return {
    society: { select: { id: true, name: true, slug: true } },
    candidates: {
      include: { user: { include: { profile: true } } },
      orderBy: { createdAt: 'asc' as const },
    },
    eligibilities: true,
    voters: { where: { userId: auth.userId }, select: { votedAt: true, receiptHash: true } },
    _count: { select: { voters: true } },
  };
}

export async function listElections(auth: AuthContext, filters: ElectionFilters) {
  const elections = await prisma.election.findMany({
    where: {
      universityId: auth.universityId,
      ...(filters.status
        ? { status: filters.status }
        : { status: { in: ['OPEN', 'CLOSED', 'PUBLISHED'] } }),
      ...(filters.societyId ? { societyId: filters.societyId } : {}),
    },
    orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
    take: filters.limit,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
    include: electionInclude(auth),
  });
  return {
    ...pageResult(elections, filters.limit),
    items: elections.map((election) => ({
      id: election.id,
      title: election.title,
      description: election.description,
      status: election.status,
      startsAt: election.startsAt,
      endsAt: election.endsAt,
      society: election.society,
      candidateCount: election.candidates.length,
      voterCount: election._count.voters,
      hasVoted: election.voters.length > 0,
    })),
  };
}

export async function getElection(auth: AuthContext, electionId: string) {
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: electionInclude(auth),
  });
  if (!election || election.universityId !== auth.universityId)
    throw notFound('Election not found');
  const resultVisible = election.status === 'CLOSED' || election.status === 'PUBLISHED';
  const results = resultVisible ? await tally(electionId) : undefined;
  return {
    id: election.id,
    title: election.title,
    description: election.description,
    status: election.status,
    startsAt: election.startsAt,
    endsAt: election.endsAt,
    society: election.society,
    eligibility: election.eligibilities.map((rule) => ({
      batchId: rule.batchId,
      departmentId: rule.departmentId,
      sectionId: rule.sectionId,
      societyId: rule.societyId,
    })),
    candidates: election.candidates.map((candidate) => ({
      id: candidate.id,
      manifesto: candidate.manifesto,
      user: {
        id: candidate.user.id,
        displayName: candidate.user.profile?.displayName ?? 'QUADRA member',
        avatarUrl: candidate.user.profile?.avatarUrl ?? null,
        universityIdNumber: candidate.user.universityIdNumber,
      },
    })),
    hasVoted: election.voters.length > 0,
    voterCount: election._count.voters,
    results,
  };
}

export async function createElection(
  auth: AuthContext,
  input: {
    title: string;
    description?: string;
    startsAt: string;
    endsAt: string;
    societyId?: string;
    eligibility?: Array<{ batchId?: string; departmentId?: string; sectionId?: string }>;
  },
) {
  const canCreate =
    isSocietyManager(auth) || auth.permissions.includes('election:manage') || auth.isPlatformAdmin;
  if (!canCreate) throw forbidden('Election management permission required');
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
    throw badRequest('Election end time must be after the start time');
  }
  if (input.societyId) await assertSocietyInTenant(auth, input.societyId);
  for (const rule of input.eligibility ?? []) {
    if (rule.batchId) {
      const batch = await prisma.batch.findFirst({
        where: { id: rule.batchId, universityId: auth.universityId },
      });
      if (!batch) throw badRequest('Eligibility batch not found in your university');
    }
    if (rule.departmentId) {
      const department = await prisma.department.findFirst({
        where: { id: rule.departmentId, universityId: auth.universityId },
      });
      if (!department) throw badRequest('Eligibility department not found in your university');
    }
    if (rule.sectionId) {
      const section = await prisma.section.findFirst({
        where: { id: rule.sectionId, universityId: auth.universityId },
      });
      if (!section) throw badRequest('Eligibility section not found in your university');
    }
  }
  const election = await prisma.election.create({
    data: {
      universityId: auth.universityId,
      societyId: input.societyId,
      title: sanitizeSingleLine(input.title, 160),
      description: input.description ? sanitizeText(input.description, 3000) : undefined,
      startsAt,
      endsAt,
      status: 'DRAFT',
      eligibilities: {
        create: (input.eligibility ?? []).map((rule) => ({
          universityId: auth.universityId,
          batchId: rule.batchId,
          departmentId: rule.departmentId,
          sectionId: rule.sectionId,
          societyId: input.societyId,
        })),
      },
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'ELECTION_CREATED',
    entityType: 'Election',
    entityId: election.id,
  });
  return election;
}

export async function addCandidate(
  auth: AuthContext,
  electionId: string,
  input: { userId: string; manifesto?: string },
) {
  const election = await prisma.election.findUnique({ where: { id: electionId } });
  if (!election || election.universityId !== auth.universityId)
    throw notFound('Election not found');
  if (election.status !== 'DRAFT')
    throw badRequest('Candidates can only be added while the election is a draft');
  const canManage =
    isSocietyManager(auth) || auth.permissions.includes('election:manage') || auth.isPlatformAdmin;
  if (!canManage) throw forbidden('Election management permission required');
  const user = await prisma.user.findFirst({
    where: { id: input.userId, universityId: auth.universityId, status: 'ACTIVE' },
    select: { id: true },
  });
  if (!user) throw badRequest('Candidate must be an active member of your university');
  const candidate = await prisma.candidate.create({
    data: {
      electionId,
      userId: input.userId,
      manifesto: input.manifesto ? sanitizeText(input.manifesto, 3000) : undefined,
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'ELECTION_CANDIDATE_ADDED',
    entityType: 'Candidate',
    entityId: candidate.id,
    metadata: { electionId },
  });
  return candidate;
}

export async function setElectionStatus(
  auth: AuthContext,
  electionId: string,
  status: 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED',
) {
  const election = await prisma.election.findUnique({ where: { id: electionId } });
  if (!election || election.universityId !== auth.universityId)
    throw notFound('Election not found');
  const canManage =
    isSocietyManager(auth) || auth.permissions.includes('election:manage') || auth.isPlatformAdmin;
  if (!canManage) throw forbidden('Election management permission required');
  const allowed: Record<string, string[]> = {
    DRAFT: ['OPEN'],
    OPEN: ['CLOSED', 'DRAFT'],
    CLOSED: ['PUBLISHED', 'OPEN'],
    PUBLISHED: [],
  };
  if (!allowed[election.status]?.includes(status)) {
    throw badRequest(`Cannot move election from ${election.status} to ${status}`);
  }
  if (status === 'OPEN' && election.endsAt <= new Date()) {
    throw badRequest('Extend the end time before opening this election');
  }
  const updated = await prisma.election.update({
    where: { id: electionId },
    data: { status },
  });
  emitToElection(auth.universityId, electionId, 'election:status', {
    electionId,
    status,
    updatedAt: updated.updatedAt.toISOString(),
  });
  writeAudit({
    actorId: auth.userId,
    action: 'ELECTION_STATUS_CHANGED',
    entityType: 'Election',
    entityId: electionId,
    metadata: { from: election.status, to: status },
  });
  return updated;
}

async function tally(electionId: string) {
  const candidates = await prisma.candidate.findMany({
    where: { electionId },
    include: { user: { include: { profile: true } } },
  });
  const votes = await prisma.electionVote.groupBy({
    by: ['candidateId'],
    where: { electionId },
    _count: { _all: true },
  });
  const counts = new Map(votes.map((vote) => [vote.candidateId, vote._count._all]));
  const totalVotes = votes.reduce((total, vote) => total + vote._count._all, 0);
  return {
    totalVotes,
    candidates: candidates
      .map((candidate) => ({
        candidateId: candidate.id,
        displayName: candidate.user.profile?.displayName ?? 'QUADRA member',
        votes: counts.get(candidate.id) ?? 0,
      }))
      .sort((left, right) => right.votes - left.votes),
  };
}

export async function castVote(auth: AuthContext, electionId: string, candidateId: string) {
  const election = await prisma.election.findUnique({
    where: { id: electionId },
    include: { eligibilities: true },
  });
  if (!election || election.universityId !== auth.universityId)
    throw notFound('Election not found');
  const now = new Date();
  if (election.status !== 'OPEN') throw badRequest('This election is not open for voting');
  if (now < election.startsAt) throw badRequest('Voting has not started yet');
  if (now > election.endsAt) throw badRequest('Voting has closed');

  const candidate = await prisma.candidate.findFirst({
    where: { id: candidateId, electionId },
    include: { user: { select: { universityId: true } } },
  });
  if (!candidate || candidate.user.universityId !== auth.universityId) {
    throw badRequest('Candidate does not belong to this election');
  }

  const existingVote = await prisma.electionVoter.findUnique({
    where: { electionId_userId: { electionId, userId: auth.userId } },
  });
  if (existingVote) throw conflict('You have already voted in this election');

  await assertEligible(auth, election);
  if (election.societyId) {
    const membership = await prisma.societyMembership.findUnique({
      where: { societyId_userId: { societyId: election.societyId, userId: auth.userId } },
    });
    if (!membership) throw forbidden('Only society members can vote in this election');
  }

  const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const receiptHash = (await import('../../lib/crypto.js')).createVoteReceipt(
    electionId,
    auth.userId,
    nonce,
  );

  await prisma.$transaction(async (tx) => {
    await tx.electionVoter.create({
      data: { electionId, userId: auth.userId, receiptHash },
    });
    await tx.electionVote.create({ data: { electionId, candidateId } });
  });

  emitToElection(auth.universityId, electionId, 'election:vote', {
    electionId,
    totalVotes: await prisma.electionVote.count({ where: { electionId } }),
  });
  writeAudit({
    actorId: auth.userId,
    action: 'ELECTION_VOTE_CAST',
    entityType: 'Election',
    entityId: electionId,
    metadata: { anonymous: true },
  });
  return { voted: true, receiptHash, electionId };
}

async function assertEligible(
  auth: AuthContext,
  election: {
    eligibilities: Array<{
      batchId: string | null;
      departmentId: string | null;
      sectionId: string | null;
      societyId: string | null;
    }>;
  },
) {
  if (election.eligibilities.length === 0) return;
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { universityIdNumber: true, universityId: true },
  });
  const registry =
    user?.universityIdNumber != null
      ? await prisma.studentRegistryEntry.findUnique({
          where: {
            universityId_universityIdNumber: {
              universityId: user.universityId,
              universityIdNumber: user.universityIdNumber,
            },
          },
        })
      : null;
  const batch = registry
    ? await prisma.batch.findUnique({
        where: { universityId_year: { universityId: auth.universityId, year: registry.batchYear } },
      })
    : null;
  const department = registry
    ? await prisma.department.findUnique({
        where: {
          universityId_code: { universityId: auth.universityId, code: registry.departmentCode },
        },
      })
    : null;
  const section =
    batch && department
      ? await prisma.section.findUnique({
          where: {
            universityId_departmentId_batchId_name: {
              universityId: auth.universityId,
              departmentId: department.id,
              batchId: batch.id,
              name: registry!.sectionName,
            },
          },
        })
      : null;

  const eligible = election.eligibilities.some((rule) => {
    if (rule.batchId && rule.batchId !== batch?.id) return false;
    if (rule.departmentId && rule.departmentId !== department?.id) return false;
    if (rule.sectionId && rule.sectionId !== section?.id) return false;
    return true;
  });
  if (!eligible) throw forbidden('You are not eligible to vote in this election');
}

export async function getReceiptStatus(auth: AuthContext, electionId: string) {
  const voter = await prisma.electionVoter.findUnique({
    where: { electionId_userId: { electionId, userId: auth.userId } },
    select: { receiptHash: true, votedAt: true },
  });
  if (!voter) return { hasVoted: false };
  return { hasVoted: true, receiptHash: voter.receiptHash, votedAt: voter.votedAt };
}
