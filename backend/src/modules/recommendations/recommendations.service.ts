import { LRUCache } from 'lru-cache';
import { prisma } from '../../db/prisma.js';
import { resolveCohort } from '../../lib/cohort.js';
import { badRequest, notFound } from '../../lib/errors.js';
import { pageQuery, type PageQuery } from '../../lib/pagination.js';
import type { AuthContext } from '../../types/auth.js';
import { getFeed } from '../feed/feed.service.js';

type FeedItem = Awaited<ReturnType<typeof getFeed>>['items'][number];

type RecommendationSource = 'RECENT' | 'RECOMMENDED' | 'TRENDING';

export type RecommendedItem = Omit<FeedItem, 'source'> & {
  isRecommended: boolean;
  source: RecommendationSource;
  reason: string;
};

const cache = new LRUCache<string, RecommendedItem[]>({ max: 500, ttl: 60_000 });

function invalidateRecommendationCache() {
  cache.clear();
}

function interestScore(item: FeedItem, interests: string[]) {
  if (interests.length === 0) return 0;
  const text = `${item.title ?? ''} ${item.body}`.toLowerCase();
  const matches = interests.filter((interest) => text.includes(interest.toLowerCase())).length;
  return Math.min(matches / interests.length, 1);
}

function cohortScore(item: FeedItem, cohort: Awaited<ReturnType<typeof resolveCohort>>) {
  if (item.sectionId && item.sectionId === cohort.sectionId) return 1;
  if (item.departmentId && item.departmentId === cohort.departmentId) return 0.75;
  if (item.batchId && item.batchId === cohort.batchId) return 0.6;
  return 0.25;
}

function freshnessScore(createdAt: Date) {
  const ageHours = Math.max(0, (Date.now() - createdAt.getTime()) / 3_600_000);
  return Math.exp(-ageHours / 72);
}

function popularityScore(item: FeedItem) {
  return Math.log1p(
    item.counts.likes +
      item.counts.comments * 2 +
      item.counts.bookmarks * 3 +
      item.counts.shares * 4,
  );
}

function explain(item: FeedItem, matchedInterests: string[], cohortMatched: boolean) {
  if (matchedInterests.length > 0) return `Because you are interested in ${matchedInterests[0]}`;
  if (cohortMatched) return 'From your batch, department, or section';
  return 'Popular with your campus community';
}

async function preferencesFor(auth: AuthContext) {
  const [preference, privacy] = await Promise.all([
    prisma.recommendationPreference.findUnique({ where: { userId: auth.userId } }),
    prisma.userPrivacySettings.findUnique({ where: { userId: auth.userId } }),
  ]);
  return {
    personalizationEnabled:
      preference?.personalizationEnabled ?? privacy?.personalizationEnabled ?? true,
    discoveryEnabled: preference?.discoveryEnabled ?? true,
    interestWeight: preference?.interestWeight ?? 1,
    freshnessWeight: preference?.freshnessWeight ?? 1,
    popularityWeight: preference?.popularityWeight ?? 1,
  };
}

