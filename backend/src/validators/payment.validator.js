import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const createBookingOrderSchema = {
  body: z.object({ bookingId: objectIdSchema }).strict(),
};

export const verifyCashfreePaymentSchema = {
  body: z
    .object({
      orderId: z.string().trim().min(5, 'Valid Cashfree order ID is required').max(80),
    })
    .strict(),
};

export const refundSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({ reason: z.string().trim().max(300).optional() }).strict(),
};
