import mongoose from 'mongoose';
import { BOOKING_MODELS, BOOKING_STATUS } from '../config/constants.js';

const bookingSchema = new mongoose.Schema(
  {
    bookingReference: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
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
    activityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
      required: true,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Resource',
      required: true,
      index: true,
    },
    bookingModel: {
      type: String,
      enum: Object.values(BOOKING_MODELS),
      required: true,
    },
    startAt: {
      type: Date,
      required: true,
    },
    endAt: {
      type: Date,
      required: true,
    },
    slotKeys: {
      type: [String],
      required: true,
    },
    unitsBooked: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    participantCount: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    pricingBreakdown: {
      unitPricePaise: { type: Number, required: true, min: 0 },
      basePaise: { type: Number, required: true, min: 0 },
      durationOfferPercent: { type: Number, min: 0, max: 100, default: 0 },
      durationOfferPaise: { type: Number, min: 0, default: 0 },
      membershipDiscountPaise: { type: Number, min: 0, default: 0 },
      discountPaise: { type: Number, required: true, min: 0, default: 0 },
      platformFeePercent: { type: Number, min: 0, max: 30, default: 0 },
      platformFeePaise: { type: Number, min: 0, default: 0 },
      taxPercent: { type: Number, min: 0, max: 30, default: 0 },
      taxPaise: { type: Number, required: true, min: 0, default: 0 },
      finalPaise: { type: Number, required: true, min: 0 },
      currency: { type: String, default: 'INR' },
    },
    appliedMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UserMembership',
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUS),
      default: BOOKING_STATUS.PENDING_PAYMENT,
      index: true,
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    confirmationEmail: {
      status: {
        type: String,
        enum: ['pending', 'sending', 'sent', 'failed', 'skipped'],
        default: 'pending',
      },
      attempts: { type: Number, default: 0, min: 0 },
      sentAt: { type: Date, default: null },
      lastAttemptAt: { type: Date, default: null },
      lastError: { type: String, default: null },
      messageId: { type: String, default: null },
    },
  },
  { timestamps: true }
);

bookingSchema.index({ customerId: 1, startAt: -1 });
bookingSchema.index({ facilityId: 1, startAt: -1, status: 1 });
bookingSchema.index({ resourceId: 1, startAt: 1, status: 1 });
bookingSchema.index({ status: 1, holdExpiresAt: 1 });
bookingSchema.index({ status: 1, 'confirmationEmail.status': 1 });

export const Booking = mongoose.model('Booking', bookingSchema);
