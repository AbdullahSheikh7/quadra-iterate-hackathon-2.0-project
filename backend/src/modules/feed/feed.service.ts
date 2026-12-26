import type { Prisma } from '@prisma/client';
import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { resolveCohort } from '../../lib/cohort.js';
import { badRequest, forbidden, notFound, unprocessable } from '../../lib/errors.js';
import { moderateText } from '../../lib/moderation.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { sanitizeSingleLine, sanitizeText } from '../../lib/sanitize.js';
import { createNotification } from '../notifications/notifications.service.js';
import type { AuthContext } from '../../types/auth.js';

const authorInclude = {
  include: {
    profile: true,
    emails: {
      where: { type: 'UNIVERSITY' as const, verifiedAt: { not: null }, retiredAt: null },
      take: 1,
    },
  },
} satisfies Prisma.UserDefaultArgs;

function postInclude(viewerId: string) {
  return {
    author: authorInclude,
    media: true,
    reactions: { where: { userId: viewerId }, take: 1 },
    bookmarks: { where: { userId: viewerId }, take: 1 },
    _count: { select: { comments: true, reactions: true, bookmarks: true } },
  } satisfies Prisma.PostInclude;
}

type PostWithViewer = Prisma.PostGetPayload<{ include: ReturnType<typeof postInclude> }>;

function mapPost(post: PostWithViewer) {
  return {
    id: post.id,
    kind: post.kind,
    visibility: post.visibility,
    title: post.title,
    body: post.body,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
    batchId: post.batchId,
    departmentId: post.departmentId,
    sectionId: post.sectionId,
    groupId: post.groupId,
    societyId: post.societyId,
    author: {
      id: post.author.id,
      displayName: post.author.profile?.displayName ?? 'QUADRA member',
      headline: post.author.profile?.headline ?? null,
      avatarUrl: post.author.profile?.avatarUrl ?? null,
      universityIdNumber: post.author.universityIdNumber,
      alumni: Boolean(post.author.alumniAt),
    },
    media: post.media,
    counts: {
      likes: post.likeCount,
      comments: post.commentCount,
      shares: post.shareCount,
      bookmarks: post.bookmarkCount,
      reactions: post._count.reactions,
    },
    viewerReaction: post.reactions[0]?.type ?? null,
    viewerBookmarked: post.bookmarks.length > 0,
    isRecommended: false,
    source: 'CONNECTION' as const,
  };
}

export interface FeedQuery extends PageQuery {
  filter?: string;
  kind?: string;
  q?: string;
  groupId?: string;
}

function isModerator(auth: AuthContext) {
  return auth.isPlatformAdmin || auth.permissions.includes('post:moderate');
}

async function canViewPost(
  auth: AuthContext,
  post: {
    visibility: string;
    authorId: string;
    batchId: string | null;
    departmentId: string | null;
    sectionId: string | null;
    groupId: string | null;
  },
) {
  if (auth.isPlatformAdmin || post.authorId === auth.userId) return true;
  const cohort = await resolveCohort(auth);
  switch (post.visibility) {
    case 'PUBLIC':
    case 'UNIVERSITY':
      return true;
    case 'BATCH':
      return Boolean(post.batchId && post.batchId === cohort.batchId);
    case 'DEPARTMENT':
      return Boolean(post.departmentId && post.departmentId === cohort.departmentId);
    case 'SECTION':
      return Boolean(post.sectionId && post.sectionId === cohort.sectionId);
    case 'GROUP': {
      if (!post.groupId) return false;
      const membership = await prisma.groupMembership.findUnique({
        where: { groupId_userId: { groupId: post.groupId, userId: auth.userId } },
      });
      return Boolean(membership);
    }
    case 'PRIVATE':
      return false;
    default:
      return false;
  }
}

