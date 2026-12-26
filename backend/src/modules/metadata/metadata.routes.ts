import { Router } from 'express';
import { prisma } from '../../db/prisma.js';
import { authenticate } from '../../middleware/auth.js';

export const metadataRouter = Router();

metadataRouter.get('/universities', async (_req, res) => {
  const universities = await prisma.university.findMany({
    where: { isActive: true, isPlatform: false },
    orderBy: { name: 'asc' },
    select: { id: true, slug: true, name: true, shortName: true },
  });
  res.status(200).json({ universities });
});

metadataRouter.get('/interests', async (_req, res) => {
  const interests = await prisma.interest.findMany({ orderBy: { label: 'asc' } });
  res.status(200).json({ interests });
});

metadataRouter.get('/cohorts', authenticate, async (req, res) => {
  const universityId = req.auth!.universityId;
  const [university, campuses, departments, batches, sections] = await Promise.all([
    prisma.university.findUnique({
      where: { id: universityId },
      select: { id: true, slug: true, name: true, shortName: true, isPlatform: true },
    }),
    prisma.campus.findMany({ where: { universityId }, orderBy: { name: 'asc' } }),
    prisma.department.findMany({ where: { universityId }, orderBy: { code: 'asc' } }),
    prisma.batch.findMany({ where: { universityId }, orderBy: { year: 'desc' } }),
    prisma.section.findMany({
      where: { universityId },
      orderBy: [{ batchId: 'asc' }, { name: 'asc' }],
      include: {
        department: { select: { code: true, name: true } },
        batch: { select: { year: true } },
      },
    }),
  ]);
  res.status(200).json({ university, campuses, departments, batches, sections });
});
