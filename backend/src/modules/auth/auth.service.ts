import type { Prisma } from '@prisma/client';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { env, refreshTokenTtlDays } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import {
  createVoteReceipt,
  encryptSecret,
  decryptSecret,
  generateRecoveryCodes,
  hashToken,
  hmacSha256,
  randomToken,
  randomId,
} from '../../lib/crypto.js';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../../lib/errors.js';
import { signAccessToken, signMfaToken, verifyMfaToken } from '../../lib/jwt.js';
import { sendPasswordResetEmail, sendVerificationEmail } from '../../lib/mailer.js';
import { hashPassword, validatePassword, verifyPassword } from '../../lib/password.js';
import {
  normalizeEmail,
  normalizeUniversityId,
  parseUniversityId,
} from '../../lib/university-id.js';
import { isLoginEmailAllowed, resolveUniversityByEmail } from '../../lib/university-email.js';
import { logger } from '../../lib/logger.js';
import { writeAudit } from '../../lib/audit.js';
import type { RequestMeta } from '../../types/auth.js';

export const authUserInclude = {
  university: true,
  profile: true,
  privacy: true,
  privateProfile: true,
  emails: { orderBy: { createdAt: 'asc' } },
  roles: {
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
    },
  },
} satisfies Prisma.UserInclude;

export type AuthUser = Prisma.UserGetPayload<{ include: typeof authUserInclude }>;

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  user: ReturnType<typeof serializeUser>;
}

function primaryEmail(user: AuthUser) {
  return user.emails.find((email) => email.isPrimary) ?? user.emails[0];
}

export function serializeUser(user: AuthUser) {
  const roles = user.roles.map((entry) => entry.role.key);
  return {
    id: user.id,
    universityId: user.universityId,
    universityIdNumber: user.universityIdNumber,
    status: user.status,
    alumniAt: user.alumniAt,
    isPlatformAdmin: user.isPlatformAdmin,
    primaryEmail: primaryEmail(user)?.email ?? null,
    emails: user.emails.map((email) => ({
      id: email.id,
      email: email.email,
      type: email.type,
      verifiedAt: email.verifiedAt,
      isPrimary: email.isPrimary,
      loginEnabled: email.loginEnabled,
    })),
    profile: user.profile,
    privacy: user.privacy,
    roles,
    university: {
      id: user.university.id,
      slug: user.university.slug,
      name: user.university.name,
      shortName: user.university.shortName,
      isPlatform: user.university.isPlatform,
    },
  };
}

function roleAndPermissionKeys(user: AuthUser) {
  const roles = user.roles.map((entry) => entry.role.key);
  const permissions = [
    ...new Set(
      user.roles.flatMap((entry) =>
        entry.role.permissions.map((rolePermission) => rolePermission.permission.key),
      ),
    ),
  ];
  return { roles, permissions };
}

async function loadAuthUserById(userId: string): Promise<AuthUser> {
  const user = await prisma.user.findUnique({ where: { id: userId }, include: authUserInclude });
  if (!user) throw notFound('User not found');
  return user;
}

async function createSessionForUser(user: AuthUser, meta: RequestMeta): Promise<AuthResult> {
  if (user.status !== 'ACTIVE' || user.deletedAt) throw forbidden('This account is not active');
  const { roles, permissions } = roleAndPermissionKeys(user);
  const refreshToken = randomToken(48);
  const refreshHash = hashToken(refreshToken);
  const familyId = randomId();
  const expiresAt = new Date(Date.now() + refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      tokenHash: refreshHash,
      familyId,
      userAgent: meta.userAgent?.slice(0, 500),
      ip: meta.ip,
      expiresAt,
    },
  });

  const accessToken = await signAccessToken({
    sub: user.id,
    sid: session.id,
    universityId: user.universityId,
    roles,
    permissions,
    tokenVersion: user.tokenVersion,
    isPlatformAdmin: user.isPlatformAdmin,
  });

  return {
    accessToken,
    refreshToken,
    sessionId: session.id,
    user: serializeUser(user),
  };
}