export async function getRecommendations(
  auth: AuthContext,
  options: PageQuery & { kind?: 'POST' | 'REEL'; refresh?: boolean },
) {
  const key = `rec:${auth.userId}:${options.kind ?? 'ALL'}:${options.cursor ?? 'first'}`;
  if (!options.refresh) {
    const cached = cache.get(key);
    if (cached) return { items: cached, nextCursor: undefined, hasMore: false, cached: true };
  }

  const preference = await preferencesFor(auth);
  const candidateLimit = Math.min(Math.max(options.limit * 4, 40), 100);
  const feed = await getFeed(auth, {
    limit: candidateLimit,
    cursor: options.cursor,
    kind: options.kind,
  });

  if (!preference.personalizationEnabled) {
    const items = feed.items.slice(0, options.limit).map((item) => ({
      ...item,
      isRecommended: false,
      source: 'RECENT' as const,
      reason: 'Recent campus content',
    }));
    cache.set(key, items);
    return { items, nextCursor: feed.nextCursor, hasMore: feed.hasMore, cached: false };
  }

  const [interests, feedback, cohort] = await Promise.all([
    prisma.userInterest.findMany({ where: { userId: auth.userId }, include: { interest: true } }),
    prisma.recommendationFeedback.findMany({
      where: { userId: auth.userId, action: { in: ['HIDE', 'NOT_INTERESTED'] } },
      select: { postId: true },
    }),
    resolveCohort(auth),
  ]);
  const interestKeys = interests.flatMap((entry) => [entry.interest.key, entry.interest.label]);
  const hidden = new Set(feedback.map((entry) => entry.postId));

  const scored = feed.items
    .filter((item) => item.author.id !== auth.userId && !hidden.has(item.id))
    .map((item) => {
      const text = `${item.title ?? ''} ${item.body}`.toLowerCase();
      const matchedInterests = interestKeys.filter((interest) =>
        text.includes(interest.toLowerCase()),
      );
      const interest = interestScore(item, interestKeys);
      const cohortMatch = cohortScore(item, cohort);
      const freshness = freshnessScore(item.createdAt);
      const popularity = popularityScore(item);
      const score =
        interest * 4 * preference.interestWeight +
        cohortMatch * 2 +
        freshness * 1.5 * preference.freshnessWeight +
        popularity * 0.6 * preference.popularityWeight;
      return {
        item,
        score,
        matchedInterests,
        cohortMatched: cohortMatch >= 0.6,
      };
    })
    .sort((left, right) => right.score - left.score);

  const selected: RecommendedItem[] = [];
  const authorCounts = new Map<string, number>();
  const sectionCounts = new Map<string, number>();
  for (const candidate of scored) {
    if (selected.length >= options.limit) break;
    const authorCount = authorCounts.get(candidate.item.author.id) ?? 0;
    if (authorCount >= 2) continue;
    const sectionKey =
      candidate.item.sectionId ?? candidate.item.departmentId ?? candidate.item.batchId ?? 'none';
    const sectionCount = sectionCounts.get(sectionKey) ?? 0;
    if (sectionCount >= 4) continue;
    authorCounts.set(candidate.item.author.id, authorCount + 1);
    sectionCounts.set(sectionKey, sectionCount + 1);
    selected.push({
      ...candidate.item,
      isRecommended: true,
      source: preference.discoveryEnabled ? 'RECOMMENDED' : 'TRENDING',
      reason: explain(candidate.item, candidate.matchedInterests, candidate.cohortMatched),
    });
  }

  cache.set(key, selected);
  return {
    items: selected,
    nextCursor: feed.nextCursor,
    hasMore: feed.hasMore && selected.length >= options.limit,
    cached: false,
  };
}

export async function getTrending(
  auth: AuthContext,
  options: PageQuery & { kind?: 'POST' | 'REEL' },
) {
  const feed = await getFeed(auth, {
    limit: Math.min(options.limit * 3, 80),
    cursor: options.cursor,
    kind: options.kind,
  });
  const items = feed.items
    .filter((item) => item.author.id !== auth.userId)
    .map((item) => ({
      item,
      score: popularityScore(item) * 1.2 + freshnessScore(item.createdAt),
    }))
    .sort((left, right) => right.score - left.score)
    .slice(0, options.limit)
    .map(({ item }) => ({
      ...item,
      isRecommended: true,
      source: 'TRENDING' as const,
      reason: 'Trending on your campus',
    }));
  return { items, nextCursor: feed.nextCursor, hasMore: feed.hasMore, cached: false };
}

export async function submitFeedback(
  auth: AuthContext,
  postId: string,
  action: 'LIKE' | 'SAVE' | 'SHARE' | 'HIDE' | 'NOT_INTERESTED',
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
    select: { id: true },
  });
  if (!post) throw notFound('Post not found');
  if (action === 'SHARE') {
    await prisma.post.update({ where: { id: postId }, data: { shareCount: { increment: 1 } } });
  }
  if (action === 'SAVE') {
    await prisma.bookmark.upsert({
      where: { postId_userId: { postId, userId: auth.userId } },
      create: { postId, userId: auth.userId },
      update: {},
    });
  }
  const feedback = await prisma.recommendationFeedback.upsert({
    where: {
      userId_postId_action: { userId: auth.userId, postId, action },
    },
    create: { userId: auth.userId, postId, action },
    update: { createdAt: new Date() },
  });
  invalidateRecommendationCache();
  return { feedbackId: feedback.id, action, postId };
}

export async function getPreferences(auth: AuthContext) {
  const preference = await preferencesFor(auth);
  return preference;
}

export async function updatePreferences(
  auth: AuthContext,
  input: {
    personalizationEnabled?: boolean;
    discoveryEnabled?: boolean;
    interestWeight?: number;
    freshnessWeight?: number;
    popularityWeight?: number;
  },
) {
  const preference = await prisma.recommendationPreference.upsert({
    where: { userId: auth.userId },
    create: { userId: auth.userId, ...input },
    update: input,
  });
  if (input.personalizationEnabled !== undefined) {
    await prisma.userPrivacySettings.updateMany({
      where: { userId: auth.userId },
      data: { personalizationEnabled: input.personalizationEnabled },
    });
  }
  invalidateRecommendationCache();
  return preference;
}

export function parseRecommendationPage(req: Parameters<typeof pageQuery>[0]) {
  return pageQuery(req, 12, 40);
}

export function assertRecommendationKind(kind: string | undefined): 'POST' | 'REEL' | undefined {
  if (!kind) return undefined;
  if (kind !== 'POST' && kind !== 'REEL') throw badRequest('kind must be POST or REEL');
  return kind;
}
