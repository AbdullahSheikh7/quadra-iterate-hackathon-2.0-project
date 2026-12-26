import { prisma } from '../../db/prisma.js';
import { pageResult, type PageQuery } from '../../lib/pagination.js';
import { getPublicProfile } from '../users/users.service.js';
import type { AuthContext } from '../../types/auth.js';

export interface AlumniFilters extends PageQuery {
  batchYear?: number;
  departmentCode?: string;
  sectionName?: string;
  q?: string;
  alumniOnly?: boolean;
}

export async function searchAlumni(auth: AuthContext, filters: AlumniFilters) {
  const registries = await prisma.studentRegistryEntry.findMany({
    where: {
      universityId: auth.universityId,
      ...(filters.batchYear ? { batchYear: filters.batchYear } : {}),
      ...(filters.departmentCode ? { departmentCode: filters.departmentCode } : {}),
      ...(filters.sectionName ? { sectionName: filters.sectionName } : {}),
      ...(filters.alumniOnly ? { isAlumni: true } : {}),
      ...(filters.q
        ? {
            OR: [
              { fullName: { contains: filters.q, mode: 'insensitive' } },
              { departmentCode: { contains: filters.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: [{ batchYear: 'desc' }, { fullName: 'asc' }, { id: 'asc' }],
    take: filters.limit * 3,
    ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
  });

  const numbers = registries.map((entry) => entry.universityIdNumber);
  const users = await prisma.user.findMany({
    where: {
      universityId: auth.universityId,
      universityIdNumber: { in: numbers },
      deletedAt: null,
      status: 'ACTIVE',
    },
    include: {
      profile: true,
      privacy: true,
      privateProfile: true,
      emails: { where: { type: 'UNIVERSITY', retiredAt: null }, take: 1 },
      roles: { include: { role: true } },
    },
  });
  const byNumber = new Map(users.map((user) => [user.universityIdNumber, user]));

  const items = registries
    .map((registry) => {
      const user = registry.universityIdNumber
        ? byNumber.get(registry.universityIdNumber)
        : undefined;
      if (!user) return null;
      if (user.privacy?.discoverableInAlumni === false) return null;
      if (user.privacy?.profileVisibility === 'PRIVATE') return null;
      const query = filters.q?.toLowerCase();
      const searchable = [
        registry.fullName,
        user.profile?.currentRole,
        user.profile?.company,
        user.profile?.city,
        registry.departmentCode,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (query && !searchable.includes(query)) return null;
      return {
        id: user.id,
        displayName: user.profile?.displayName ?? registry.fullName,
        batchYear: registry.batchYear,
        departmentCode: registry.departmentCode,
        sectionName: registry.sectionName,
        universityIdNumber: registry.universityIdNumber,
        isAlumni: registry.isAlumni,
        currentRole: user.profile?.currentRole ?? null,
        company: user.profile?.company ?? null,
        city: user.profile?.city ?? null,
        headline: user.profile?.headline ?? null,
        avatarUrl: user.profile?.avatarUrl ?? null,
        alumniAt: user.alumniAt,
        roles: user.roles.map((entry) => entry.role.key),
        contact: {
          email: user.privacy?.showEmail ? (user.emails[0]?.email ?? null) : null,
          phone: user.privacy?.showPhone ? (user.privateProfile?.phone ?? null) : null,
          linkedin: user.privacy?.showSocialLinks ? (user.profile?.linkedinUrl ?? null) : null,
          github: user.privacy?.showSocialLinks ? (user.profile?.githubUrl ?? null) : null,
          instagram: user.privacy?.showSocialLinks ? (user.profile?.instagramUrl ?? null) : null,
          whatsapp: user.privacy?.showSocialLinks ? (user.profile?.whatsappNumber ?? null) : null,
        },
        allowRecruiterContact: user.privacy?.allowRecruiterContact ?? false,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .slice(0, filters.limit);

  return { ...pageResult(items as Array<{ id: string }>, filters.limit), items };
}

export async function getLifetimeCard(auth: AuthContext, userId: string) {
  return getPublicProfile(auth, userId);
}
