import type { Request } from 'express';

export interface PageQuery {
  limit: number;
  cursor?: string;
}

export function pageQuery(req: Request, defaultLimit = 20, maxLimit = 50): PageQuery {
  const rawLimit = Array.isArray(req.query.limit) ? req.query.limit[0] : req.query.limit;
  const rawCursor = Array.isArray(req.query.cursor) ? req.query.cursor[0] : req.query.cursor;
  const parsed = Number(rawLimit);
  const limit = Number.isFinite(parsed)
    ? Math.min(Math.max(Math.trunc(parsed), 1), maxLimit)
    : defaultLimit;
  return {
    limit,
    cursor: typeof rawCursor === 'string' && rawCursor.length > 0 ? rawCursor : undefined,
  };
}

export function pageResult<T extends { id: string }>(items: T[], limit: number) {
  const nextCursor = items.length === limit ? items[items.length - 1]?.id : undefined;
  return { items, nextCursor, hasMore: Boolean(nextCursor) };
}
