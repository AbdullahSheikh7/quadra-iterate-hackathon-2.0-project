import { z } from 'zod';

const pagination = {
  limit: z.string().optional(),
  cursor: z.string().uuid().optional(),
};

export const noticeQuerySchema = z
  .object({
    ...pagination,
    category: z.enum(['EXAM', 'SCHOLARSHIP', 'HACKATHON', 'GENERAL']).optional(),
    q: z.string().trim().max(120).optional(),
  })
  .strict();

export const createNoticeSchema = z
  .object({
    title: z.string().trim().min(3).max(180),
    body: z.string().trim().min(3).max(6000),
    category: z.enum(['EXAM', 'SCHOLARSHIP', 'HACKATHON', 'GENERAL']).optional(),
    pinned: z.boolean().optional(),
  })
  .strict();

export const noticeIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const labQuerySchema = z
  .object({
    ...pagination,
    departmentId: z.string().uuid().optional(),
    status: z.enum(['OPEN', 'CLOSED']).optional(),
    q: z.string().trim().max(120).optional(),
  })
  .strict();

export const createLabSchema = z
  .object({
    title: z.string().trim().min(3).max(180),
    description: z.string().trim().min(10).max(4000),
    positions: z.number().int().min(1).max(50).optional(),
    departmentId: z.string().uuid().optional(),
  })
  .strict();

export const labIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const labApplicationSchema = z
  .object({ message: z.string().trim().max(1000).optional() })
  .strict();
