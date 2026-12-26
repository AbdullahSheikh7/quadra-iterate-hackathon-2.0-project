import 'dotenv/config';
import { z } from 'zod';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const productionMode = nodeEnv === 'production';
const testMode = nodeEnv === 'test';

const secret = (developmentDefault: string) =>
  productionMode
    ? z.string().min(32, 'Secret must be at least 32 characters')
    : z.string().min(32).default(developmentDefault);

const booleanFromEnv = (defaultValue: boolean) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value === undefined || value === '') return defaultValue;
      return value === 'true' || value === '1';
    });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.string().url().default('http://localhost:3000'),
  LOG_LEVEL: z.string().default('info'),
  DOCS_ENABLED: booleanFromEnv(!productionMode),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://quadra:quadra@localhost:5432/quadra?schema=public'),
  TEST_DATABASE_URL: z.string().optional(),
  POSTGRES_ADMIN_URL: z.string().optional(),

  JWT_ACCESS_SECRET: secret('dev-access-secret-change-me-0123456789abcdef'),
  JWT_REFRESH_SECRET: secret('dev-refresh-secret-change-me-0123456789abcdef'),
  CSRF_SECRET: secret('dev-csrf-secret-change-me-0123456789abcdef'),
  MFA_ENCRYPTION_KEY: secret('dev-mfa-key-change-me-0123456789abcdef'),
  VOTE_RECEIPT_SECRET: secret('dev-vote-secret-change-me-0123456789abcdef'),

  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3000,http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: booleanFromEnv(productionMode),
  TRUST_PROXY: booleanFromEnv(false),

  MAIL_TRANSPORT: z.enum(['stream', 'smtp']).default('stream'),
  MAIL_FROM: z.string().default('QUADRA <no-reply@quadra.edu.pk>'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),

  UNIVERSITY_EMAIL_SUFFIX: z
    .string()
    .default('.edu.pk')
    .transform((value) =>
      value.startsWith('.') ? value.toLowerCase() : `.${value.toLowerCase()}`,
    ),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  SEED_PASSWORD: z.string().default('QuadraDev!2026'),
  ALLOW_PROD_SEED: booleanFromEnv(false),
  RATE_LIMIT_DISABLED: booleanFromEnv(testMode),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  console.error(`Invalid environment configuration:\n${details}`);
  process.exit(1);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
export const accessTokenTtlSeconds = 15 * 60;
export const refreshTokenTtlDays = 30;
export const mfaTokenTtlSeconds = 5 * 60;
