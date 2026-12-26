import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  applyToStartup,
  createListing,
  createStartup,
  getListing,
  getStartup,
  listListings,
  listMyApplications,
  listStartups,
  markListingSold,
  removeListing,
  supportStartup,
  updateListing,
} from './marketplace.service.js';
import {
  createListingSchema,
  createStartupSchema,
  listingIdParamsSchema,
  listingQuerySchema,
  startupApplicationSchema,
  startupIdParamsSchema,
  startupQuerySchema,
  updateListingSchema,
} from './marketplace.schemas.js';

export const marketplaceRouter = Router();
marketplaceRouter.use(authenticate);

marketplaceRouter.get('/listings', validate({ query: listingQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listListings(req.auth!, {
      ...pageQuery(req),
      category: req.query.category as string | undefined,
      condition: req.query.condition as 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR' | undefined,
      minPriceCents: req.query.minPriceCents as number | undefined,
      maxPriceCents: req.query.maxPriceCents as number | undefined,
      q: req.query.q as string | undefined,
      sellerId: req.query.sellerId as string | undefined,
      includeSold: req.query.includeSold as unknown as boolean,
    }),
  );
});

marketplaceRouter.post(
  '/listings',
  writeLimiter,
  validate({ body: createListingSchema }),
  async (req, res) => {
    res.status(201).json({ listing: await createListing(req.auth!, req.body) });
  },
);

marketplaceRouter.get(
  '/listings/:id',
  validate({ params: listingIdParamsSchema }),
  async (req, res) => {
    res.status(200).json({ listing: await getListing(req.auth!, req.params.id as string) });
  },
);

marketplaceRouter.patch(
  '/listings/:id',
  writeLimiter,
  validate({ params: listingIdParamsSchema, body: updateListingSchema }),
  async (req, res) => {
    res
      .status(200)
      .json({ listing: await updateListing(req.auth!, req.params.id as string, req.body) });
  },
);

marketplaceRouter.post(
  '/listings/:id/sold',
  writeLimiter,
  validate({ params: listingIdParamsSchema }),
  async (req, res) => {
    await markListingSold(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

marketplaceRouter.delete(
  '/listings/:id',
  writeLimiter,
  validate({ params: listingIdParamsSchema }),
  async (req, res) => {
    await removeListing(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

marketplaceRouter.get('/startups', validate({ query: startupQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listStartups(req.auth!, {
      ...pageQuery(req),
      q: req.query.q as string | undefined,
      skill: req.query.skill as string | undefined,
      founderId: req.query.founderId as string | undefined,
    }),
  );
});

marketplaceRouter.get('/startups/mine/applications', async (req, res) => {
  res.status(200).json({ applications: await listMyApplications(req.auth!) });
});

marketplaceRouter.post(
  '/startups',
  writeLimiter,
  validate({ body: createStartupSchema }),
  async (req, res) => {
    res.status(201).json({ startup: await createStartup(req.auth!, req.body) });
  },
);

marketplaceRouter.get(
  '/startups/:id',
  validate({ params: startupIdParamsSchema }),
  async (req, res) => {
    res.status(200).json({ startup: await getStartup(req.auth!, req.params.id as string) });
  },
);

marketplaceRouter.post(
  '/startups/:id/apply',
  writeLimiter,
  validate({ params: startupIdParamsSchema, body: startupApplicationSchema }),
  async (req, res) => {
    res.status(201).json(await applyToStartup(req.auth!, req.params.id as string, req.body));
  },
);

marketplaceRouter.post(
  '/startups/:id/support',
  writeLimiter,
  validate({ params: startupIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await supportStartup(req.auth!, req.params.id as string));
  },
);
