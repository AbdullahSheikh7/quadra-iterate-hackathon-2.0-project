import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { constantTimeEqual, verifyCsrfToken } from '../lib/crypto.js';
import { forbidden } from '../lib/errors.js';
import { csrfCookieName } from './cookies.js';

export function assertTrustedOrigin(req: Request): void {
  const origin = req.get('origin');
  if (!origin) return;
  if (!env.CORS_ORIGINS.includes(origin)) throw forbidden('Untrusted origin');
}

export function assertCsrf(req: Request): void {
  assertTrustedOrigin(req);
  const cookieToken = req.cookies?.[csrfCookieName];
  const headerToken = req.get('x-csrf-token');
  if (
    typeof cookieToken !== 'string' ||
    typeof headerToken !== 'string' ||
    !constantTimeEqual(cookieToken, headerToken) ||
    !verifyCsrfToken(cookieToken)
  ) {
    throw forbidden('Invalid CSRF token');
  }
}

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  try {
    assertCsrf(req);
    next();
  } catch (error) {
    next(error);
  }
}
