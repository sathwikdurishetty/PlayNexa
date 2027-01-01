import { z } from 'zod';

export const aiChatSchema = {
  body: z
    .object({
      message: z.string().trim().min(2, 'Please enter a question or request').max(800),
    })
    .strict(),
};