export async function getFeed(auth: AuthContext, query: FeedQuery) {
  const cohort = await resolveCohort(auth);
  const where: Prisma.PostWhereInput = {
    universityId: auth.universityId,
    deletedAt: null,
    moderationStatus: 'APPROVED',
  };

  if (query.groupId) {
    const group = await prisma.group.findUnique({ where: { id: query.groupId } });
    if (!group || group.universityId !== auth.universityId) throw notFound('Group not found');
    const membership = await prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId: query.groupId, userId: auth.userId } },
    });
    if (!membership && !auth.isPlatformAdmin) throw forbidden('You are not a member of this group');
    where.groupId = query.groupId;
  } else {
    const visibilityOr: Prisma.PostWhereInput[] = [
      { visibility: 'PUBLIC' },
      { visibility: 'UNIVERSITY' },
    ];
    if (cohort.batchId) visibilityOr.push({ visibility: 'BATCH', batchId: cohort.batchId });
    if (cohort.departmentId) {
      visibilityOr.push({ visibility: 'DEPARTMENT', departmentId: cohort.departmentId });
    }
    if (cohort.sectionId) visibilityOr.push({ visibility: 'SECTION', sectionId: cohort.sectionId });
    where.OR = visibilityOr;
  }

  if (query.kind) where.kind = query.kind as Prisma.EnumPostKindFilter;
  if (query.q) {
    where.AND = [
      {
        OR: [
          { body: { contains: query.q, mode: 'insensitive' } },
          { title: { contains: query.q, mode: 'insensitive' } },
        ],
      },
    ];
  }
  switch (query.filter) {
    case 'batch':
      if (!cohort.batchId) throw badRequest('Your batch is not set');
      where.batchId = cohort.batchId;
      break;
    case 'department':
      if (!cohort.departmentId) throw badRequest('Your department is not set');
      where.departmentId = cohort.departmentId;
      break;
    case 'section':
      if (!cohort.sectionId) throw badRequest('Your section is not set');
      where.sectionId = cohort.sectionId;
      break;
    case 'alumni':
      where.author = { alumniAt: { not: null } };
      break;
    case 'achievements':
      where.kind = 'ACHIEVEMENT';
      break;
    case 'internships':
      where.kind = 'INTERNSHIP';
      break;
    case 'startups':
      where.kind = 'STARTUP';
      break;
    case 'faculty':
      where.kind = 'FACULTY';
      break;
    default:
      break;
  }

  const posts = await prisma.post.findMany({
    where,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: query.limit,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    include: postInclude(auth.userId),
  });
  return { ...pageResult(posts, query.limit), items: posts.map(mapPost) };
}

export async function getPost(auth: AuthContext, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
    include: postInclude(auth.userId),
  });
  if (!post || !(await canViewPost(auth, post))) throw notFound('Post not found');
  return mapPost(post);
}

