import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  getPreferences,
  getRecommendations,
  getTrending,
  submitFeedback,
  updatePreferences,
} from './recommendations.service.js';
import {
  feedbackSchema,
  preferenceSchema,
  recommendationQuerySchema,
  trendingQuerySchema,
} from './recommendations.schemas.js';

export const recommendationsRouter = Router();
recommendationsRouter.use(authenticate);

recommendationsRouter.get('/', validate({ query: recommendationQuerySchema }), async (req, res) => {
  const page = pageQuery(req, 12, 40);
  res.status(200).json({
    ...(await getRecommendations(req.auth!, {
      ...page,
      kind: req.query.kind as 'POST' | 'REEL' | undefined,
      refresh: req.query.refresh as unknown as boolean,
    })),
    personalization: await getPreferences(req.auth!),
  });
});

recommendationsRouter.get(
  '/trending',
  validate({ query: trendingQuerySchema }),
  async (req, res) => {
    const page = pageQuery(req, 12, 40);
    res.status(200).json(
      await getTrending(req.auth!, {
        ...page,
        kind: req.query.kind as 'POST' | 'REEL' | undefined,
      }),
    );
  },
);

recommendationsRouter.get('/preferences', async (req, res) => {
  res.status(200).json({ preferences: await getPreferences(req.auth!) });
});

recommendationsRouter.put(
  '/preferences',
  writeLimiter,
  validate({ body: preferenceSchema }),
  async (req, res) => {
    res.status(200).json({ preferences: await updatePreferences(req.auth!, req.body) });
  },
);

recommendationsRouter.post(
  '/feedback',
  writeLimiter,
  validate({ body: feedbackSchema }),
  async (req, res) => {
    res.status(200).json(await submitFeedback(req.auth!, req.body.postId, req.body.action));
  },
);
