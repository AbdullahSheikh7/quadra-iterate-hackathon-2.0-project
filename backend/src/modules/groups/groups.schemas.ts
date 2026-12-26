import { z } from 'zod';

export const groupIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const sendMessageSchema = z
  .object({
    body: z.string().trim().min(1).max(2000),
    attachmentUrl: z.string().url().max(500).optional(),
    replyToId: z.string().uuid().optional(),
  })
  .strict();

export const markReadSchema = z.object({ messageId: z.string().uuid() }).strict();
