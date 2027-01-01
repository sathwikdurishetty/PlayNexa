import mongoose from 'mongoose';
import { BOOKING_MODELS } from '../config/constants.js';

const activitySchema = new mongoose.Schema(
  {
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SportsCategory',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1200,
    },
    bookingModel: {
      type: String,
      enum: Object.values(BOOKING_MODELS),
      default: BOOKING_MODELS.TIME_SLOT,
      required: true,
    },
    defaultDurationMinutes: {
      type: Number,
      min: 15,
      max: 480,
      default: 60,
    },
    minParticipants: {
      type: Number,
      min: 1,
      default: 1,
    },
    maxParticipants: {
      type: Number,
      min: 1,
      default: 12,
    },
    images: {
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

activitySchema.index({ facilityId: 1, slug: 1 }, { unique: true });
activitySchema.index({ categoryId: 1, isActive: 1 });
activitySchema.index({ name: 'text', description: 'text' });

export const Activity = mongoose.model('Activity', activitySchema);
