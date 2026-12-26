import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  bookRide,
  cancelBooking,
  createRide,
  getRide,
  listRides,
  myCarpools,
} from './carpools.service.js';
import {
  bookRideSchema,
  cancelBookingSchema,
  carpoolQuerySchema,
  createRideSchema,
  rideIdParamsSchema,
} from './carpools.schemas.js';

export const carpoolsRouter = Router();
carpoolsRouter.use(authenticate);

carpoolsRouter.get('/', validate({ query: carpoolQuerySchema }), async (req, res) => {
  res.status(200).json(
    await listRides(req.auth!, {
      ...pageQuery(req),
      femaleOnly: req.query.femaleOnly as unknown as boolean,
      sameBatch: req.query.sameBatch as unknown as boolean,
      daily: req.query.daily as unknown as boolean,
      todayOnly: req.query.todayOnly as unknown as boolean,
      q: req.query.q as string | undefined,
    }),
  );
});

carpoolsRouter.get('/mine', async (req, res) => {
  res.status(200).json(await myCarpools(req.auth!));
});

carpoolsRouter.post('/', writeLimiter, validate({ body: createRideSchema }), async (req, res) => {
  res.status(201).json({ ride: await createRide(req.auth!, req.body) });
});

carpoolsRouter.get('/:id', validate({ params: rideIdParamsSchema }), async (req, res) => {
  res.status(200).json({ ride: await getRide(req.auth!, req.params.id as string) });
});

carpoolsRouter.post(
  '/:id/book',
  writeLimiter,
  validate({ params: rideIdParamsSchema, body: bookRideSchema }),
  async (req, res) => {
    res.status(201).json(await bookRide(req.auth!, req.params.id as string, req.body.seats));
  },
);

carpoolsRouter.post(
  '/:id/cancel',
  writeLimiter,
  validate({ params: rideIdParamsSchema, body: cancelBookingSchema }),
  async (req, res) => {
    res
      .status(200)
      .json(await cancelBooking(req.auth!, req.params.id as string, req.body.bookingId));
  },
);
