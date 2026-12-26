import type { Request, Response } from 'express';
import { unauthorized } from '../../lib/errors.js';
import type { RequestMeta } from '../../types/auth.js';
import {
  changePassword,
  disableMfa,
  forgotPassword,
  getMe,
  listSessions,
  login,
  logout,
  logoutAll,
  refresh,
  register,
  resendVerification,
  resetPassword,
  revokeSession,
  setupMfa,
  verifyEmail,
  verifyMfaLogin,
  verifyMfaSetup,
} from './auth.service.js';
import { assertCsrf } from '../../middleware/csrf.js';
import {
  clearAuthCookies,
  getRefreshToken,
  setAuthCookies,
  setCsrfCookie,
} from '../../middleware/cookies.js';

function meta(req: Request): RequestMeta {
  return {
    ip: req.ip,
    userAgent: req.get('user-agent'),
    requestId: req.requestId,
  };
}

function authResponse(res: Response, result: Awaited<ReturnType<typeof login>>) {
  if ('mfaRequired' in result) {
    return res.status(200).json({
      mfaRequired: true,
      mfaToken: result.mfaToken,
      user: result.user,
    });
  }
  const csrfToken = setAuthCookies(res, result.refreshToken);
  return res.status(200).json({
    mfaRequired: false,
    accessToken: result.accessToken,
    csrfToken,
    sessionId: result.sessionId,
    user: result.user,
  });
}

export async function registerHandler(req: Request, res: Response) {
  const result = await register(req.body, meta(req));
  res.status(201).json({
    message: 'Check your university email to verify and activate your account.',
    ...result,
  });
}

export async function verifyEmailHandler(req: Request, res: Response) {
  const result = await verifyEmail(req.body.token, meta(req));
  const csrfToken = setAuthCookies(res, result.refreshToken);
  res.status(200).json({
    message: 'University email verified',
    accessToken: result.accessToken,
    csrfToken,
    sessionId: result.sessionId,
    user: result.user,
  });
}

export async function resendVerificationHandler(req: Request, res: Response) {
  const result = await resendVerification(req.body.email);
  res
    .status(202)
    .json({ message: 'If the address needs verification, a new email has been sent.', ...result });
}

export async function loginHandler(req: Request, res: Response) {
  const result = await login(req.body, meta(req));
  authResponse(res, result);
}

export async function refreshHandler(req: Request, res: Response) {
  assertCsrf(req);
  const token = getRefreshToken(req);
  if (!token) throw unauthorized('Refresh token is missing');
  const result = await refresh(token, meta(req));
  const csrfToken = setAuthCookies(res, result.refreshToken);
  res.status(200).json({
    accessToken: result.accessToken,
    csrfToken,
    sessionId: result.sessionId,
    user: result.user,
  });
}

export async function logoutHandler(req: Request, res: Response) {
  assertCsrf(req);
  await logout(getRefreshToken(req), req.auth?.userId);
  clearAuthCookies(res);
  res.status(204).send();
}

export async function logoutAllHandler(req: Request, res: Response) {
  await logoutAll(req.auth!.userId);
  clearAuthCookies(res);
  res.status(204).send();
}

export async function forgotPasswordHandler(req: Request, res: Response) {
  const result = await forgotPassword(req.body.email);
  res.status(202).json({
    message: 'If an account exists for that address, a password reset link has been sent.',
    ...result,
  });
}

export async function resetPasswordHandler(req: Request, res: Response) {
  await resetPassword(req.body.token, req.body.password);
  clearAuthCookies(res);
  res.status(200).json({ message: 'Password reset. Sign in with your new password.' });
}

export async function changePasswordHandler(req: Request, res: Response) {
  await changePassword(req.auth!.userId, req.body.currentPassword, req.body.newPassword);
  clearAuthCookies(res);
  res.status(204).send();
}

export async function meHandler(req: Request, res: Response) {
  res.status(200).json({ user: await getMe(req.auth!.userId) });
}

export async function csrfHandler(_req: Request, res: Response) {
  const token = setCsrfCookie(res);
  res.status(200).json({ csrfToken: token });
}

export async function setupMfaHandler(req: Request, res: Response) {
  const result = await setupMfa(req.auth!.userId);
  res.status(200).json({
    secret: result.secret,
    otpauthUrl: result.otpauthUrl,
    qrDataUrl: result.qrDataUrl,
    message: 'Scan the QR code, then verify a code to enable MFA.',
  });
}

export async function verifyMfaSetupHandler(req: Request, res: Response) {
  const result = await verifyMfaSetup(req.auth!.userId, req.body.code);
  res.status(200).json({
    message: 'MFA enabled. Store these recovery codes somewhere safe. They are shown only once.',
    recoveryCodes: result.recoveryCodes,
  });
}

export async function disableMfaHandler(req: Request, res: Response) {
  await disableMfa(req.auth!.userId, req.body.password, req.body.code);
  res.status(200).json({ message: 'MFA disabled' });
}

export async function mfaLoginHandler(req: Request, res: Response) {
  const result = await verifyMfaLogin(req.body.mfaToken, req.body.code, meta(req));
  const csrfToken = setAuthCookies(res, result.refreshToken);
  res.status(200).json({
    accessToken: result.accessToken,
    csrfToken,
    sessionId: result.sessionId,
    user: result.user,
  });
}

export async function sessionsHandler(req: Request, res: Response) {
  res.status(200).json({ sessions: await listSessions(req.auth!.userId) });
}

export async function revokeSessionHandler(req: Request, res: Response) {
  await revokeSession(req.auth!.userId, req.params.id as string);
  res.status(204).send();
}
