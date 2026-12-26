import type { Request, Response } from 'express';
import { refreshTokenTtlDays, env, isProduction } from '../config/env.js';
import { createCsrfToken } from '../lib/crypto.js';

export const refreshCookieName = 'quadra_refresh';
export const csrfCookieName = 'quadra_csrf';

const maxAgeMs = refreshTokenTtlDays * 24 * 60 * 60 * 1000;

export function setRefreshCookie(res: Response, token: string): void {
  res.cookie(refreshCookieName, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/v1/auth',
    maxAge: maxAgeMs,
    domain: env.COOKIE_DOMAIN,
  });
}

export function setCsrfCookie(res: Response): string {
  const token = createCsrfToken();
  res.cookie(csrfCookieName, token, {
    httpOnly: false,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/',
    maxAge: maxAgeMs,
    domain: env.COOKIE_DOMAIN,
  });
  return token;
}

export function setAuthCookies(res: Response, refreshToken: string): string {
  setRefreshCookie(res, refreshToken);
  return setCsrfCookie(res);
}

export function clearAuthCookies(res: Response): void {
  const options = {
    secure: env.COOKIE_SECURE,
    sameSite: 'lax' as const,
    domain: env.COOKIE_DOMAIN,
  };
  res.clearCookie(refreshCookieName, { ...options, path: '/api/v1/auth', httpOnly: true });
  res.clearCookie(csrfCookieName, { ...options, path: '/', httpOnly: false });
}

export function getRefreshToken(req: Request): string | undefined {
  const value = req.cookies?.[refreshCookieName];
  return typeof value === 'string' ? value : undefined;
}

export function cookieDiagnostics() {
  return { secure: env.COOKIE_SECURE, domain: env.COOKIE_DOMAIN ?? null, isProduction };
}
