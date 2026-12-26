import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { badRequest, forbidden, notFound } from '../../lib/errors.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import type { AuthContext } from '../../types/auth.js';

export const BOOST_PLANS = {
  SPARK: {
    key: 'SPARK',
    days: 3,
    priceCents: 15000,
    impressions: 1500,
    description: '3 days of campus-wide reach',
  },
  SPOTLIGHT: {
    key: 'SPOTLIGHT',
    days: 7,
    priceCents: 35000,
    impressions: 5000,
    description: '7 days plus alumni spotlight',
  },
  LAUNCHPAD: {
    key: 'LAUNCHPAD',
    days: 14,
    priceCents: 65000,
    impressions: 12000,
    description: '14 days, priority placement',
  },
} as const;

export type BoostPlanKey = keyof typeof BOOST_PLANS;

export function listPlans() {
  return Object.values(BOOST_PLANS).map((plan) => ({
    plan: plan.key,
    days: plan.days,
    priceCents: plan.priceCents,
    currency: 'PKR',
    estimatedImpressions: plan.impressions,
    description: plan.description,
  }));
}

async function assertOwnedTarget(
  auth: AuthContext,
  targetType: 'LISTING' | 'STARTUP' | 'PROFILE',
  targetId: string,
) {
  if (targetType === 'LISTING') {
    const listing = await prisma.listing.findFirst({
      where: { id: targetId, universityId: auth.universityId, deletedAt: null },
      select: { sellerId: true },
    });
    if (!listing) throw notFound('Listing not found');
    if (listing.sellerId !== auth.userId && !auth.isPlatformAdmin) {
      throw forbidden('You can only boost your own listing');
    }
    return;
  }
  if (targetType === 'STARTUP') {
    const startup = await prisma.startup.findFirst({
      where: { id: targetId, universityId: auth.universityId },
      select: { founderId: true },
    });
    if (!startup) throw notFound('Startup not found');
    if (startup.founderId !== auth.userId && !auth.isPlatformAdmin) {
      throw forbidden('You can only boost your own startup');
    }
    return;
  }
  if (targetId !== auth.userId && !auth.isPlatformAdmin) {
    throw forbidden('You can only boost your own profile');
  }
}

export async function createBoost(
  auth: AuthContext,
  input: {
    targetType: 'LISTING' | 'STARTUP' | 'PROFILE';
    targetId: string;
    plan: BoostPlanKey;
    audience?: string;
  },
) {
  const plan = BOOST_PLANS[input.plan];
  if (!plan) throw badRequest('Unknown boost plan');
  await assertOwnedTarget(auth, input.targetType, input.targetId);

  const now = new Date();
  const endsAt = new Date(now.getTime() + plan.days * 24 * 60 * 60 * 1000);
  const campaign = await prisma.boostCampaign.create({
    data: {
      universityId: auth.universityId,
      ownerId: auth.userId,
      targetType: input.targetType,
      targetId: input.targetId,
      plan: input.plan,
      audience: input.audience?.trim().slice(0, 200) ?? 'Entire university',
      startsAt: now,
      endsAt,
      priceCents: plan.priceCents,
      status: 'ACTIVE',
      simulatedImpressions: 0,
      simulatedClicks: 0,
      isSimulated: true,
    },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'BOOST_CREATED',
    entityType: 'BoostCampaign',
    entityId: campaign.id,
    metadata: { plan: input.plan, targetType: input.targetType },
  });
  return {
    id: campaign.id,
    plan: campaign.plan,
    targetType: campaign.targetType,
    targetId: campaign.targetId,
    startsAt: campaign.startsAt,
    endsAt: campaign.endsAt,
    priceCents: campaign.priceCents,
    status: campaign.status,
    simulated: true,
    note: 'Boost delivery is simulated in this development build. No payment is taken.',
  };
}

export async function listMyBoosts(auth: AuthContext, page: PageQuery) {
  const campaigns = await prisma.boostCampaign.findMany({
    where: { ownerId: auth.userId, universityId: auth.universityId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
  });
  return {
    ...pageResult(campaigns, page.limit),
    items: campaigns.map((campaign) => ({
      ...campaign,
      active: campaign.status === 'ACTIVE' && campaign.endsAt > new Date(),
    })),
  };
}

export async function cancelBoost(auth: AuthContext, boostId: string) {
  const campaign = await prisma.boostCampaign.findFirst({
    where: { id: boostId, universityId: auth.universityId },
  });
  if (!campaign) throw notFound('Boost campaign not found');
  if (campaign.ownerId !== auth.userId && !auth.isPlatformAdmin) {
    throw forbidden('You can only cancel your own boost');
  }
  await prisma.boostCampaign.update({
    where: { id: boostId },
    data: { status: 'CANCELLED' },
  });
  writeAudit({
    actorId: auth.userId,
    action: 'BOOST_CANCELLED',
    entityType: 'BoostCampaign',
    entityId: boostId,
  });
}

export async function recordBoostEvent(
  auth: AuthContext,
  boostId: string,
  event: 'impression' | 'click',
) {
  const campaign = await prisma.boostCampaign.findFirst({
    where: { id: boostId, universityId: auth.universityId, status: 'ACTIVE' },
  });
  if (!campaign) throw notFound('Active boost campaign not found');
  if (campaign.endsAt <= new Date()) {
    await prisma.boostCampaign.update({ where: { id: boostId }, data: { status: 'EXPIRED' } });
    throw badRequest('Boost campaign has expired');
  }
  await prisma.boostCampaign.update({
    where: { id: boostId },
    data:
      event === 'impression'
        ? { simulatedImpressions: { increment: 1 } }
        : { simulatedClicks: { increment: 1 } },
  });
  return { recorded: true, event };
}

export async function listActiveBoosts(auth: AuthContext) {
  const campaigns = await prisma.boostCampaign.findMany({
    where: {
      universityId: auth.universityId,
      status: 'ACTIVE',
      endsAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: { owner: { include: { profile: true } } },
    distinct: ['targetType', 'targetId'],
  });
  return campaigns.map((campaign) => ({
    id: campaign.id,
    targetType: campaign.targetType,
    targetId: campaign.targetId,
    plan: campaign.plan,
    audience: campaign.audience,
    endsAt: campaign.endsAt,
    owner: {
      id: campaign.owner.id,
      displayName: campaign.owner.profile?.displayName ?? 'QUADRA member',
    },
    simulated: campaign.isSimulated,
  }));
}
