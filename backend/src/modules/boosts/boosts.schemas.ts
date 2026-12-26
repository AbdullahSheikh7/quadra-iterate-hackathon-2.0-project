import { z } from 'zod';

export const createBoostSchema = z
  .object({
    targetType: z.enum(['LISTING', 'STARTUP', 'PROFILE']),
    targetId: z.string().uuid(),
    plan: z.enum(['SPARK', 'SPOTLIGHT', 'LAUNCHPAD']),
    audience: z.string().trim().max(200).optional(),
  })
  .strict();

export const boostIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const boostEventSchema = z.object({ event: z.enum(['impression', 'click']) }).strict();
