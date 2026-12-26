import { z } from 'zod';

export const recommendationQuerySchema = z
  .object({
    limit: z.string().optional(),
    cursor: z.string().uuid().optional(),
    kind: z.enum(['POST', 'REEL']).optional(),
    refresh: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
  })
  .strict();

export const trendingQuerySchema = z
  .object({
    limit: z.string().optional(),
    cursor: z.string().uuid().optional(),
    kind: z.enum(['POST', 'REEL']).optional(),
  })
  .strict();

export const feedbackSchema = z
  .object({
    postId: z.string().uuid(),
    action: z.enum(['LIKE', 'SAVE', 'SHARE', 'HIDE', 'NOT_INTERESTED']),
  })
  .strict();

export const preferenceSchema = z
  .object({
    personalizationEnabled: z.boolean().optional(),
    discoveryEnabled: z.boolean().optional(),
    interestWeight: z.number().min(0).max(5).optional(),
    freshnessWeight: z.number().min(0).max(5).optional(),
    popularityWeight: z.number().min(0).max(5).optional(),
  })
  .strict();