async function ensureCohortGroups(
  tx: Prisma.TransactionClient,
  userId: string,
  universityId: string,
  registry: {
    batchYear: number;
    departmentCode: string;
    sectionName: string;
  },
) {
  let department = await tx.department.findUnique({
    where: { universityId_code: { universityId, code: registry.departmentCode } },
  });
  department ??= await tx.department.create({
    data: { universityId, code: registry.departmentCode, name: registry.departmentCode },
  });

  let batch = await tx.batch.findUnique({
    where: { universityId_year: { universityId, year: registry.batchYear } },
  });
  batch ??= await tx.batch.create({
    data: { universityId, year: registry.batchYear, label: `Batch ${registry.batchYear}` },
  });

  let section = await tx.section.findUnique({
    where: {
      universityId_departmentId_batchId_name: {
        universityId,
        departmentId: department.id,
        batchId: batch.id,
        name: registry.sectionName,
      },
    },
  });
  section ??= await tx.section.create({
    data: {
      universityId,
      departmentId: department.id,
      batchId: batch.id,
      name: registry.sectionName,
    },
  });

  const definitions = [
    {
      type: 'BATCH' as const,
      name: `Batch ${registry.batchYear}`,
      batchId: batch.id,
      departmentId: null,
      sectionId: null,
    },
    {
      type: 'DEPARTMENT' as const,
      name: `${registry.departmentCode} Department`,
      batchId: null,
      departmentId: department.id,
      sectionId: null,
    },
    {
      type: 'SECTION' as const,
      name: `${registry.batchYear} ${registry.departmentCode} ${registry.sectionName}`,
      batchId: batch.id,
      departmentId: department.id,
      sectionId: section.id,
    },
  ];

  for (const definition of definitions) {
    let group = await tx.group.findFirst({
      where: {
        universityId,
        type: definition.type,
        batchId: definition.batchId,
        departmentId: definition.departmentId,
        sectionId: definition.sectionId,
      },
    });
    group ??= await tx.group.create({
      data: {
        universityId,
        type: definition.type,
        name: definition.name,
        batchId: definition.batchId,
        departmentId: definition.departmentId,
        sectionId: definition.sectionId,
      },
    });
    await tx.groupMembership.upsert({
      where: { groupId_userId: { groupId: group.id, userId } },
      create: { groupId: group.id, userId, role: 'MEMBER' },
      update: {},
    });
  }
}

export async function register(
  input: { universityIdNumber: string; email: string; password: string; displayName?: string },
  meta: RequestMeta,
) {
  const resolved = await resolveUniversityByEmail(input.email);
  if (resolved.university.isPlatform) throw badRequest('Platform accounts cannot self-register');

  const normalizedUniversityId = normalizeUniversityId(input.universityIdNumber);
  const parsed = parseUniversityId(normalizedUniversityId);
  const registry = await prisma.studentRegistryEntry.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: resolved.university.id,
        universityIdNumber: normalizedUniversityId,
      },
    },
  });
  if (!registry) {
    throw badRequest(
      'This university ID was not found in the university registry. Contact your registrar or request manual verification.',
    );
  }
  if (normalizeEmail(registry.universityEmail) !== resolved.email) {
    throw badRequest(
      'The university email does not match the email on record for this university ID',
    );
  }
  if (parsed.batchYear && registry.batchYear !== parsed.batchYear) {
    logger.warn(
      { universityIdNumber: normalizedUniversityId, parsed, registryBatch: registry.batchYear },
      'university ID parser batch mismatch; registry remains authoritative',
    );
  }

  const passwordCheck = validatePassword(input.password);
  if (!passwordCheck.valid)
    throw badRequest(
      'Password does not meet policy',
      passwordCheck.errors.map((message) => ({ path: 'password', message })),
    );

  const existingId = await prisma.user.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: resolved.university.id,
        universityIdNumber: normalizedUniversityId,
      },
    },
    select: { id: true },
  });
  if (existingId) throw conflict('This university ID is already registered');

  const existingEmail = await prisma.userEmail.findUnique({
    where: { email: resolved.email },
    select: { id: true },
  });
  if (existingEmail) throw conflict('An account already exists for this email address');

  const roleKey = registry.isAlumni ? 'ALUMNI' : 'STUDENT';
  const role = await prisma.role.findUnique({ where: { key: roleKey } });
  if (!role) throw new Error(`Role ${roleKey} is not seeded`);

  const passwordHash = await hashPassword(input.password);
  const verificationToken = randomToken(32);
  const verificationHash = hashToken(verificationToken);
  const displayName = input.displayName?.trim() || registry.fullName;

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        universityId: resolved.university.id,
        universityIdNumber: normalizedUniversityId,
        passwordHash,
        status: 'PENDING',
        alumniAt: registry.isAlumni ? new Date() : null,
        profile: {
          create: {
            displayName,
            headline: registry.isAlumni ? 'Alumni' : 'Student',
          },
        },
        privateProfile: { create: {} },
        privacy: { create: {} },
        recommendationPref: { create: {} },
        emails: {
          create: {
            email: resolved.email,
            type: 'UNIVERSITY',
            isPrimary: true,
            loginEnabled: true,
          },
        },
      },
    });
    await tx.userRole.create({
      data: {
        userId: created.id,
        roleId: role.id,
        universityId: resolved.university.id,
      },
    });
    await tx.verificationToken.create({
      data: {
        userId: created.id,
        type: 'EMAIL_VERIFY',
        tokenHash: verificationHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        metadata: { email: resolved.email },
      },
    });
    return created;
  });

  try {
    await sendVerificationEmail(resolved.email, displayName, verificationToken);
  } catch (error) {
    logger.error({ err: error, userId: user.id }, 'failed to send verification email');
  }

  writeAudit({
    universityId: resolved.university.id,
    actorId: user.id,
    action: 'AUTH_REGISTER',
    entityType: 'User',
    entityId: user.id,
    metadata: { universityIdNumber: normalizedUniversityId, email: resolved.email, ...meta },
  });

  return {
    userId: user.id,
    email: resolved.email,
    universityId: resolved.university.id,
    verificationRequired: true,
  };
}

