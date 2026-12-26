import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env, isProduction } from './config/env.js';
import { prisma } from './db/prisma.js';
import { logger } from './lib/logger.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { requestId } from './middleware/request-id.js';
import {
  corsMiddleware,
  globalLimiter,
  helmetMiddleware,
  writeLimiter,
} from './middleware/security.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { metadataRouter } from './modules/metadata/metadata.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { groupsRouter } from './modules/groups/groups.routes.js';
import { feedRouter } from './modules/feed/feed.routes.js';
import { recommendationsRouter } from './modules/recommendations/recommendations.routes.js';
import { alumniRouter } from './modules/alumni/alumni.routes.js';
import { carpoolsRouter } from './modules/carpools/carpools.routes.js';
import { marketplaceRouter } from './modules/marketplace/marketplace.routes.js';
import { boostsRouter } from './modules/boosts/boosts.routes.js';
import { electionsRouter, societiesRouter } from './modules/societies/societies.routes.js';
import { hubRouter } from './modules/hub/hub.routes.js';
import { aiRouter } from './modules/ai/ai.routes.js';
import { adminRouter, reportsRouter } from './modules/admin/admin.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { buildOpenApiDocument } from './docs.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(requestId);
  app.use(helmetMiddleware);
  app.use(corsMiddleware);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));
  app.use(cookieParser());
  app.use(globalLimiter);

  app.use((req, res, next) => {
    const started = Date.now();
    res.on('finish', () => {
      logger.info(
        {
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl,
          status: res.statusCode,
          durationMs: Date.now() - started,
          userId: req.auth?.userId,
        },
        'request completed',
      );
    });
    next();
  });

  app.get('/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.status(200).json({
        status: 'ok',
        service: 'quadra-api',
        uptimeSeconds: Math.round(process.uptime()),
        database: 'up',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error({ err: error }, 'health check database failure');
      res.status(503).json({
        status: 'degraded',
        service: 'quadra-api',
        database: 'down',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'QUADRA API',
      version: '1.0.0',
      description: 'Lifetime university platform backend. Tenant-isolated per university.',
      playground: '/app',
      docs: env.DOCS_ENABLED ? '/api/v1/docs' : null,
      health: '/health',
    });
  });

  // Reference frontend for testing the API. Dependency-free, same-origin, and
  // safe to keep mounted in development; disable with DOCS_ENABLED=false if
  // the production deployment serves its own client.
  if (env.DOCS_ENABLED) {
    const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend');
    app.use('/app', express.static(frontendDir, { index: 'index.html', maxAge: 0 }));
    app.get('/app', (_req, res) => res.redirect('/app/'));
  }

  const api = express.Router();
  api.use('/auth', authRouter);
  api.use('/metadata', metadataRouter);
  api.use('/users', usersRouter);
  api.use('/groups', groupsRouter);
  api.use('/feed', feedRouter);
  api.use('/recommendations', recommendationsRouter);
  api.use('/alumni', alumniRouter);
  api.use('/carpools', carpoolsRouter);
  api.use('/marketplace', marketplaceRouter);
  api.use('/boosts', boostsRouter);
  api.use('/societies', societiesRouter);
  api.use('/elections', electionsRouter);
  api.use('/hub', hubRouter);
  api.use('/ai', aiRouter);
  api.use('/notifications', notificationsRouter);
  api.use('/reports', reportsRouter);
  api.use('/admin', writeLimiter, adminRouter);

  api.get('/docs', (_req, res) => {
    if (!env.DOCS_ENABLED) {
      res.status(404).json({ error: 'Documentation is disabled' });
      return;
    }
    res.status(200).json(buildOpenApiDocument());
  });

  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);

  if (isProduction) {
    logger.info('production mode: ensure TLS is terminated by a trusted reverse proxy');
  }

  return app;
}
