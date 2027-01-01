import { z } from 'zod';

export const createReviewSchema = {
  body: z
    .object({
      bookingId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid bookingId'),
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(1000).optional(),
    })
    .strict(),
};
