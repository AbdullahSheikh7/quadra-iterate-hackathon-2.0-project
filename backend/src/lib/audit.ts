import type { Request } from 'express';
import { prisma } from '../db/prisma.js';
import { logger } from './logger.js';

export interface AuditInput {
  req?: Request;
  universityId?: string | null;
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export function writeAudit(input: AuditInput): void {
  const request = input.req;
  prisma.auditLog
    .create({
      data: {
        universityId: input.universityId ?? request?.auth?.universityId ?? null,
        actorId: input.actorId ?? request?.auth?.userId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        ip: request?.ip,
        userAgent: request?.get('user-agent')?.slice(0, 500),
        requestId: request?.requestId,
        metadata: input.metadata ? (input.metadata as object) : undefined,
      },
    })
    .catch((error) =>
      logger.warn({ err: error, action: input.action }, 'failed to write audit log'),
    );
}
