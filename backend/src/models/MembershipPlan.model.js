import mongoose from 'mongoose';

const membershipPlanSchema = new mongoose.Schema(
  {
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    tier: {
      type: String,
      enum: ['basic', 'silver', 'gold', 'premium', 'elite'],
      default: 'basic',
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 600,
    },
    pricePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    durationDays: {
      type: Number,
      required: true,
      min: 1,
      max: 730,
      default: 30,
    },
    discountPercent: {
      type: Number,
      required: true,
      min: 0,
      max: 80,
      default: 10,
    },
    eligibleCategoryIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'SportsCategory',
      default: [],
    },
    benefits: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

membershipPlanSchema.index({ isActive: 1, facilityId: 1 });

export const MembershipPlan = mongoose.model('MembershipPlan', membershipPlanSchema);