export async function createPost(
  auth: AuthContext,
  input: {
    kind?: string;
    title?: string;
    body: string;
    visibility?: string;
    groupId?: string;
    societyId?: string;
    media?: Array<{ url: string; type: string; width?: number; height?: number; alt?: string }>;
  },
) {
  const cohort = await resolveCohort(auth);
  const kind = (input.kind ?? 'POST') as
    'POST' | 'REEL' | 'ACHIEVEMENT' | 'INTERNSHIP' | 'STARTUP' | 'FACULTY';
  let visibility = (input.visibility ?? 'UNIVERSITY') as
    'PUBLIC' | 'UNIVERSITY' | 'BATCH' | 'DEPARTMENT' | 'SECTION' | 'GROUP' | 'PRIVATE';
  const body = sanitizeText(input.body, 5000);
  const title = input.title ? sanitizeSingleLine(input.title, 160) : undefined;
  if (!body) throw badRequest('Post body cannot be empty');
  const moderation = moderateText(`${title ?? ''}\n${body}`);
  if (!moderation.allowed) {
    throw unprocessable(moderation.reason ?? 'Post blocked by moderation', [
      { path: 'body', message: moderation.reason ?? 'Post blocked' },
    ]);
  }
  if (kind === 'REEL' && (!input.media || input.media.length === 0)) {
    throw badRequest('Reels require at least one media item');
  }

  const groupId = input.groupId;
  let societyId = input.societyId;
  if (groupId) {
    const group = await prisma.group.findUnique({ where: { id: groupId } });
    if (!group || group.universityId !== auth.universityId) throw notFound('Group not found');
    const membership = await prisma.groupMembership.findUnique({
      where: { groupId_userId: { groupId, userId: auth.userId } },
    });
    if (!membership && !auth.isPlatformAdmin) throw forbidden('You are not a member of this group');
    visibility = 'GROUP';
    societyId = group.societyId ?? societyId;
  }
  if (societyId) {
    const membership = await prisma.societyMembership.findUnique({
      where: { societyId_userId: { societyId, userId: auth.userId } },
    });
    if (!membership && !auth.isPlatformAdmin)
      throw forbidden('You are not a member of this society');
  }

  let batchId: string | null = null;
  let departmentId: string | null = null;
  let sectionId: string | null = null;
  if (visibility === 'BATCH' || visibility === 'DEPARTMENT' || visibility === 'SECTION') {
    batchId = cohort.batchId;
    departmentId = cohort.departmentId;
    sectionId = cohort.sectionId;
    if (visibility === 'BATCH' && !batchId) throw badRequest('Your batch is not set');
    if (visibility === 'DEPARTMENT' && !departmentId)
      throw badRequest('Your department is not set');
    if (visibility === 'SECTION' && !sectionId) throw badRequest('Your section is not set');
  }

  const post = await prisma.post.create({
    data: {
      universityId: auth.universityId,
      authorId: auth.userId,
      kind,
      visibility,
      title,
      body,
      batchId,
      departmentId,
      sectionId,
      groupId,
      societyId,
      moderationStatus: moderation.status === 'APPROVED' ? 'APPROVED' : 'FLAGGED',
      moderationReason: moderation.reason,
      media: input.media?.length
        ? {
            create: input.media.slice(0, 10).map((media) => ({
              url: media.url,
              type: media.type,
              width: media.width,
              height: media.height,
              alt: media.alt ? sanitizeSingleLine(media.alt, 200) : undefined,
            })),
          }
        : undefined,
    },
    include: postInclude(auth.userId),
  });
  writeAudit({
    actorId: auth.userId,
    action: 'POST_CREATED',
    entityType: 'Post',
    entityId: post.id,
    metadata: { kind },
  });
  return mapPost(post);
}

export async function deletePost(auth: AuthContext, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
  });
  if (!post) throw notFound('Post not found');
  if (post.authorId !== auth.userId && !isModerator(auth))
    throw forbidden('You cannot delete this post');
  await prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  writeAudit({
    actorId: auth.userId,
    action: 'POST_DELETED',
    entityType: 'Post',
    entityId: postId,
  });
}

export async function getComments(auth: AuthContext, postId: string, page: PageQuery) {
  await getPost(auth, postId);
  const comments = await prisma.comment.findMany({
    where: { postId, deletedAt: null },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: page.limit,
    ...(page.cursor ? { cursor: { id: page.cursor }, skip: 1 } : {}),
    include: { author: { include: { profile: true } } },
  });
  return {
    ...pageResult(comments, page.limit),
    items: comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt,
      parentId: comment.parentId,
      author: {
        id: comment.author.id,
        displayName: comment.author.profile?.displayName ?? 'QUADRA member',
        avatarUrl: comment.author.profile?.avatarUrl ?? null,
        universityIdNumber: comment.author.universityIdNumber,
      },
    })),
  };
}

export async function addComment(
  auth: AuthContext,
  postId: string,
  bodyInput: string,
  parentId?: string,
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
  });
  if (!post || !(await canViewPost(auth, post))) throw notFound('Post not found');
  const body = sanitizeText(bodyInput, 2000);
  if (!body) throw badRequest('Comment cannot be empty');
  const moderation = moderateText(body);
  if (!moderation.allowed) throw unprocessable(moderation.reason ?? 'Comment blocked');
  if (parentId) {
    const parent = await prisma.comment.findFirst({
      where: { id: parentId, postId },
      select: { id: true },
    });
    if (!parent) throw badRequest('Reply target was not found');
  }
  const comment = await prisma.$transaction(async (tx) => {
    const created = await tx.comment.create({
      data: { postId, authorId: auth.userId, body, parentId },
      include: { author: { include: { profile: true } } },
    });
    await tx.post.update({ where: { id: postId }, data: { commentCount: { increment: 1 } } });
    return created;
  });
  if (post.authorId !== auth.userId) {
    await createNotification({
      universityId: auth.universityId,
      userId: post.authorId,
      type: 'COMMENT',
      title: 'New comment on your post',
      body: body.slice(0, 120),
      data: { postId, commentId: comment.id },
    });
  }
  return {
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt,
    parentId: comment.parentId,
    author: {
      id: comment.author.id,
      displayName: comment.author.profile?.displayName ?? 'QUADRA member',
      avatarUrl: comment.author.profile?.avatarUrl ?? null,
      universityIdNumber: comment.author.universityIdNumber,
    },
  };
}

