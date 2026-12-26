import { z } from 'zod';

const pagination = {
  limit: z.string().optional(),
  cursor: z.string().uuid().optional(),
};

export const societyIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const societyQuerySchema = z
  .object({ ...pagination, q: z.string().trim().max(100).optional() })
  .strict();

export const createSocietySchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(60)
      .regex(/^[a-z0-9-]+$/)
      .optional(),
    description: z.string().trim().max(2000).optional(),
    departmentId: z.string().uuid().optional(),
    adminUserId: z.string().uuid().optional(),
  })
  .strict();

export const announcementSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(3).max(4000),
    isOfficial: z.boolean().optional(),
  })
  .strict();

export const eventSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(2000).optional(),
    startsAt: z.string().datetime(),
    location: z.string().trim().max(160).optional(),
  })
  .strict();

export const eventIdParamsSchema = z
  .object({ id: z.string().uuid(), eventId: z.string().uuid() })
  .strict();

export const rsvpSchema = z
  .object({ status: z.enum(['GOING', 'INTERESTED', 'NOT_GOING']).default('GOING') })
  .strict();

export const electionQuerySchema = z
  .object({
    ...pagination,
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'PUBLISHED']).optional(),
    societyId: z.string().uuid().optional(),
  })
  .strict();

export const electionIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

const eligibilitySchema = z
  .object({
    batchId: z.string().uuid().optional(),
    departmentId: z.string().uuid().optional(),
    sectionId: z.string().uuid().optional(),
  })
  .strict();

export const createElectionSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(3000).optional(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    societyId: z.string().uuid().optional(),
    eligibility: z.array(eligibilitySchema).max(20).optional(),
  })
  .strict();

export const candidateSchema = z
  .object({
    userId: z.string().uuid(),
    manifesto: z.string().trim().max(3000).optional(),
  })
  .strict();

export const electionStatusSchema = z
  .object({ status: z.enum(['DRAFT', 'OPEN', 'CLOSED', 'PUBLISHED']) })
  .strict();

export const voteSchema = z.object({ candidateId: z.string().uuid() }).strict();
