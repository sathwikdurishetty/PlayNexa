import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const verifyCheckInSchema = {
  body: z
    .object({
      qrPayload: z.string().min(10, 'QR credential payload is required').max(2000),
      verificationMethod: z.enum(['qr_scan', 'manual_code']).optional(),
      ignoreTimeWindow: z.boolean().optional(),
    })
    .strict(),
};

export const createMembershipPlanSchema = {
  body: z
    .object({
      facilityId: objectIdSchema.nullable().optional(),
      name: z.string().trim().min(2).max(120),
      tier: z.enum(['basic', 'silver', 'gold', 'premium', 'elite']).default('basic'),
      description: z.string().trim().max(600).optional(),
      pricePaise: z.number().int().min(0),
      durationDays: z.number().int().min(1).max(730).default(30),
      discountPercent: z.number().min(0).max(80).default(10),
      eligibleCategoryIds: z.array(objectIdSchema).optional(),
      benefits: z.array(z.string().trim().max(160)).max(15).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateMembershipPlanSchema = {
  params: z.object({ id: objectIdSchema }),
  body: createMembershipPlanSchema.body.partial().strict(),
};

export const purchaseMembershipOrderSchema = {
  body: z.object({ planId: objectIdSchema }).strict(),
};

export const verifyMembershipPaymentSchema = {
  body: z
    .object({
      orderId: z.string().trim().min(5, 'Valid Cashfree order ID is required').max(80),
    })
    .strict(),
};