export async function deleteComment(auth: AuthContext, commentId: string) {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null, post: { universityId: auth.universityId } },
  });
  if (!comment) throw notFound('Comment not found');
  if (comment.authorId !== auth.userId && !isModerator(auth))
    throw forbidden('You cannot delete this comment');
  await prisma.$transaction(async (tx) => {
    await tx.comment.update({ where: { id: commentId }, data: { deletedAt: new Date() } });
    await tx.post.update({
      where: { id: comment.postId },
      data: { commentCount: { decrement: 1 } },
    });
  });
  writeAudit({
    actorId: auth.userId,
    action: 'COMMENT_DELETED',
    entityType: 'Comment',
    entityId: commentId,
  });
}

export async function reactToPost(
  auth: AuthContext,
  postId: string,
  type: 'LIKE' | 'LOVE' | 'CELEBRATE' | 'SUPPORT',
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
  });
  if (!post || !(await canViewPost(auth, post))) throw notFound('Post not found');
  const existing = await prisma.reaction.findUnique({
    where: { postId_userId: { postId, userId: auth.userId } },
  });
  const result = await prisma.$transaction(async (tx) => {
    if (existing?.type === type) {
      await tx.reaction.delete({ where: { id: existing.id } });
      const updated = await tx.post.update({
        where: { id: postId },
        data: { likeCount: { decrement: 1 } },
        select: { likeCount: true },
      });
      return { viewerReaction: null, likes: updated.likeCount };
    }
    if (existing) {
      await tx.reaction.update({ where: { id: existing.id }, data: { type } });
      const current = await tx.post.findUniqueOrThrow({
        where: { id: postId },
        select: { likeCount: true },
      });
      return { viewerReaction: type, likes: current.likeCount };
    }
    await tx.reaction.create({ data: { postId, userId: auth.userId, type } });
    const updated = await tx.post.update({
      where: { id: postId },
      data: { likeCount: { increment: 1 } },
      select: { likeCount: true },
    });
    return { viewerReaction: type, likes: updated.likeCount };
  });
  if (post.authorId !== auth.userId && !existing) {
    await createNotification({
      universityId: auth.universityId,
      userId: post.authorId,
      type: 'REACTION',
      title: 'New reaction on your post',
      body: type.toLowerCase(),
      data: { postId },
    });
  }
  return result;
}

export async function toggleBookmark(auth: AuthContext, postId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, universityId: auth.universityId, deletedAt: null },
  });
  if (!post || !(await canViewPost(auth, post))) throw notFound('Post not found');
  const existing = await prisma.bookmark.findUnique({
    where: { postId_userId: { postId, userId: auth.userId } },
  });
  return prisma.$transaction(async (tx) => {
    if (existing) {
      await tx.bookmark.delete({ where: { postId_userId: { postId, userId: auth.userId } } });
      const updated = await tx.post.update({
        where: { id: postId },
        data: { bookmarkCount: { decrement: 1 } },
        select: { bookmarkCount: true },
      });
      return { bookmarked: false, bookmarks: updated.bookmarkCount };
    }
    await tx.bookmark.create({ data: { postId, userId: auth.userId } });
    const updated = await tx.post.update({
      where: { id: postId },
      data: { bookmarkCount: { increment: 1 } },
      select: { bookmarkCount: true },
    });
    return { bookmarked: true, bookmarks: updated.bookmarkCount };
  });
}
