import { prisma } from '../../db/prisma.js';
import { writeAudit } from '../../lib/audit.js';
import { hashToken, randomToken } from '../../lib/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { sendVerificationEmail } from '../../lib/mailer.js';
import { normalizeEmail } from '../../lib/university-id.js';
import { sanitizeSingleLine, sanitizeText } from '../../lib/sanitize.js';
import type { AuthContext } from '../../types/auth.js';

const userPublicInclude = {
  university: true,
  profile: true,
  privateProfile: true,
  privacy: true,
  emails: { where: { retiredAt: null }, orderBy: { createdAt: 'asc' } },
  roles: { include: { role: true } },
} as const;

export async function updateProfile(
  auth: AuthContext,
  input: {
    displayName?: string;
    headline?: string;
    bio?: string;
    avatarUrl?: string | null;
    linkedinUrl?: string | null;
    githubUrl?: string | null;
    instagramUrl?: string | null;
    whatsappNumber?: string;
    currentRole?: string;
    company?: string;
    city?: string;
  },
) {
  const data = {
    ...input,
    displayName: input.displayName ? sanitizeSingleLine(input.displayName, 80) : undefined,
    headline: input.headline ? sanitizeSingleLine(input.headline, 160) : undefined,
    bio: input.bio ? sanitizeText(input.bio, 2000) : undefined,
    whatsappNumber: input.whatsappNumber ? sanitizeSingleLine(input.whatsappNumber, 30) : undefined,
    currentRole: input.currentRole ? sanitizeSingleLine(input.currentRole, 120) : undefined,
    company: input.company ? sanitizeSingleLine(input.company, 120) : undefined,
    city: input.city ? sanitizeSingleLine(input.city, 80) : undefined,
  };
  const profile = await prisma.userProfile.upsert({
    where: { userId: auth.userId },
    create: { ...data, userId: auth.userId, displayName: data.displayName ?? 'QUADRA member' },
    update: data,
  });
  writeAudit({
    actorId: auth.userId,
    action: 'USER_PROFILE_UPDATED',
    entityType: 'UserProfile',
    entityId: auth.userId,
  });
  return profile;
}

export async function updatePrivacy(auth: AuthContext, input: Record<string, unknown>) {
  const privacy = await prisma.userPrivacySettings.upsert({
    where: { userId: auth.userId },
    create: { userId: auth.userId, ...input },
    update: input,
  });
  writeAudit({
    actorId: auth.userId,
    action: 'USER_PRIVACY_UPDATED',
    entityType: 'UserPrivacySettings',
    entityId: auth.userId,
  });
  return privacy;
}

export async function setInterests(auth: AuthContext, interestKeys: string[]) {
  const interests = await prisma.interest.findMany({ where: { key: { in: interestKeys } } });
  if (interests.length !== new Set(interestKeys).size) {
    throw badRequest('One or more interest keys are invalid');
  }
  await prisma.$transaction(async (tx) => {
    await tx.userInterest.deleteMany({ where: { userId: auth.userId } });
    if (interests.length > 0) {
      await tx.userInterest.createMany({
        data: interests.map((interest) => ({ userId: auth.userId, interestId: interest.id })),
      });
    }
  });
  writeAudit({
    actorId: auth.userId,
    action: 'USER_INTERESTS_UPDATED',
    entityType: 'User',
    entityId: auth.userId,
  });
  return prisma.userInterest.findMany({
    where: { userId: auth.userId },
    include: { interest: true },
  });
}

export async function getInterests(auth: AuthContext) {
  return prisma.userInterest.findMany({
    where: { userId: auth.userId },
    include: { interest: true },
    orderBy: { interest: { label: 'asc' } },
  });
}

export async function getPublicProfile(viewer: AuthContext, userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: userPublicInclude,
  });
  if (!user || user.deletedAt || user.status === 'DEACTIVATED') throw notFound('User not found');
  if (!viewer.isPlatformAdmin && user.universityId !== viewer.universityId)
    throw notFound('User not found');

  const isSelf = viewer.userId === user.id;
  const privacy = user.privacy;
  if (!isSelf) {
    if (privacy?.profileVisibility === 'PRIVATE') throw notFound('Profile is private');
    if (privacy?.profileVisibility === 'UNIVERSITY' && user.universityId !== viewer.universityId) {
      throw notFound('Profile is private');
    }
  }

  const registry = user.universityIdNumber
    ? await prisma.studentRegistryEntry.findUnique({
        where: {
          universityId_universityIdNumber: {
            universityId: user.universityId,
            universityIdNumber: user.universityIdNumber,
          },
        },
      })
    : null;
  const primaryEmail = user.emails.find((email) => email.isPrimary) ?? user.emails[0];

  return {
    id: user.id,
    displayName: user.profile?.displayName ?? 'QUADRA member',
    headline: user.profile?.headline ?? null,
    bio: user.profile?.bio ?? null,
    avatarUrl: user.profile?.avatarUrl ?? null,
    currentRole: user.profile?.currentRole ?? null,
    company: user.profile?.company ?? null,
    city: user.profile?.city ?? null,
    university: {
      id: user.university.id,
      name: user.university.name,
      slug: user.university.slug,
      shortName: user.university.shortName,
    },
    universityIdNumber: user.universityIdNumber,
    batchYear: registry?.batchYear ?? null,
    departmentCode: registry?.departmentCode ?? null,
    sectionName: registry?.sectionName ?? null,
    alumniAt: user.alumniAt,
    roles: user.roles.map((role) => role.role.key),
    email: isSelf || privacy?.showEmail ? (primaryEmail?.email ?? null) : null,
    phone: isSelf || privacy?.showPhone ? (user.privateProfile?.phone ?? null) : null,
    socials:
      isSelf || privacy?.showSocialLinks
        ? {
            linkedin: user.profile?.linkedinUrl ?? null,
            github: user.profile?.githubUrl ?? null,
            instagram: user.profile?.instagramUrl ?? null,
            whatsapp: user.profile?.whatsappNumber ?? null,
          }
        : null,
    allowRecruiterContact: privacy?.allowRecruiterContact ?? false,
  };
}

