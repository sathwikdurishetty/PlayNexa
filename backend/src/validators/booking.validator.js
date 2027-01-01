import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const availabilityQuerySchema = {
  params: z.object({ id: objectIdSchema }),
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  }),
};

export const quoteOrCreateBookingSchema = {
  body: z
    .object({
      resourceId: objectIdSchema,
      startAt: z.string().datetime({ offset: true }).or(z.string().datetime()),
      durationMinutes: z.number().int().min(15).max(480).optional(),
      participantCount: z.number().int().min(1).max(200).default(1),
    })
    .strict(),
};

export const cancelBookingSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      reason: z.string().trim().max(300).optional(),
    })
    .strict(),
};

export const bookingIdParamSchema = {
  params: z.object({ id: objectIdSchema }),
};
