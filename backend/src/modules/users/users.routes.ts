import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  addPersonalEmail,
  deleteMyAccount,
  exportMyData,
  getInterests,
  getPublicProfile,
  setInterests,
  updatePrivacy,
  updateProfile,
  verifyPersonalEmail,
} from './users.service.js';
import {
  personalEmailSchema,
  setInterestsSchema,
  updatePrivacySchema,
  updateProfileSchema,
  userIdParamsSchema,
  verifyPersonalEmailSchema,
} from './users.schemas.js';

export const usersRouter = Router();
usersRouter.use(authenticate);

usersRouter.patch(
  '/me/profile',
  writeLimiter,
  validate({ body: updateProfileSchema }),
  async (req, res) => {
    res.status(200).json({ profile: await updateProfile(req.auth!, req.body) });
  },
);

usersRouter.patch(
  '/me/privacy',
  writeLimiter,
  validate({ body: updatePrivacySchema }),
  async (req, res) => {
    res.status(200).json({ privacy: await updatePrivacy(req.auth!, req.body) });
  },
);

usersRouter.get('/me/interests', async (req, res) => {
  res.status(200).json({ interests: await getInterests(req.auth!) });
});

usersRouter.put(
  '/me/interests',
  writeLimiter,
  validate({ body: setInterestsSchema }),
  async (req, res) => {
    res.status(200).json({ interests: await setInterests(req.auth!, req.body.interestKeys) });
  },
);

usersRouter.get('/me/export', async (req, res) => {
  res.status(200).json(await exportMyData(req.auth!));
});

usersRouter.delete('/me', writeLimiter, async (req, res) => {
  await deleteMyAccount(req.auth!);
  res.status(204).send();
});

usersRouter.post(
  '/me/emails/personal',
  writeLimiter,
  validate({ body: personalEmailSchema }),
  async (req, res) => {
    res.status(202).json(await addPersonalEmail(req.auth!, req.body.email));
  },
);

usersRouter.post(
  '/me/emails/verify',
  writeLimiter,
  validate({ body: verifyPersonalEmailSchema }),
  async (req, res) => {
    res.status(200).json(await verifyPersonalEmail(req.auth!, req.body.token));
  },
);

usersRouter.get('/:id', validate({ params: userIdParamsSchema }), async (req, res) => {
  res.status(200).json({ user: await getPublicProfile(req.auth!, req.params.id as string) });
});
