import { z } from 'zod';

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

export const updateProfileSchema = {
  body: z
    .object({
      fullName: z.string().trim().min(2).max(100).optional(),
      phone: z
        .string()
        .trim()
        .regex(/^[0-9+\-\s]{7,20}$/, 'Invalid phone number')
        .nullable()
        .optional()
        .or(z.literal('')),
      favouriteCategoryIds: z
        .array(z.string().regex(objectIdRegex, 'Invalid category ID'))
        .max(20)
        .optional(),
      preferences: z
        .object({
          city: z.string().trim().max(80).optional(),
          maxBudgetPaise: z.number().int().min(0).max(10000000).nullable().optional(),
          preferredSports: z.array(z.string().trim().min(1).max(60)).max(15).optional(),
        })
        .strict()
        .optional(),
    })
    .strict(),
};
