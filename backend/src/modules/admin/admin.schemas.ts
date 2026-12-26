import { z } from 'zod';

const pagination = {
  limit: z.string().optional(),
  cursor: z.string().uuid().optional(),
};

export const reportSchema = z
  .object({
    contentType: z.enum(['POST', 'COMMENT', 'CHAT_MESSAGE', 'LISTING', 'STARTUP', 'PROFILE']),
    contentId: z.string().uuid(),
    reason: z.string().trim().min(5).max(1000),
  })
  .strict();

export const flagQuerySchema = z
  .object({
    ...pagination,
    status: z.enum(['OPEN', 'REVIEWING', 'RESOLVED', 'DISMISSED']).optional(),
    contentType: z.string().trim().max(40).optional(),
  })
  .strict();

export const resolveFlagSchema = z
  .object({
    status: z.enum(['REVIEWING', 'RESOLVED', 'DISMISSED']),
    note: z.string().trim().max(2000).optional(),
    removeContent: z.boolean().optional(),
  })
  .strict();

export const flagIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const auditQuerySchema = z
  .object({ ...pagination, action: z.string().trim().max(80).optional() })
  .strict();

export const userQuerySchema = z
  .object({
    ...pagination,
    status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED']).optional(),
    q: z.string().trim().max(120).optional(),
    role: z.string().trim().max(40).optional(),
  })
  .strict();

export const userIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const userStatusSchema = z
  .object({
    status: z.enum(['ACTIVE', 'SUSPENDED', 'DEACTIVATED']),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export const roleSchema = z
  .object({ roleKey: z.string().trim().min(2).max(40), action: z.enum(['add', 'remove']) })
  .strict();

export const domainSchema = z
  .object({
    universityId: z.string().uuid().optional(),
    domain: z.string().trim().min(4).max(253),
    allowSubdomains: z.boolean().optional(),
    verify: z.boolean().optional(),
  })
  .strict();

export const domainIdParamsSchema = z.object({ id: z.string().uuid() }).strict();
