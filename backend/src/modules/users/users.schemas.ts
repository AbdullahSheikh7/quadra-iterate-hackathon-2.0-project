import { z } from 'zod';

const optionalUrl = z
  .union([z.string().trim().url().max(500), z.literal(''), z.null()])
  .optional()
  .transform((value) => (value === '' || value === null ? null : value));

export const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(2).max(80).optional(),
    headline: z.string().trim().max(160).optional(),
    bio: z.string().trim().max(2000).optional(),
    avatarUrl: optionalUrl,
    linkedinUrl: optionalUrl,
    githubUrl: optionalUrl,
    instagramUrl: optionalUrl,
    whatsappNumber: z.string().trim().max(30).optional(),
    currentRole: z.string().trim().max(120).optional(),
    company: z.string().trim().max(120).optional(),
    city: z.string().trim().max(80).optional(),
  })
  .strict();

export const updatePrivacySchema = z
  .object({
    profileVisibility: z
      .enum(['PUBLIC', 'UNIVERSITY', 'BATCH', 'DEPARTMENT', 'SECTION', 'PRIVATE'])
      .optional(),
    showEmail: z.boolean().optional(),
    showPhone: z.boolean().optional(),
    showSocialLinks: z.boolean().optional(),
    discoverableInAlumni: z.boolean().optional(),
    allowRecruiterContact: z.boolean().optional(),
    personalizationEnabled: z.boolean().optional(),
    allowDirectMessages: z.boolean().optional(),
  })
  .strict();

export const setInterestsSchema = z
  .object({ interestKeys: z.array(z.string().min(1).max(60)).max(30) })
  .strict();

export const personalEmailSchema = z
  .object({ email: z.string().trim().toLowerCase().email().max(254) })
  .strict();

export const verifyPersonalEmailSchema = z.object({ token: z.string().min(20).max(512) }).strict();

export const userIdParamsSchema = z.object({ id: z.string().uuid() }).strict();
