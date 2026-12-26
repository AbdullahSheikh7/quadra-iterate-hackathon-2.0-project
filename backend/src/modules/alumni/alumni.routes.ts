import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { validate } from '../../middleware/validate.js';
import { getLifetimeCard, searchAlumni } from './alumni.service.js';

const querySchema = z
  .object({
    limit: z.string().optional(),
    cursor: z.string().uuid().optional(),
    batchYear: z.coerce.number().int().min(1950).max(2100).optional(),
    departmentCode: z.string().trim().max(20).optional(),
    sectionName: z.string().trim().max(20).optional(),
    q: z.string().trim().max(120).optional(),
    alumniOnly: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
  })
  .strict();

const paramsSchema = z.object({ id: z.string().uuid() }).strict();

export const alumniRouter = Router();
alumniRouter.use(authenticate);

alumniRouter.get('/', validate({ query: querySchema }), async (req, res) => {
  const page = pageQuery(req);
  res.status(200).json(
    await searchAlumni(req.auth!, {
      ...page,
      batchYear: req.query.batchYear as number | undefined,
      departmentCode: req.query.departmentCode as string | undefined,
      sectionName: req.query.sectionName as string | undefined,
      q: req.query.q as string | undefined,
      alumniOnly: req.query.alumniOnly as unknown as boolean,
    }),
  );
});

alumniRouter.get('/:id', validate({ params: paramsSchema }), async (req, res) => {
  res.status(200).json({ profile: await getLifetimeCard(req.auth!, req.params.id as string) });
});