export async function resendVerification(emailInput: string): Promise<{ sent: boolean }> {
  const email = normalizeEmail(emailInput);
  const emailRecord = await prisma.userEmail.findUnique({
    where: { email },
    include: { user: { include: { profile: true } } },
  });
  if (!emailRecord || emailRecord.type !== 'UNIVERSITY' || emailRecord.verifiedAt) {
    return { sent: true };
  }
  if (emailRecord.user.status !== 'PENDING') return { sent: true };

  const token = randomToken(32);
  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: { userId: emailRecord.userId, type: 'EMAIL_VERIFY', usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.verificationToken.create({
      data: {
        userId: emailRecord.userId,
        type: 'EMAIL_VERIFY',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        metadata: { email },
      },
    });
  });
  const displayName = emailRecord.user.profile?.displayName ?? 'QUADRA member';
  await sendVerificationEmail(email, displayName, token);
  writeAudit({
    universityId: emailRecord.user.universityId,
    actorId: emailRecord.userId,
    action: 'AUTH_VERIFICATION_RESENT',
    entityType: 'User',
    entityId: emailRecord.userId,
  });
  return { sent: true };
}

export async function verifyEmail(token: string, meta: RequestMeta): Promise<AuthResult> {
  const record = await prisma.verificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: authUserInclude } },
  });
  if (
    !record ||
    record.type !== 'EMAIL_VERIFY' ||
    record.usedAt ||
    record.expiresAt <= new Date()
  ) {
    throw badRequest('Invalid or expired verification token');
  }
  if (!record.user.universityIdNumber) throw badRequest('Account is missing a university ID');

  const registry = await prisma.studentRegistryEntry.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: record.user.universityId,
        universityIdNumber: record.user.universityIdNumber,
      },
    },
  });
  if (!registry) throw badRequest('University registry entry not found');

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    await tx.user.update({
      where: { id: record.userId },
      data: {
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
        universityVerifiedAt: new Date(),
        alumniAt: registry.isAlumni ? (record.user.alumniAt ?? new Date()) : null,
      },
    });
    await tx.userEmail.updateMany({
      where: { userId: record.userId, type: 'UNIVERSITY', verifiedAt: null },
      data: { verifiedAt: new Date() },
    });
    await ensureCohortGroups(tx, record.userId, record.user.universityId, registry);
  });

  const user = await loadAuthUserById(record.userId);
  const result = await createSessionForUser(user, meta);
  writeAudit({
    req: undefined,
    universityId: user.universityId,
    actorId: user.id,
    action: 'AUTH_EMAIL_VERIFIED',
    entityType: 'User',
    entityId: user.id,
    metadata: { ...meta },
  });
  return result;
}

export async function login(
  input: { email: string; password: string },
  meta: RequestMeta,
): Promise<
  AuthResult | { mfaRequired: true; mfaToken: string; user: ReturnType<typeof serializeUser> }
