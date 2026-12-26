import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  getHierarchy,
  getMembers,
  getMessages,
  getMyGroups,
  joinGroup,
  markRead,
  sendMessage,
} from './groups.service.js';
import { groupIdParamsSchema, markReadSchema, sendMessageSchema } from './groups.schemas.js';

export const groupsRouter = Router();
groupsRouter.use(authenticate);

groupsRouter.get('/mine', async (req, res) => {
  res.status(200).json({ groups: await getMyGroups(req.auth!) });
});

groupsRouter.get('/hierarchy', async (req, res) => {
  res.status(200).json(await getHierarchy(req.auth!));
});

groupsRouter.get('/:id/messages', validate({ params: groupIdParamsSchema }), async (req, res) => {
  res.status(200).json(await getMessages(req.auth!, req.params.id as string, pageQuery(req)));
});

groupsRouter.post(
  '/:id/messages',
  writeLimiter,
  validate({ params: groupIdParamsSchema, body: sendMessageSchema }),
  async (req, res) => {
    res
      .status(201)
      .json({ message: await sendMessage(req.auth!, req.params.id as string, req.body) });
  },
);

groupsRouter.post(
  '/:id/read',
  writeLimiter,
  validate({ params: groupIdParamsSchema, body: markReadSchema }),
  async (req, res) => {
    await markRead(req.auth!, req.params.id as string, req.body.messageId);
    res.status(204).send();
  },
);

groupsRouter.post(
  '/:id/join',
  writeLimiter,
  validate({ params: groupIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await joinGroup(req.auth!, req.params.id as string));
  },
);

groupsRouter.get('/:id/members', validate({ params: groupIdParamsSchema }), async (req, res) => {
  res.status(200).json({ members: await getMembers(req.auth!, req.params.id as string) });
});
