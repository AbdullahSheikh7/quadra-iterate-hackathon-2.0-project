import { prisma } from '../db/prisma.js';
import type { AuthContext } from '../types/auth.js';

export interface ResolvedCohort {
  universityIdNumber: string | null;
  batchId: string | null;
  batchYear: number | null;
  departmentId: string | null;
  departmentCode: string | null;
  sectionId: string | null;
  sectionName: string | null;
}

export async function resolveCohort(auth: AuthContext): Promise<ResolvedCohort> {
  const user = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { universityIdNumber: true, universityId: true },
  });
  if (!user?.universityIdNumber) {
    return {
      universityIdNumber: null,
      batchId: null,
      batchYear: null,
      departmentId: null,
      departmentCode: null,
      sectionId: null,
      sectionName: null,
    };
  }
  const registry = await prisma.studentRegistryEntry.findUnique({
    where: {
      universityId_universityIdNumber: {
        universityId: user.universityId,
        universityIdNumber: user.universityIdNumber,
      },
    },
  });
  if (!registry) {
    return {
      universityIdNumber: user.universityIdNumber,
      batchId: null,
      batchYear: null,
      departmentId: null,
      departmentCode: null,
      sectionId: null,
      sectionName: null,
    };
  }
  const [batch, department] = await Promise.all([
    prisma.batch.findUnique({
      where: { universityId_year: { universityId: auth.universityId, year: registry.batchYear } },
    }),
    prisma.department.findUnique({
      where: {
        universityId_code: { universityId: auth.universityId, code: registry.departmentCode },
      },
    }),
  ]);
  const section =
    batch && department
      ? await prisma.section.findUnique({
          where: {
            universityId_departmentId_batchId_name: {
              universityId: auth.universityId,
              departmentId: department.id,
              batchId: batch.id,
              name: registry.sectionName,
            },
          },
        })
      : null;
  return {
    universityIdNumber: user.universityIdNumber,
    batchId: batch?.id ?? null,
    batchYear: registry.batchYear,
    departmentId: department?.id ?? null,
    departmentCode: registry.departmentCode,
    sectionId: section?.id ?? null,
    sectionName: registry.sectionName,
  };
}