> {
  const email = normalizeEmail(input.email);
  const emailRecord = await prisma.userEmail.findUnique({
    where: { email },
    include: { user: { include: authUserInclude } },
  });

  if (!emailRecord || emailRecord.retiredAt) {
    // Equalize timing for unknown accounts.
    const { dummyPasswordHash, verifyPassword: verifyDummy } =
      await import('../../lib/password.js');
    await verifyDummy(await dummyPasswordHash(), input.password);
    writeAudit({
      action: 'AUTH_LOGIN_FAILED',
      entityType: 'User',
      metadata: { email, reason: 'unknown_email', ...meta },
    });
    throw unauthorized('Invalid email or password');
  }

  const user = emailRecord.user;
  if (user.deletedAt || user.status === 'DEACTIVATED') {
    throw unauthorized('Invalid email or password');
  }
  if (user.status === 'PENDING') throw forbidden('Verify your university email before signing in');
  if (user.status === 'SUSPENDED') throw forbidden('This account is suspended');

  if (
    !isLoginEmailAllowed({
      type: emailRecord.type,
      verifiedAt: emailRecord.verifiedAt,
      loginEnabled: emailRecord.loginEnabled,
      isAlumni: Boolean(user.alumniAt),
    })
  ) {
    if (emailRecord.type === 'UNIVERSITY') {
      throw forbidden('Verify your university email before signing in');
    }
    throw unauthorized('This email cannot be used to sign in');
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw forbidden('Account temporarily locked after repeated failed sign-in attempts');
  }

  const passwordValid = await verifyPassword(user.passwordHash, input.password);
  if (!passwordValid) {
    const attempts = user.failedLoginAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: attempts,
        lockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null,
      },
    });
    writeAudit({
      universityId: user.universityId,
      actorId: user.id,
      action: 'AUTH_LOGIN_FAILED',
      entityType: 'User',
      entityId: user.id,
      metadata: { reason: 'bad_password', attempts, ...meta },
    });
    throw unauthorized('Invalid email or password');
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  });

  if (user.mfaEnabled) {
    const mfaToken = await signMfaToken(user.id, user.universityId);
    writeAudit({
      universityId: user.universityId,
      actorId: user.id,
      action: 'AUTH_MFA_CHALLENGE',
      entityType: 'User',
      entityId: user.id,
      metadata: { ...meta },
    });
    return { mfaRequired: true, mfaToken, user: serializeUser(user) };
  }

  const result = await createSessionForUser(user, meta);
  writeAudit({
    universityId: user.universityId,
    actorId: user.id,
    action: 'AUTH_LOGIN_SUCCESS',
    entityType: 'User',
    entityId: user.id,
    metadata: { email, sessionId: result.sessionId, ...meta },
  });
  return result;
}

export async function verifyMfaLogin(
  mfaToken: string,
  code: string,
  meta: RequestMeta,
): Promise<AuthResult> {
  const claims = await verifyMfaToken(mfaToken);
  const user = await loadAuthUserById(claims.sub);
  if (user.universityId !== claims.universityId) throw unauthorized('Invalid MFA token');
  if (!user.mfaEnabled || !user.mfaSecretEncrypted) throw badRequest('MFA is not enabled');
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    throw forbidden('Account temporarily locked');
  }

  const secret = decryptSecret(user.mfaSecretEncrypted);
  const token = code.replace(/\s+/g, '');
  const totpValid = /^\d{6}$/.test(token) && authenticator.verify({ token, secret });

  if (!totpValid) {
    const codeHash = hmacSha256(env.MFA_ENCRYPTION_KEY, token.toUpperCase());
    const recovery = await prisma.mfaRecoveryCode.findFirst({
      where: { userId: user.id, codeHash, usedAt: null },
    });
    if (!recovery) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: { increment: 1 },
          lockedUntil:
            user.failedLoginAttempts + 1 >= 5
              ? new Date(Date.now() + 15 * 60 * 1000)
              : user.lockedUntil,
        },
      });
      writeAudit({
        universityId: user.universityId,
        actorId: user.id,
        action: 'AUTH_MFA_FAILED',
        entityType: 'User',
        entityId: user.id,
        metadata: { ...meta },
      });
      throw unauthorized('Invalid authentication code');
    }
    await prisma.mfaRecoveryCode.update({
      where: { id: recovery.id },
      data: { usedAt: new Date() },
    });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  const result = await createSessionForUser(user, meta);
  writeAudit({
    universityId: user.universityId,
    actorId: user.id,
    action: 'AUTH_LOGIN_SUCCESS_MFA',
    entityType: 'User',
    entityId: user.id,
    metadata: { sessionId: result.sessionId, ...meta },
  });
  return result;
}

