import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z.string().min(12, 'Password must be at least 12 characters').max(128);

export const registerSchema = z
  .object({
    universityIdNumber: z
      .string()
      .trim()
      .min(3)
      .max(32)
      .regex(/^[A-Za-z0-9-]+$/, 'University ID may contain letters, numbers, and hyphens only'),
    email,
    password,
    displayName: z.string().trim().min(2).max(80).optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1).max(128),
  })
  .strict();

export const verifyEmailSchema = z.object({ token: z.string().min(20).max(512) }).strict();
export const resendVerificationSchema = z.object({ email }).strict();
export const forgotPasswordSchema = z.object({ email }).strict();
export const resetPasswordSchema = z
  .object({ token: z.string().min(20).max(512), password })
  .strict();
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(128), newPassword: password })
  .strict();
export const mfaCodeSchema = z.object({ code: z.string().trim().min(6).max(20) }).strict();
export const mfaLoginSchema = z
  .object({ mfaToken: z.string().min(20), code: z.string().trim().min(6).max(20) })
  .strict();
export const disableMfaSchema = z
  .object({ password: z.string().min(1).max(128), code: z.string().trim().min(6).max(20) })
  .strict();
export const sessionIdParamsSchema = z.object({ id: z.string().uuid() }).strict();
