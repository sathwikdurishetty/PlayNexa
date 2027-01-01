import { z } from 'zod';
import { BOOKING_MODELS, FACILITY_APPROVAL_STATUS } from '../config/constants.js';

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid ObjectId');

export const idParamSchema = {
  params: z.object({ id: objectIdSchema }),
};

export const createCategorySchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(80),
      slug: z.string().trim().min(2).max(90).optional(),
      description: z.string().trim().max(500).optional(),
      iconKey: z.string().trim().max(40).optional(),
      bannerImage: z.string().trim().max(500).optional(),
      displayOrder: z.number().int().min(0).max(999).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateCategorySchema = {
  params: z.object({ id: objectIdSchema }),
  body: createCategorySchema.body.partial().strict(),
};

export const createFacilitySchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(140),
      slug: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().max(2000).optional(),
      address: z
        .object({
          line1: z.string().trim().min(2).max(200),
          area: z.string().trim().max(100).optional(),
          city: z.string().trim().min(2).max(80),
          state: z.string().trim().min(2).max(80),
          pincode: z.string().trim().max(20).optional(),
        })
        .strict(),
      location: z
        .object({
          type: z.literal('Point').default('Point'),
          coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
        })
        .optional(),
      contact: z
        .object({
          phone: z.string().trim().max(30).optional(),
          email: z.string().trim().email().optional().or(z.literal('')),
        })
        .optional(),
      amenities: z.array(z.string().trim().max(60)).max(30).optional(),
      bookingPolicy: z
        .object({
          cancellationWindowHours: z.number().int().min(0).max(168).optional(),
          refundPercent: z.number().int().min(0).max(100).optional(),
          holdMinutes: z.number().int().min(5).max(30).optional(),
        })
        .optional(),
      approvalStatus: z.enum(Object.values(FACILITY_APPROVAL_STATUS)).optional(),
      isFeatured: z.boolean().optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateFacilitySchema = {
  params: z.object({ id: objectIdSchema }),
  body: createFacilitySchema.body.partial().strict(),
};

export const createActivitySchema = {
  body: z
    .object({
      facilityId: objectIdSchema,
      categoryId: objectIdSchema,
      name: z.string().trim().min(2).max(120),
      slug: z.string().trim().min(2).max(140).optional(),
      description: z.string().trim().max(1200).optional(),
      bookingModel: z.enum(Object.values(BOOKING_MODELS)),
      defaultDurationMinutes: z.number().int().min(15).max(480).optional(),
      minParticipants: z.number().int().min(1).max(100).optional(),
      maxParticipants: z.number().int().min(1).max(200).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateActivitySchema = {
  params: z.object({ id: objectIdSchema }),
  body: createActivitySchema.body.omit({ facilityId: true }).partial().strict(),
};

export const createResourceSchema = {
  body: z
    .object({
      activityId: objectIdSchema,
      name: z.string().trim().min(2).max(120),
      resourceType: z
        .enum([
          'court',
          'turf',
          'cricket_box',
          'cricket_net',
          'simulator',
          'kart_track',
          'pool_lane',
          'session_zone',
        ])
        .optional(),
      description: z.string().trim().max(1000).optional(),
      capacity: z.number().int().min(1).max(500).default(1),
      pricing: z
        .object({
          unitType: z.enum(['per_slot', 'per_person', 'per_hour']).default('per_slot'),
          basePricePaise: z.number().int().min(0),
          weekendPricePaise: z.number().int().min(0).nullable().optional(),
          peakPricePaise: z.number().int().min(0).nullable().optional(),
          currency: z.string().default('INR').optional(),
        })
        .strict(),
      slotDurationMinutes: z.number().int().min(15).max(240).optional(),
      allowedDurations: z.array(z.number().int().min(15).max(240)).max(8).optional(),
      maintenanceStatus: z.enum(['operational', 'maintenance']).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
};

export const updateResourceSchema = {
  params: z.object({ id: objectIdSchema }),
  body: createResourceSchema.body.omit({ activityId: true }).partial().strict(),
};
