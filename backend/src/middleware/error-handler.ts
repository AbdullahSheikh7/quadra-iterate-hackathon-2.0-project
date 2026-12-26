import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, notFound, zodToErrors } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

interface PrismaLikeError {
  code?: string;
  name?: string;
  meta?: Record<string, unknown>;
}

function isPrismaLike(error: unknown): error is PrismaLikeError {
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as PrismaLikeError).code === 'string'
  );
}

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(notFound(`Route ${req.method} ${req.originalUrl} not found`));
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const requestId = req.requestId;

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let detail = 'An unexpected error occurred';
  let errors: Array<{ path: string; message: string }> | undefined;

  if (error instanceof AppError) {
    status = error.status;
    code = error.code;
    detail = error.detail;
    errors = error.errors;
  } else if (error instanceof ZodError) {
    status = 422;
    code = 'VALIDATION_ERROR';
    detail = 'Validation failed';
    errors = zodToErrors(error);
  } else if (isPrismaLike(error)) {
    if (error.code === 'P2002') {
      status = 409;
      code = 'UNIQUE_CONSTRAINT';
      detail = 'A record with those values already exists';
    } else if (error.code === 'P2025') {
      status = 404;
      code = 'NOT_FOUND';
      detail = 'Resource not found';
    } else if (error.code === 'P2003') {
      status = 409;
      code = 'RELATION_CONFLICT';
      detail = 'That operation conflicts with related records';
    }
  } else if (error instanceof SyntaxError && 'body' in error) {
    status = 400;
    code = 'INVALID_JSON';
    detail = 'Request body is not valid JSON';
  }

  if (status >= 500) {
    logger.error(
      {
        err: error,
        requestId,
        method: req.method,
        path: req.originalUrl,
        userId: req.auth?.userId,
      },
      'request failed',
    );
  } else {
    logger.warn(
      {
        requestId,
        method: req.method,
        path: req.originalUrl,
        status,
        code,
        userId: req.auth?.userId,
      },
      'request rejected',
    );
  }

  const body: Record<string, unknown> = {
    type: `https://quadra.app/errors/${code.toLowerCase()}`,
    title: code,
    status,
    code,
    detail,
    requestId,
  };
  if (errors) body.errors = errors;
  if (status >= 500 && process.env.NODE_ENV !== 'production' && error instanceof Error) {
    body.debug = error.message;
  }

  res.status(status).type('application/problem+json').json(body);
}
