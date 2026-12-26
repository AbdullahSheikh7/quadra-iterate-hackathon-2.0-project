import { z } from 'zod';

const pagination = {
  limit: z.string().optional(),
  cursor: z.string().uuid().optional(),
};

export const listingQuerySchema = z
  .object({
    ...pagination,
    category: z.string().trim().max(60).optional(),
    condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).optional(),
    minPriceCents: z.coerce.number().int().min(0).optional(),
    maxPriceCents: z.coerce.number().int().min(0).optional(),
    q: z.string().trim().max(100).optional(),
    sellerId: z.string().uuid().optional(),
    includeSold: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
  })
  .strict();

export const listingIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const createListingSchema = z
  .object({
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().min(10).max(3000),
    priceCents: z.number().int().min(0).max(100000000),
    category: z.string().trim().min(1).max(60),
    condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).optional(),
    currency: z.string().trim().length(3).optional(),
  })
  .strict();

export const updateListingSchema = z
  .object({
    title: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(10).max(3000).optional(),
    priceCents: z.number().int().min(0).max(100000000).optional(),
    category: z.string().trim().min(1).max(60).optional(),
    condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).optional(),
  })
  .strict();

export const startupQuerySchema = z
  .object({
    ...pagination,
    q: z.string().trim().max(100).optional(),
    skill: z.string().trim().max(40).optional(),
    founderId: z.string().uuid().optional(),
  })
  .strict();

export const startupIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const createStartupSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    tagline: z.string().trim().min(5).max(140),
    problem: z.string().trim().min(10).max(2000),
    solution: z.string().trim().min(10).max(2000),
    skillsNeeded: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    supportGoalCents: z.number().int().min(0).max(100000000).optional(),
    demoUrl: z.string().url().max(500).optional(),
  })
  .strict();

export const startupApplicationSchema = z
  .object({
    role: z.string().trim().max(80).optional(),
    message: z.string().trim().max(1000).optional(),
  })
  .strict();
