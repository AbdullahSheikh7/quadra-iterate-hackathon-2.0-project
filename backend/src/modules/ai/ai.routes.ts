import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { aiLimiter } from '../../middleware/security.js';
import { validate } from '../../middleware/validate.js';
import {
  assertAiConfigured,
  campusAssistant,
  careerGuidance,
  generateBio,
  studyPlan,
  summarizeText,
} from './ai.service.js';
import {
  askSchema,
  bioSchema,
  careerSchema,
  studyPlanSchema,
  summarizeSchema,
} from './ai.schemas.js';

export const aiRouter = Router();
aiRouter.use(authenticate, aiLimiter, (_req, _res, next) => {
  try {
    assertAiConfigured();
    next();
  } catch (error) {
    next(error);
  }
});

aiRouter.post('/career', validate({ body: careerSchema }), async (req, res) => {
  res.status(200).json({ result: await careerGuidance(req.auth!, req.body) });
});

aiRouter.post('/bio', validate({ body: bioSchema }), async (req, res) => {
  res.status(200).json({ result: await generateBio(req.auth!, req.body) });
});

aiRouter.post('/study-plan', validate({ body: studyPlanSchema }), async (req, res) => {
  res.status(200).json({ result: await studyPlan(req.auth!, req.body) });
});

aiRouter.post('/summarize', validate({ body: summarizeSchema }), async (req, res) => {
  res.status(200).json({ result: await summarizeText(req.auth!, req.body.text) });
});

aiRouter.post('/ask', validate({ body: askSchema }), async (req, res) => {
  res.status(200).json({ result: await campusAssistant(req.auth!, req.body.question) });
});
