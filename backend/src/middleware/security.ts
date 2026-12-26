import cors from 'cors';
import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from '../config/env.js';
import { tooManyRequests } from '../lib/errors.js';

export const corsMiddleware = cors({
  origin(origin, callback) {
    if (!origin || env.CORS_ORIGINS.includes(origin)) return callback(null, true);
    callback(new Error('Origin not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
  exposedHeaders: ['X-Request-Id', 'RateLimit', 'RateLimit-Policy', 'Retry-After'],
  maxAge: 600,
});

export const helmetMiddleware = helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'no-referrer' },
  frameguard: { action: 'deny' },
  hsts: env.NODE_ENV === 'production' ? { maxAge: 31_536_000, includeSubDomains: true } : false,
});

function limiter(options: {
  windowMs: number;
  limit: number;
  message: string;
  skipSuccessfulRequests?: boolean;
}) {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.RATE_LIMIT_DISABLED,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    handler: (_req: Request, _res: Response, next: NextFunction) => {
      next(tooManyRequests(options.message));
    },
  });
}

export const globalLimiter = limiter({
  windowMs: 60_000,
  limit: 300,
  message: 'Too many requests. Please slow down.',
});

export const authLimiter = limiter({
  windowMs: 15 * 60_000,
  limit: 30,
  message: 'Too many authentication attempts. Try again later.',
  skipSuccessfulRequests: true,
});

export const writeLimiter = limiter({
  windowMs: 60_000,
  limit: 120,
  message: 'Too many write requests. Please slow down.',
});

export const aiLimiter = limiter({
  windowMs: 60 * 60_000,
  limit: 40,
  message: 'AI request limit reached. Try again later.',
});

export const uploadLimiter = limiter({
  windowMs: 60 * 60_000,
  limit: 30,
  message: 'Upload limit reached. Try again later.',
});
