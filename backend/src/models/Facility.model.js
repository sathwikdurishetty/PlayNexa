import mongoose from 'mongoose';
import { FACILITY_APPROVAL_STATUS, FACILITY_VERIFICATION_STATUS } from '../config/constants.js';

const operatingHourSchema = new mongoose.Schema(
  {
    dayOfWeek: { type: Number, min: 0, max: 6, required: true },
    openMinute: { type: Number, min: 0, max: 1439, default: 360 }, // 06:00
    closeMinute: { type: Number, min: 1, max: 1440, default: 1380 }, // 23:00
    isClosed: { type: Boolean, default: false },
  },
  { _id: false }
);

const facilitySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    address: {
      line1: { type: String, required: true, trim: true },
      area: { type: String, trim: true, default: '' },
      city: { type: String, required: true, trim: true },
      state: { type: String, required: true, trim: true },
      pincode: { type: String, trim: true, default: '' },
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        default: [77.5946, 12.9716],
      },
    },
    contact: {
      phone: { type: String, trim: true, default: '' },
      email: { type: String, trim: true, lowercase: true, default: '' },
    },
    images: {
      type: [String],
      default: [],
    },
    amenities: {
      type: [String],
      default: [],
    },
    operatingHours: {
      type: [operatingHourSchema],
      default: () =>
        [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          openMinute: 360,
          closeMinute: 1380,
          isClosed: false,
        })),
    },
    bookingPolicy: {
      cancellationWindowHours: { type: Number, min: 0, default: 6 },
      refundPercent: { type: Number, min: 0, max: 100, default: 80 },
      holdMinutes: { type: Number, min: 5, max: 30, default: 10 },
    },
    approvalStatus: {
      type: String,
      enum: Object.values(FACILITY_APPROVAL_STATUS),
      default: FACILITY_APPROVAL_STATUS.APPROVED,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(FACILITY_VERIFICATION_STATUS),
      default: FACILITY_VERIFICATION_STATUS.BOOKABLE,
    },
    listingSource: {
      type: String,
      enum: ['partner_registered', 'google_places'],
      default: 'partner_registered',
    },
    googlePlaceId: {
      type: String,
      trim: true,
      default: null,
      sparse: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    commissionPercent: {
      type: Number,
      min: 0,
      max: 50,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    businessRegistrationNote: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    ratingSummary: {
      average: { type: Number, min: 0, max: 5, default: 0 },
      count: { type: Number, min: 0, default: 0 },
    },
  },
  { timestamps: true }
);

facilitySchema.index({ location: '2dsphere' });
facilitySchema.index({ approvalStatus: 1, isActive: 1, 'address.city': 1 });
facilitySchema.index({ isFeatured: 1, approvalStatus: 1, isActive: 1 });
facilitySchema.index({ name: 'text', description: 'text', 'address.city': 'text', 'address.area': 'text' });

export const Facility = mongoose.model('Facility', facilitySchema);
