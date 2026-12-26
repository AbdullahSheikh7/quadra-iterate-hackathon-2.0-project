import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  cancelBoost,
  createBoost,
  listActiveBoosts,
  listMyBoosts,
  listPlans,
  recordBoostEvent,
} from './boosts.service.js';
import { boostEventSchema, boostIdParamsSchema, createBoostSchema } from './boosts.schemas.js';

export const boostsRouter = Router();
boostsRouter.use(authenticate);

boostsRouter.get('/plans', async (_req, res) => {
  res.status(200).json({ plans: listPlans() });
});

boostsRouter.get('/active', async (req, res) => {
  res.status(200).json({ boosts: await listActiveBoosts(req.auth!) });
});

boostsRouter.get('/mine', async (req, res) => {
  res.status(200).json(await listMyBoosts(req.auth!, pageQuery(req)));
});

boostsRouter.post('/', writeLimiter, validate({ body: createBoostSchema }), async (req, res) => {
  res.status(201).json({ boost: await createBoost(req.auth!, req.body) });
});

boostsRouter.post(
  '/:id/cancel',
  writeLimiter,
  validate({ params: boostIdParamsSchema }),
  async (req, res) => {
    await cancelBoost(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

boostsRouter.post(
  '/:id/events',
  writeLimiter,
  validate({ params: boostIdParamsSchema, body: boostEventSchema }),
  async (req, res) => {
    res
      .status(200)
      .json(await recordBoostEvent(req.auth!, req.params.id as string, req.body.event));
  },
);
