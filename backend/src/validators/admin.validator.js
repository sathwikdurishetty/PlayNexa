import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const updateCustomerStatusSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({ isActive: z.boolean() }).strict(),
};

export const updateReviewVisibilitySchema = {
  params: z.object({ id: objectIdSchema }),
  body: z.object({ isPublished: z.boolean() }).strict(),
};

export const updatePlatformSettingsSchema = {
  body: z
    .object({
      platformName: z.string().trim().min(2).max(80).optional(),
      supportEmail: z.string().trim().email().optional(),
      defaultHoldMinutes: z.number().int().min(5).max(30).optional(),
      taxPercent: z.number().min(0).max(30).optional(),
      platformFeePercent: z.number().min(0).max(20).optional(),
      defaultCommissionPercent: z.number().min(0).max(50).optional(),
      maintenanceBanner: z.string().trim().max(300).optional(),
      aiAssistantEnabled: z.boolean().optional(),
    })
    .strict(),
};

export const updateFacilityApprovalSchema = {
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      approvalStatus: z.enum(['pending', 'approved', 'suspended']),
      commissionPercent: z.number().min(0).max(50).nullable().optional(),
      rejectionReason: z.string().trim().max(300).optional(),
    })
    .strict(),
};
