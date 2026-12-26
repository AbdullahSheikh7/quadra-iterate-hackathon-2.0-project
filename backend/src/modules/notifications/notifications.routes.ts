import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service.js';

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);

notificationsRouter.get('/', async (req, res) => {
  res.status(200).json(await listNotifications(req.auth!, pageQuery(req)));
});

notificationsRouter.post('/read-all', writeLimiter, async (req, res) => {
  await markAllNotificationsRead(req.auth!);
  res.status(204).send();
});

notificationsRouter.post('/:id/read', writeLimiter, async (req, res) => {
  await markNotificationRead(req.auth!, req.params.id as string);
  res.status(204).send();
});
