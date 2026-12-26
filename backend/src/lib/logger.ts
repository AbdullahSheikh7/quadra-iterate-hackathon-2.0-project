import pino from 'pino';
import { env } from '../config/env.js';

export const logger = pino({
  level: env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      'password',
      'passwordHash',
      'token',
      'accessToken',
      'refreshToken',
      'csrfToken',
      'mfaSecret',
      'mfaSecretEncrypted',
      'apiKey',
      'GEMINI_API_KEY',
    ],
    censor: '[REDACTED]',
  },
  base: { service: 'quadra-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
});
