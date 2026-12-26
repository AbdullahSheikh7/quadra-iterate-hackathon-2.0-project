import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  addCandidate,
  castVote,
  createAnnouncement,
  createElection,
  createEvent,
  createSociety,
  getElection,
  getReceiptStatus,
  getSociety,
  joinSociety,
  leaveSociety,
  listElections,
  listSocieties,
  rsvpEvent,
  setElectionStatus,
} from './societies.service.js';
import {
  announcementSchema,
  candidateSchema,
  createElectionSchema,
  createSocietySchema,
  electionIdParamsSchema,
  electionQuerySchema,
  electionStatusSchema,
  eventIdParamsSchema,
  eventSchema,
  rsvpSchema,
  societyIdParamsSchema,
  societyQuerySchema,
  voteSchema,
} from './societies.schemas.js';

export const societiesRouter = Router();
societiesRouter.use(authenticate);

societiesRouter.get('/', validate({ query: societyQuerySchema }), async (req, res) => {
  res
    .status(200)
    .json(
      await listSocieties(req.auth!, { ...pageQuery(req), q: req.query.q as string | undefined }),
    );
});

societiesRouter.post(
  '/',
  writeLimiter,
  validate({ body: createSocietySchema }),
  async (req, res) => {
    res.status(201).json({ society: await createSociety(req.auth!, req.body) });
  },
);

societiesRouter.get('/:id', validate({ params: societyIdParamsSchema }), async (req, res) => {
  res.status(200).json({ society: await getSociety(req.auth!, req.params.id as string) });
});

societiesRouter.post(
  '/:id/join',
  writeLimiter,
  validate({ params: societyIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await joinSociety(req.auth!, req.params.id as string));
  },
);

societiesRouter.post(
  '/:id/leave',
  writeLimiter,
  validate({ params: societyIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await leaveSociety(req.auth!, req.params.id as string));
  },
);

societiesRouter.post(
  '/:id/announcements',
  writeLimiter,
  validate({ params: societyIdParamsSchema, body: announcementSchema }),
  async (req, res) => {
    res.status(201).json({
      announcement: await createAnnouncement(req.auth!, req.params.id as string, req.body),
    });
  },
);

societiesRouter.post(
  '/:id/events',
  writeLimiter,
  validate({ params: societyIdParamsSchema, body: eventSchema }),
  async (req, res) => {
    res
      .status(201)
      .json({ event: await createEvent(req.auth!, req.params.id as string, req.body) });
  },
);

societiesRouter.post(
  '/:id/events/:eventId/rsvp',
  writeLimiter,
  validate({ params: eventIdParamsSchema, body: rsvpSchema }),
  async (req, res) => {
    res
      .status(200)
      .json(
        await rsvpEvent(
          req.auth!,
          req.params.id as string,
          req.params.eventId as string,
          req.body.status,
        ),
      );
  },
);

/* ------------------------------- elections ------------------------------- */

export const electionsRouter = Router();
electionsRouter.use(authenticate);

electionsRouter.get('/', validate({ query: electionQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listElections(req.auth!, {
      ...pageQuery(req),
      status: req.query.status as 'DRAFT' | 'OPEN' | 'CLOSED' | 'PUBLISHED' | undefined,
      societyId: req.query.societyId as string | undefined,
    }),
  );
});

electionsRouter.post(
  '/',
  writeLimiter,
  validate({ body: createElectionSchema }),
  async (req, res) => {
    res.status(201).json({ election: await createElection(req.auth!, req.body) });
  },
);

electionsRouter.get('/:id', validate({ params: electionIdParamsSchema }), async (req, res) => {
  res.status(200).json({ election: await getElection(req.auth!, req.params.id as string) });
});

electionsRouter.post(
  '/:id/candidates',
  writeLimiter,
  validate({ params: electionIdParamsSchema, body: candidateSchema }),
  async (req, res) => {
    res
      .status(201)
      .json({ candidate: await addCandidate(req.auth!, req.params.id as string, req.body) });
  },
);

electionsRouter.post(
  '/:id/status',
  writeLimiter,
  validate({ params: electionIdParamsSchema, body: electionStatusSchema }),
  async (req, res) => {
    res.status(200).json({
      election: await setElectionStatus(req.auth!, req.params.id as string, req.body.status),
    });
  },
);

electionsRouter.post(
  '/:id/vote',
  writeLimiter,
  validate({ params: electionIdParamsSchema, body: voteSchema }),
  async (req, res) => {
    res.status(201).json(await castVote(req.auth!, req.params.id as string, req.body.candidateId));
  },
);

electionsRouter.get(
  '/:id/receipt',
  validate({ params: electionIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await getReceiptStatus(req.auth!, req.params.id as string));
  },
);