export async function refresh(rawRefreshToken: string, meta: RequestMeta): Promise<AuthResult> {
  const tokenHash = hashToken(rawRefreshToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: { include: authUserInclude } },
  });
  if (!session) throw unauthorized('Invalid refresh token');

  if (session.revokedAt) {
    await prisma.session.updateMany({
      where: { familyId: session.familyId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'refresh_token_reuse' },
    });
    writeAudit({
      universityId: session.user.universityId,
      actorId: session.userId,
      action: 'AUTH_REFRESH_REUSE_DETECTED',
      entityType: 'Session',
      entityId: session.id,
      metadata: { familyId: session.familyId, ...meta },
    });
    throw unauthorized('Refresh token has already been used');
  }
  if (session.expiresAt <= new Date()) {
    await prisma.session.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), revokedReason: 'expired' },
    });
    throw unauthorized('Refresh token expired');
  }
  if (session.user.status !== 'ACTIVE' || session.user.deletedAt) {
    throw forbidden('This account is not active');
  }

  const newRefresh = randomToken(48);
  const newHash = hashToken(newRefresh);
  const expiresAt = new Date(Date.now() + refreshTokenTtlDays * 24 * 60 * 60 * 1000);

  const newSession = await prisma.$transaction(async (tx) => {
    await tx.session.update({
      where: { id: session.id },
      data: {
        revokedAt: new Date(),
        revokedReason: 'rotated',
        replacedByHash: newHash,
      },
    });
    return tx.session.create({
      data: {
        userId: session.userId,
        tokenHash: newHash,
        familyId: session.familyId,
        userAgent: meta.userAgent?.slice(0, 500),
        ip: meta.ip,
        expiresAt,
      },
    });
  });

  const { roles, permissions } = roleAndPermissionKeys(session.user);
  const accessToken = await signAccessToken({
    sub: session.user.id,
    sid: newSession.id,
    universityId: session.user.universityId,
    roles,
    permissions,
    tokenVersion: session.user.tokenVersion,
    isPlatformAdmin: session.user.isPlatformAdmin,
  });

  writeAudit({
    universityId: session.user.universityId,
    actorId: session.userId,
    action: 'AUTH_REFRESH',
    entityType: 'Session',
    entityId: newSession.id,
    metadata: { ...meta },
  });

  return {
    accessToken,
    refreshToken: newRefresh,
    sessionId: newSession.id,
    user: serializeUser(session.user),
  };
}

export async function logout(rawRefreshToken: string | undefined, userId?: string): Promise<void> {
  if (!rawRefreshToken) return;
  await prisma.session.updateMany({
    where: { tokenHash: hashToken(rawRefreshToken), revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: 'logout' },
  });
  if (userId) {
    writeAudit({
      actorId: userId,
      action: 'AUTH_LOGOUT',
      entityType: 'Session',
    });
  }
}

export async function logoutAll(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'logout_all' },
    });
    await tx.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    });
  });
  writeAudit({ actorId: userId, action: 'AUTH_LOGOUT_ALL', entityType: 'User', entityId: userId });
}

export async function forgotPassword(emailInput: string): Promise<{ accepted: true }> {
  const email = normalizeEmail(emailInput);
  const emailRecord = await prisma.userEmail.findUnique({
    where: { email },
    include: { user: { include: { profile: true } } },
  });
  if (!emailRecord || !emailRecord.verifiedAt || emailRecord.retiredAt) {
    return { accepted: true };
  }
  const user = emailRecord.user;
  if (user.status === 'SUSPENDED' || user.status === 'DEACTIVATED' || user.deletedAt) {
    return { accepted: true };
  }

  const token = randomToken(32);
  await prisma.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      },
    });
  });

  const displayName = user.profile?.displayName ?? 'QUADRA member';
  await sendPasswordResetEmail(email, displayName, token);
  writeAudit({
    universityId: user.universityId,
    actorId: user.id,
    action: 'AUTH_PASSWORD_RESET_REQUESTED',
    entityType: 'User',
    entityId: user.id,
  });
  return { accepted: true };
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const check = validatePassword(newPassword);
  if (!check.valid) {
    throw badRequest(
      'Password does not meet policy',
      check.errors.map((message) => ({ path: 'password', message })),
    );
  }
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw badRequest('Invalid or expired password reset token');
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await tx.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    });
    await tx.passwordResetToken.updateMany({
      where: { userId: record.userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.session.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'password_reset' },
    });
  });
  writeAudit({
    universityId: record.user.universityId,
    actorId: record.userId,
    action: 'AUTH_PASSWORD_RESET_COMPLETED',
    entityType: 'User',
    entityId: record.userId,
  });
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  if (!(await verifyPassword(user.passwordHash, currentPassword))) {
    throw unauthorized('Current password is incorrect');
  }
  const check = validatePassword(newPassword);
  if (!check.valid) {
    throw badRequest(
      'Password does not meet policy',
      check.errors.map((message) => ({ path: 'password', message })),
    );
  }
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        tokenVersion: { increment: 1 },
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await tx.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'password_change' },
    });
  });
  writeAudit({
    universityId: user.universityId,
    actorId: userId,
    action: 'AUTH_PASSWORD_CHANGED',
    entityType: 'User',
    entityId: userId,
  });
}

