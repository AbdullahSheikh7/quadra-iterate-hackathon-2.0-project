import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodType } from 'zod';
import { unprocessable, zodToErrors } from '../lib/errors.js';

interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) req.params = schemas.params.parse(req.params) as Request['params'];
      if (schemas.query) {
        const parsed = schemas.query.parse(req.query);
        Object.assign(req.query, parsed);
      }
      if (schemas.body) req.body = schemas.body.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(unprocessable('Validation failed', zodToErrors(error)));
        return;
      }
      next(error);
    }
  };
}
