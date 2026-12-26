import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  addEmailDomain,
  assignRole,
  listAuditLogs,
  listEmailDomains,
  listFlags,
  listUsers,
  reportContent,
  resolveFlag,
  setUserStatus,
  universityStats,
  verifyEmailDomain,
} from './admin.service.js';
import {
  auditQuerySchema,
  domainIdParamsSchema,
  domainSchema,
  flagIdParamsSchema,
  flagQuerySchema,
  reportSchema,
  resolveFlagSchema,
  roleSchema,
  userIdParamsSchema,
  userQuerySchema,
  userStatusSchema,
} from './admin.schemas.js';

export const reportsRouter = Router();
reportsRouter.use(authenticate);

reportsRouter.post('/', writeLimiter, validate({ body: reportSchema }), async (req, res) => {
  res.status(201).json(await reportContent(req.auth!, req.body));
});

reportsRouter.get('/flags', validate({ query: flagQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listFlags(req.auth!, {
      ...pageQuery(req),
      status: req.query.status as 'OPEN' | 'REVIEWING' | 'RESOLVED' | 'DISMISSED' | undefined,
      contentType: req.query.contentType as string | undefined,
    }),
  );
});

reportsRouter.patch(
  '/flags/:id',
  writeLimiter,
  validate({ params: flagIdParamsSchema, body: resolveFlagSchema }),
  async (req, res) => {
    res.status(200).json({ flag: await resolveFlag(req.auth!, req.params.id as string, req.body) });
  },
);

export const adminRouter = Router();
adminRouter.use(authenticate);

adminRouter.get('/stats', async (req, res) => {
  res.status(200).json({ stats: await universityStats(req.auth!) });
});

adminRouter.get('/audit', validate({ query: auditQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listAuditLogs(req.auth!, {
      ...pageQuery(req),
      action: req.query.action as string | undefined,
    }),
  );
});

adminRouter.get('/users', validate({ query: userQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listUsers(req.auth!, {
      ...pageQuery(req),
      status: req.query.status as 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED' | undefined,
      q: req.query.q as string | undefined,
      role: req.query.role as string | undefined,
    }),
  );
});

adminRouter.patch(
  '/users/:id/status',
  writeLimiter,
  validate({ params: userIdParamsSchema, body: userStatusSchema }),
  async (req, res) => {
    res
      .status(200)
      .json(
        await setUserStatus(req.auth!, req.params.id as string, req.body.status, req.body.reason),
      );
  },
);

adminRouter.post(
  '/users/:id/roles',
  writeLimiter,
  validate({ params: userIdParamsSchema, body: roleSchema }),
  async (req, res) => {
    res
      .status(200)
      .json(
        await assignRole(req.auth!, req.params.id as string, req.body.roleKey, req.body.action),
      );
  },
);

adminRouter.get('/domains', async (req, res) => {
  res.status(200).json({ domains: await listEmailDomains(req.auth!) });
});

adminRouter.post('/domains', writeLimiter, validate({ body: domainSchema }), async (req, res) => {
  res.status(201).json({ domain: await addEmailDomain(req.auth!, req.body) });
});

adminRouter.post(
  '/domains/:id/verify',
  writeLimiter,
  validate({ params: domainIdParamsSchema }),
  async (req, res) => {
    res.status(200).json({ domain: await verifyEmailDomain(req.auth!, req.params.id as string) });
  },
);
