import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { validate } from '../../middleware/validate.js';
import { authLimiter, writeLimiter } from '../../middleware/security.js';
import {
  changePasswordHandler,
  csrfHandler,
  disableMfaHandler,
  forgotPasswordHandler,
  loginHandler,
  logoutAllHandler,
  logoutHandler,
  meHandler,
  mfaLoginHandler,
  refreshHandler,
  registerHandler,
  resendVerificationHandler,
  resetPasswordHandler,
  revokeSessionHandler,
  sessionsHandler,
  setupMfaHandler,
  verifyEmailHandler,
  verifyMfaSetupHandler,
} from './auth.controller.js';
import {
  changePasswordSchema,
  disableMfaSchema,
  forgotPasswordSchema,
  loginSchema,
  mfaCodeSchema,
  mfaLoginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  sessionIdParamsSchema,
  verifyEmailSchema,
} from './auth.schemas.js';

export const authRouter = Router();

authRouter.get('/csrf', csrfHandler);
authRouter.post('/register', authLimiter, validate({ body: registerSchema }), registerHandler);
authRouter.post(
  '/verify-email',
  authLimiter,
  validate({ body: verifyEmailSchema }),
  verifyEmailHandler,
);
authRouter.post(
  '/resend-verification',
  authLimiter,
  validate({ body: resendVerificationSchema }),
  resendVerificationHandler,
);
authRouter.post('/login', authLimiter, validate({ body: loginSchema }), loginHandler);
authRouter.post('/mfa/login', authLimiter, validate({ body: mfaLoginSchema }), mfaLoginHandler);
authRouter.post('/refresh', csrfProtection, refreshHandler);
authRouter.post('/logout', csrfProtection, logoutHandler);
authRouter.post('/logout-all', authenticate, logoutAllHandler);
authRouter.post(
  '/forgot-password',
  authLimiter,
  validate({ body: forgotPasswordSchema }),
  forgotPasswordHandler,
);
authRouter.post(
  '/reset-password',
  authLimiter,
  validate({ body: resetPasswordSchema }),
  resetPasswordHandler,
);

authRouter.get('/me', authenticate, meHandler);
authRouter.post(
  '/change-password',
  authenticate,
  writeLimiter,
  validate({ body: changePasswordSchema }),
  changePasswordHandler,
);
authRouter.post('/mfa/setup', authenticate, writeLimiter, setupMfaHandler);
authRouter.post(
  '/mfa/verify',
  authenticate,
  writeLimiter,
  validate({ body: mfaCodeSchema }),
  verifyMfaSetupHandler,
);
authRouter.post(
  '/mfa/disable',
  authenticate,
  writeLimiter,
  validate({ body: disableMfaSchema }),
  disableMfaHandler,
);
authRouter.get('/sessions', authenticate, sessionsHandler);
authRouter.delete(
  '/sessions/:id',
  authenticate,
  writeLimiter,
  validate({ params: sessionIdParamsSchema }),
  revokeSessionHandler,
);
