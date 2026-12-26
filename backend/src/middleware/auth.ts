import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { forbidden, notFound, unauthorized } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/jwt.js';
import { logger } from '../lib/logger.js';
import type { AuthContext } from '../types/auth.js';

interface LoadedAuth {
  auth: AuthContext;
  sessionExpiresAt: Date;
}

export async function loadAuthFromToken(token: string): Promise<LoadedAuth> {
  const claims = await verifyAccessToken(token);
  const session = await prisma.session.findUnique({
    where: { id: claims.sid },
    include: {
      user: {
        include: {
          roles: {
            include: {
              role: {
                include: {
                  permissions: { include: { permission: true } },
                },
              },
            },
          },
          emails: { where: { type: 'UNIVERSITY' }, orderBy: { createdAt: 'asc' }, take: 1 },
        },
      },
    },
  });

  if (!session || session.revokedAt || session.expiresAt <= new Date()) {
    throw unauthorized('Session has expired or been revoked');
  }
  if (session.userId !== claims.sub) throw unauthorized('Invalid session');
  if (session.user.status !== 'ACTIVE' || session.user.deletedAt) {
    throw forbidden('This account is not active');
  }
  if (session.user.tokenVersion !== claims.tokenVersion) {
    throw unauthorized('Session has been invalidated');
  }

  const roles = session.user.roles.map((entry) => entry.role.key);
  const permissions = [
    ...new Set(
      session.user.roles.flatMap((entry) =>
        entry.role.permissions.map((rolePermission) => rolePermission.permission.key),
      ),
    ),
  ];

  const auth: AuthContext = {
    userId: session.user.id,
    sessionId: session.id,
    universityId: session.user.universityId,
    roles,
    permissions,
    tokenVersion: session.user.tokenVersion,
    isPlatformAdmin: session.user.isPlatformAdmin,
    alumniAt: session.user.alumniAt,
    displayName: session.user.emails[0]?.email ?? '',
    universityEmail: session.user.emails[0]?.email ?? '',
  };

  return { auth, sessionExpiresAt: session.expiresAt };
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const header = req.get('authorization');
    if (!header?.startsWith('Bearer ')) throw unauthorized('Authentication required');
    const token = header.slice('Bearer '.length).trim();
    if (!token) throw unauthorized('Authentication required');
    const { auth } = await loadAuthFromToken(token);
    req.auth = auth;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(unauthorized('Authentication required'));
  next();
}

export function requireAnyPermission(...permissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(unauthorized('Authentication required'));
    if (req.auth.isPlatformAdmin) return next();
    if (permissions.some((permission) => req.auth?.permissions.includes(permission))) return next();
    next(forbidden('Missing required permission'));
  };
}

export function requirePermission(...permissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(unauthorized('Authentication required'));
    if (req.auth.isPlatformAdmin) return next();
    if (permissions.every((permission) => req.auth?.permissions.includes(permission)))
      return next();
    next(forbidden('Missing required permission'));
  };
}

export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(unauthorized('Authentication required'));
  if (!req.auth.isPlatformAdmin) return next(forbidden('Platform administrator access required'));
  next();
}

export function assertTenant(req: Request, universityId: string): void {
  if (!req.auth) throw unauthorized('Authentication required');
  if (req.auth.isPlatformAdmin) {
    logger.debug({ actor: req.auth.userId, universityId }, 'platform admin tenant access');
    return;
  }
  if (req.auth.universityId !== universityId) throw notFound('Resource not found');
}

export function assertOwnTenant(req: Request): string {
  if (!req.auth) throw unauthorized('Authentication required');
  return req.auth.universityId;
}
