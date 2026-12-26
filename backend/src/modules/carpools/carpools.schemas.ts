import { z } from 'zod';

export const carpoolQuerySchema = z
  .object({
    limit: z.string().optional(),
    cursor: z.string().uuid().optional(),
    femaleOnly: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
    sameBatch: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
    daily: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
    todayOnly: z
      .string()
      .optional()
      .transform((value) => value === 'true' || value === '1'),
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export const createRideSchema = z
  .object({
    departure: z.string().trim().min(2).max(120),
    destination: z.string().trim().min(2).max(120),
    departureAt: z.string().datetime(),
    lifespanType: z.enum(['TODAY', 'CUSTOM_DATE', 'DAILY']),
    customUntil: z.string().datetime().optional(),
    seatsTotal: z.number().int().min(1).max(8),
    fuelSplitCents: z.number().int().min(0).max(100000),
    femaleOnly: z.boolean().optional(),
    sameBatchOnly: z.boolean().optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const rideIdParamsSchema = z.object({ id: z.string().uuid() }).strict();

export const bookRideSchema = z
  .object({ seats: z.number().int().min(1).max(4).default(1) })
  .strict();

export const cancelBookingSchema = z.object({ bookingId: z.string().uuid() }).strict();
