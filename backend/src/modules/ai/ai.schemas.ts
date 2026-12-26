import { z } from 'zod';

export const careerSchema = z
  .object({
    interests: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
    skills: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
    targetRole: z.string().trim().max(80).optional(),
  })
  .strict();

export const bioSchema = z
  .object({
    role: z.string().trim().max(80).optional(),
    interests: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    tone: z.enum(['professional', 'friendly', 'concise']).optional(),
  })
  .strict();

export const studyPlanSchema = z
  .object({
    subject: z.string().trim().min(2).max(120),
    hoursPerDay: z.number().min(0.5).max(12),
    days: z.number().int().min(1).max(60),
    goals: z.string().trim().max(300).optional(),
  })
  .strict();

export const summarizeSchema = z.object({ text: z.string().trim().min(80).max(12000) }).strict();

export const askSchema = z.object({ question: z.string().trim().min(2).max(500) }).strict();
