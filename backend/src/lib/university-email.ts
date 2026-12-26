import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { assertEduPkDomain, emailDomain, normalizeEmail } from '../lib/university-id.js';

export interface ResolvedUniversityEmail {
  email: string;
  domain: string;
  university: {
    id: string;
    slug: string;
    name: string;
    isActive: boolean;
    isPlatform: boolean;
  };
}

export async function resolveUniversityByEmail(
  emailInput: string,
): Promise<ResolvedUniversityEmail> {
  const email = normalizeEmail(emailInput);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Invalid email address');
  const domain = emailDomain(email);
  assertEduPkDomain(domain, env.UNIVERSITY_EMAIL_SUFFIX);

  const exact = await prisma.universityEmailDomain.findUnique({
    where: { domain },
    include: { university: true },
  });

  let record = exact;
  if (!record) {
    const candidates = await prisma.universityEmailDomain.findMany({
      where: { allowSubdomains: true, verifiedAt: { not: null } },
      include: { university: true },
    });
    record = candidates.find((candidate) => domain.endsWith(`.${candidate.domain}`)) ?? null;
  }

  if (!record || !record.verifiedAt) {
    throw badRequest(
      `The domain ${domain} is not a verified university email domain. Register with your university-provided ${env.UNIVERSITY_EMAIL_SUFFIX} address.`,
    );
  }
  if (!record.university.isActive) throw forbidden('This university is not active on QUADRA');

  return {
    email,
    domain: record.domain,
    university: {
      id: record.university.id,
      slug: record.university.slug,
      name: record.university.name,
      isActive: record.university.isActive,
      isPlatform: record.university.isPlatform,
    },
  };
}

export async function assertUniversityEmailBelongsTo(
  email: string,
  universityId: string,
): Promise<void> {
  const resolved = await resolveUniversityByEmail(email);
  if (resolved.university.id !== universityId) {
    throw badRequest('The university email belongs to a different university');
  }
}

export function isLoginEmailAllowed(input: {
  type: 'UNIVERSITY' | 'PERSONAL';
  verifiedAt: Date | null;
  loginEnabled: boolean;
  isAlumni: boolean;
}): boolean {
  if (!input.verifiedAt) return false;
  if (input.type === 'UNIVERSITY') return true;
  return input.loginEnabled && input.isAlumni;
}
