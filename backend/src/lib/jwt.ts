import { SignJWT, jwtVerify, type JWTPayload } from 'jose';
import { accessTokenTtlSeconds, env, mfaTokenTtlSeconds } from '../config/env.js';
import { unauthorized } from './errors.js';

const issuer = 'quadra-api';
const audience = 'quadra-client';
const accessSecret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  universityId: string;
  roles: string[];
  permissions: string[];
  tokenVersion: number;
  isPlatformAdmin: boolean;
  type: 'access';
}

export interface MfaTokenClaims {
  sub: string;
  universityId: string;
  type: 'mfa';
}

export async function signAccessToken(input: Omit<AccessTokenClaims, 'type'>): Promise<string> {
  return new SignJWT({
    sid: input.sid,
    universityId: input.universityId,
    roles: input.roles,
    permissions: input.permissions,
    tokenVersion: input.tokenVersion,
    isPlatformAdmin: input.isPlatformAdmin,
    type: 'access',
  } satisfies Omit<AccessTokenClaims, 'sub'>)
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(input.sub)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${accessTokenTtlSeconds}s`)
    .sign(accessSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, accessSecret, {
      issuer,
      audience,
      algorithms: ['HS256'],
    });
    const claims = payload as JWTPayload & Partial<AccessTokenClaims>;
    if (
      claims.type !== 'access' ||
      typeof claims.sub !== 'string' ||
      typeof claims.sid !== 'string' ||
      typeof claims.universityId !== 'string' ||
      !Array.isArray(claims.roles) ||
      !Array.isArray(claims.permissions) ||
      typeof claims.tokenVersion !== 'number'
    ) {
      throw unauthorized('Invalid access token');
    }
    return claims as AccessTokenClaims;
  } catch (error) {
    if (error instanceof Error && error.name === 'AppError') throw error;
    throw unauthorized('Invalid or expired access token');
  }
}

export async function signMfaToken(userId: string, universityId: string): Promise<string> {
  return new SignJWT({ type: 'mfa', universityId })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(issuer)
    .setAudience(audience)
    .setIssuedAt()
    .setExpirationTime(`${mfaTokenTtlSeconds}s`)
    .sign(accessSecret);
}

export async function verifyMfaToken(token: string): Promise<MfaTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, accessSecret, {
      issuer,
      audience,
      algorithms: ['HS256'],
    });
    if (
      payload.type !== 'mfa' ||
      typeof payload.sub !== 'string' ||
      typeof payload.universityId !== 'string'
    ) {
      throw unauthorized('Invalid MFA token');
    }
    return {
      sub: payload.sub,
      universityId: payload.universityId,
      type: 'mfa',
    };
  } catch (error) {
    if (error instanceof Error && error.name === 'AppError') throw error;
    throw unauthorized('Invalid or expired MFA token');
  }
}