export async function setupMfa(userId: string) {
  const user = await loadAuthUserById(userId);
  if (user.mfaEnabled) throw conflict('MFA is already enabled');
  const email = primaryEmail(user)?.email ?? user.id;
  const secret = authenticator.generateSecret();
  await prisma.user.update({
    where: { id: userId },
    data: { mfaSecretEncrypted: encryptSecret(secret), mfaEnabled: false },
  });
  const otpauthUrl = authenticator.keyuri(email, 'QUADRA', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUrl);
  writeAudit({
    universityId: user.universityId,
    actorId: userId,
    action: 'AUTH_MFA_SETUP_STARTED',
    entityType: 'User',
    entityId: userId,
  });
  return { secret, otpauthUrl, qrDataUrl };
}

export async function verifyMfaSetup(userId: string, code: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  if (user.mfaEnabled) throw conflict('MFA is already enabled');
  if (!user.mfaSecretEncrypted) throw badRequest('Start MFA setup first');
  const secret = decryptSecret(user.mfaSecretEncrypted);
  if (!authenticator.verify({ token: code.replace(/\s+/g, ''), secret })) {
    throw badRequest('Invalid authentication code');
  }
  const recoveryCodes = generateRecoveryCodes();
  await prisma.$transaction(async (tx) => {
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
    await tx.mfaRecoveryCode.createMany({
      data: recoveryCodes.map((recoveryCode) => ({
        userId,
        codeHash: hmacSha256(env.MFA_ENCRYPTION_KEY, recoveryCode),
      })),
    });
    await tx.user.update({ where: { id: userId }, data: { mfaEnabled: true } });
  });
  writeAudit({
    universityId: user.universityId,
    actorId: userId,
    action: 'AUTH_MFA_ENABLED',
    entityType: 'User',
    entityId: userId,
  });
  return { recoveryCodes };
}

export async function disableMfa(userId: string, password: string, code: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  if (!user.mfaEnabled || !user.mfaSecretEncrypted) throw badRequest('MFA is not enabled');
  if (!(await verifyPassword(user.passwordHash, password))) {
    throw unauthorized('Password is incorrect');
  }
  const secret = decryptSecret(user.mfaSecretEncrypted);
  const token = code.replace(/\s+/g, '');
  let valid = /^\d{6}$/.test(token) && authenticator.verify({ token, secret });
  if (!valid) {
    const codeHash = hmacSha256(env.MFA_ENCRYPTION_KEY, token.toUpperCase());
    const recovery = await prisma.mfaRecoveryCode.findFirst({
      where: { userId, codeHash, usedAt: null },
    });
    valid = Boolean(recovery);
  }
  if (!valid) throw badRequest('Invalid authentication code');

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecretEncrypted: null },
    });
    await tx.mfaRecoveryCode.deleteMany({ where: { userId } });
  });
  writeAudit({
    universityId: user.universityId,
    actorId: userId,
    action: 'AUTH_MFA_DISABLED',
    entityType: 'User',
    entityId: userId,
  });
}

export async function getMe(userId: string) {
  return serializeUser(await loadAuthUserById(userId));
}

export async function listSessions(userId: string) {
  const sessions = await prisma.session.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { lastUsedAt: 'desc' },
    select: {
      id: true,
      userAgent: true,
      ip: true,
      createdAt: true,
      lastUsedAt: true,
      expiresAt: true,
    },
  });
  return sessions;
}

export async function revokeSession(userId: string, sessionId: string): Promise<void> {
  const session = await prisma.session.findFirst({ where: { id: sessionId, userId } });
  if (!session) throw notFound('Session not found');
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date(), revokedReason: 'revoked_by_user' },
  });
  writeAudit({
    actorId: userId,
    action: 'AUTH_SESSION_REVOKED',
    entityType: 'Session',
    entityId: sessionId,
  });
}

export function assertValidVoteSeed(electionId: string, userId: string) {
  return createVoteReceipt(electionId, userId, randomToken(12));
}
