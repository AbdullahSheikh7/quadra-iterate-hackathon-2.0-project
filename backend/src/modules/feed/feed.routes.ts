import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { pageQuery } from '../../lib/pagination.js';
import { writeLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  addComment,
  createPost,
  deleteComment,
  deletePost,
  getComments,
  getFeed,
  getPost,
  reactToPost,
  toggleBookmark,
} from './feed.service.js';
import {
  commentIdParamsSchema,
  commentSchema,
  createPostSchema,
  feedQuerySchema,
  postIdParamsSchema,
  reactionSchema,
  reelsQuerySchema,
} from './feed.schemas.js';

export const feedRouter = Router();
feedRouter.use(authenticate);

feedRouter.get('/', validate({ query: feedQuerySchema }), async (req, res) => {
  res.status(200).json(await getFeed(req.auth!, { ...req.query, ...pageQuery(req) }));
});

feedRouter.get('/reels', validate({ query: reelsQuerySchema }), async (req, res) => {
  const page = pageQuery(req);
  res
    .status(200)
    .json(await getFeed(req.auth!, { ...page, limit: Math.min(page.limit, 20), kind: 'REEL' }));
});

feedRouter.post('/', writeLimiter, validate({ body: createPostSchema }), async (req, res) => {
  res.status(201).json({ post: await createPost(req.auth!, req.body) });
});

feedRouter.get('/:id', validate({ params: postIdParamsSchema }), async (req, res) => {
  res.status(200).json({ post: await getPost(req.auth!, req.params.id as string) });
});

feedRouter.delete(
  '/:id',
  writeLimiter,
  validate({ params: postIdParamsSchema }),
  async (req, res) => {
    await deletePost(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

feedRouter.get('/:id/comments', validate({ params: postIdParamsSchema }), async (req, res) => {
  res.status(200).json(await getComments(req.auth!, req.params.id as string, pageQuery(req)));
});

feedRouter.post(
  '/:id/comments',
  writeLimiter,
  validate({ params: postIdParamsSchema, body: commentSchema }),
  async (req, res) => {
    res.status(201).json({
      comment: await addComment(
        req.auth!,
        req.params.id as string,
        req.body.body,
        req.body.parentId,
      ),
    });
  },
);

feedRouter.delete(
  '/comments/:id',
  writeLimiter,
  validate({ params: commentIdParamsSchema }),
  async (req, res) => {
    await deleteComment(req.auth!, req.params.id as string);
    res.status(204).send();
  },
);

feedRouter.post(
  '/:id/reactions',
  writeLimiter,
  validate({ params: postIdParamsSchema, body: reactionSchema }),
  async (req, res) => {
    res.status(200).json(await reactToPost(req.auth!, req.params.id as string, req.body.type));
  },
);

feedRouter.post(
  '/:id/bookmark',
  writeLimiter,
  validate({ params: postIdParamsSchema }),
  async (req, res) => {
    res.status(200).json(await toggleBookmark(req.auth!, req.params.id as string));
  },
);
