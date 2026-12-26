import type { NextFunction, Request, Response } from 'express';
import type { ZodError } from 'zod';

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly detail: string;
  readonly errors?: Array<{ path: string; message: string }>;
  readonly expose: boolean;

  constructor(
    status: number,
    code: string,
    detail: string,
    options?: {
      errors?: Array<{ path: string; message: string }>;
      expose?: boolean;
      cause?: unknown;
    },
  ) {
    super(detail, { cause: options?.cause });
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.errors = options?.errors;
    this.expose = options?.expose ?? status < 500;
  }
}

export const badRequest = (
  detail = 'Bad request',
  errors?: Array<{ path: string; message: string }>,
) => new AppError(400, 'BAD_REQUEST', detail, { errors });

export const unauthorized = (detail = 'Authentication required') =>
  new AppError(401, 'UNAUTHORIZED', detail);

export const forbidden = (detail = 'You do not have permission to do that') =>
  new AppError(403, 'FORBIDDEN', detail);

export const notFound = (detail = 'Resource not found') => new AppError(404, 'NOT_FOUND', detail);

export const conflict = (detail = 'Resource conflict', code = 'CONFLICT') =>
  new AppError(409, code, detail);

export const unprocessable = (
  detail = 'Validation failed',
  errors?: Array<{ path: string; message: string }>,
) => new AppError(422, 'VALIDATION_ERROR', detail, { errors });

export const tooManyRequests = (detail = 'Too many requests') =>
  new AppError(429, 'RATE_LIMITED', detail);

export const serviceUnavailable = (detail = 'Service unavailable') =>
  new AppError(503, 'SERVICE_UNAVAILABLE', detail);

export function zodToErrors(error: ZodError): Array<{ path: string; message: string }> {
  return error.issues.map((issue) => ({
    path: issue.path.join('.') || 'request',
    message: issue.message,
  }));
}

export function asyncHandler<T extends Request>(
  handler: (req: T, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as T, res, next)).catch(next);
  };
}