export async function exportMyData(auth: AuthContext) {
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    include: {
      university: true,
      profile: true,
      privacy: true,
      privateProfile: true,
      emails: true,
      roles: { include: { role: true } },
      interests: { include: { interest: true } },
      posts: { where: { deletedAt: null }, take: 500, orderBy: { createdAt: 'desc' } },
      comments: { where: { deletedAt: null }, take: 500, orderBy: { createdAt: 'desc' } },
      bookmarks: { take: 500, orderBy: { createdAt: 'desc' } },
      carpoolRides: { take: 200, orderBy: { createdAt: 'desc' } },
      carpoolBookings: { take: 200, orderBy: { createdAt: 'desc' } },
      listings: { take: 200, orderBy: { createdAt: 'desc' } },
      startups: { take: 100, orderBy: { createdAt: 'desc' } },
    },
  });
  if (!user) throw notFound('User not found');
  writeAudit({
    actorId: auth.userId,
    action: 'USER_DATA_EXPORTED',
    entityType: 'User',
    entityId: auth.userId,
  });
  return {
    exportedAt: new Date().toISOString(),
    user: {
      id: user.id,
      universityId: user.universityId,
      universityIdNumber: user.universityIdNumber,
      status: user.status,
      alumniAt: user.alumniAt,
      createdAt: user.createdAt,
      profile: user.profile,
      privacy: user.privacy,
      privateProfile: user.privateProfile,
      emails: user.emails.map((email) => ({
        email: email.email,
        type: email.type,
        verifiedAt: email.verifiedAt,
        isPrimary: email.isPrimary,
      })),
      roles: user.roles.map((role) => role.role.key),
      interests: user.interests.map((entry) => entry.interest.key),
    },
    content: {
      posts: user.posts,
      comments: user.comments,
      bookmarks: user.bookmarks,
      carpoolRides: user.carpoolRides,
      carpoolBookings: user.carpoolBookings,
      listings: user.listings,
      startups: user.startups,
    },
  };
}

export async function deleteMyAccount(auth: AuthContext) {
  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: auth.userId },
      data: {
        status: 'DEACTIVATED',
        deletedAt: new Date(),
        tokenVersion: { increment: 1 },
        emails: {
          updateMany: {
            where: { retiredAt: null },
            data: { retiredAt: new Date(), loginEnabled: false },
          },
        },
      },
    });
    await tx.session.updateMany({
      where: { userId: auth.userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'account_deleted' },
    });
  });
  writeAudit({
    actorId: auth.userId,
    action: 'USER_ACCOUNT_DEACTIVATED',
    entityType: 'User',
    entityId: auth.userId,
  });
}

export async function addPersonalEmail(auth: AuthContext, emailInput: string) {
  const email = normalizeEmail(emailInput);
  const existing = await prisma.userEmail.findUnique({ where: { email } });
  if (existing) throw conflict('That email is already in use');
  const universityEmail = await prisma.userEmail.findFirst({
    where: { userId: auth.userId, type: 'UNIVERSITY', retiredAt: null },
  });
  if (universityEmail && universityEmail.email === email) {
    throw badRequest('That is already your university email');
  }
  const token = randomToken(32);
  await prisma.$transaction(async (tx) => {
    await tx.userEmail.create({
      data: {
        userId: auth.userId,
        email,
        type: 'PERSONAL',
        loginEnabled: true,
      },
    });
    await tx.verificationToken.create({
      data: {
        userId: auth.userId,
        type: 'EMAIL_VERIFY',
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        metadata: { email, personal: true },
      },
    });
  });
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    include: { profile: true },
  });
  await sendVerificationEmail(email, user?.profile?.displayName ?? 'QUADRA member', token);
  writeAudit({
    actorId: auth.userId,
    action: 'USER_PERSONAL_EMAIL_ADDED',
    entityType: 'UserEmail',
    metadata: { email },
  });
  return { message: 'Verification email sent to your personal address' };
}

export async function verifyPersonalEmail(auth: AuthContext, token: string) {
  const record = await prisma.verificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
  });
  if (
    !record ||
    record.userId !== auth.userId ||
    record.type !== 'EMAIL_VERIFY' ||
    record.usedAt ||
    record.expiresAt <= new Date()
  ) {
    throw badRequest('Invalid or expired verification token');
  }
  const metadata = (record.metadata ?? {}) as { email?: string; personal?: boolean };
  if (!metadata.personal || !metadata.email) throw badRequest('Invalid verification token');
  if (!record.userId) throw forbidden('Invalid verification token');
  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    await tx.userEmail.updateMany({
      where: { userId: auth.userId, email: metadata.email!, type: 'PERSONAL' },
      data: { verifiedAt: new Date() },
    });
  });
  writeAudit({
    actorId: auth.userId,
    action: 'USER_PERSONAL_EMAIL_VERIFIED',
    entityType: 'UserEmail',
  });
  return { message: 'Personal email verified' };
}
