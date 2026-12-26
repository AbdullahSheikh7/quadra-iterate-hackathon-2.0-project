import { z } from 'zod';

export const feedQuerySchema = z
  .object({
    limit: z.string().optional(),
    cursor: z.string().uuid().optional(),
    filter: z
      .enum([
        'all',
        'batch',
        'department',
        'section',
        'alumni',
        'achievements',
        'internships',
        'startups',
        'faculty',
      ])
      .optional(),
    kind: z.enum(['POST', 'REEL', 'ACHIEVEMENT', 'INTERNSHIP', 'STARTUP', 'FACULTY']).optional(),
    q: z.string().trim().max(100).optional(),
    groupId: z.string().uuid().optional(),
  })
  .strict();

export const postIdParamsSchema = z.object({ id: z.string().uuid() }).strict();
export const commentIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const createPostSchema = z
  .object({
    kind: z.enum(['POST', 'REEL', 'ACHIEVEMENT', 'INTERNSHIP', 'STARTUP', 'FACULTY']).optional(),
    title: z.string().trim().max(160).optional(),
    body: z.string().trim().min(1).max(5000),
    visibility: z
      .enum(['PUBLIC', 'UNIVERSITY', 'BATCH', 'DEPARTMENT', 'SECTION', 'GROUP', 'PRIVATE'])
      .optional(),
    groupId: z.string().uuid().optional(),
    societyId: z.string().uuid().optional(),
    media: z
      .array(
        z
          .object({
            url: z.string().url().max(500),
            type: z.enum(['image', 'video']),
            width: z.number().int().positive().optional(),
            height: z.number().int().positive().optional(),
            alt: z.string().trim().max(200).optional(),
          })
          .strict(),
      )
      .max(10)
      .optional(),
  })
  .strict();

export const commentSchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
    parentId: z.string().uuid().optional(),
  })
  .strict();

export const reactionSchema = z
  .object({ type: z.enum(['LIKE', 'LOVE', 'CELEBRATE', 'SUPPORT']) })
  .strict();

export const reelsQuerySchema = z
  .object({ limit: z.string().optional(), cursor: z.string().uuid().optional() })
  .strict();
