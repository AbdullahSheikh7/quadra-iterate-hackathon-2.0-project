import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  applyToLab,
  createLab,
  createNotice,
  deleteNotice,
  hubOverview,
  listLabs,
  listMyLabApplications,
  listNotices,
} from './hub.service.js';
import {
  createLabSchema,
  createNoticeSchema,
  labApplicationSchema,
  labIdParamsSchema,
  labQuerySchema,
  noticeIdParamsSchema,
  noticeQuerySchema,
} from './hub.schemas.js';

export const hubRouter = Router();
hubRouter.use(authenticate);

hubRouter.get('/overview', async (req, res) => {
  res.status(200).json(await hubOverview(req.auth!));
});

hubRouter.get('/notices', validate({ query: noticeQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listNotices(req.auth!, {
      ...pageQuery(req),
      category: req.query.category as 'EXAM' | 'SCHOLARSHIP' | 'HACKATHON' | 'GENERAL' | undefined,
      q: req.query.q as string | undefined,
    }),
  );
});

hubRouter.post(
  '/notices',
  writeLimiter,
  validate({ body: createNoticeSchema }),
  async (req, res) => {
    res.status(201).json({ notice: await createNotice(req.auth!, req.body) });
  },
);

hubRouter.delete(
  '/notices/:id',
  writeLimiter,
  validate({ params: noticeIdParamsSchema }),
  async (req, res) => {
    await deleteNotice(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

hubRouter.get('/labs', validate({ query: labQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listLabs(req.auth!, {
      ...pageQuery(req),
      departmentId: req.query.departmentId as string | undefined,
      status: req.query.status as 'OPEN' | 'CLOSED' | undefined,
      q: req.query.q as string | undefined,
    }),
  );
});

hubRouter.post('/labs', writeLimiter, validate({ body: createLabSchema }), async (req, res) => {
  res.status(201).json({ lab: await createLab(req.auth!, req.body) });
});

hubRouter.post(
  '/labs/:id/apply',
  writeLimiter,
  validate({ params: labIdParamsSchema, body: labApplicationSchema }),
  async (req, res) => {
    res.status(201).json(await applyToLab(req.auth!, req.params.id as string, req.body.message));
  },
);

hubRouter.get('/labs/mine/applications', async (req, res) => {
  res.status(200).json({ applications: await listMyLabApplications(req.auth!) });
});
