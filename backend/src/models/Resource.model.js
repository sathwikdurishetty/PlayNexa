import mongoose from 'mongoose';

const peakHourSchema = new mongoose.Schema(
  {
    startMinute: { type: Number, min: 0, max: 1439, required: true },
    endMinute: { type: Number, min: 1, max: 1440, required: true },
  },
  { _id: false }
);

const maintenanceWindowSchema = new mongoose.Schema(
  {
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    reason: { type: String, trim: true, default: 'Scheduled maintenance' },
  },
  { _id: false }
);

const resourceSchema = new mongoose.Schema(
  {
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      required: true,
      index: true,
    },
    activityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Activity',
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
    resourceType: {
      type: String,
      enum: [
        'court',
        'turf',
        'cricket_box',
        'cricket_net',
        'simulator',
        'kart_track',
        'pool_lane',
        'session_zone',
      ],
      default: 'court',
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    images: {
      type: [String],
      default: [],
    },
    capacity: {
      type: Number,
      min: 1,
      default: 1, // 1 for exclusive court/box/rig; >1 for capacity sessions (karting, swimming)
    },
    pricing: {
      unitType: {
        type: String,
        enum: ['per_slot', 'per_person', 'per_hour'],
        default: 'per_slot',
      },
      basePricePaise: { type: Number, required: true, min: 0 },
      weekendPricePaise: { type: Number, min: 0, default: null },
      peakPricePaise: { type: Number, min: 0, default: null },
      peakHours: { type: [peakHourSchema], default: [] },
      currency: { type: String, default: 'INR' },
    },
    slotDurationMinutes: {
      type: Number,
      min: 15,
      max: 240,
      default: 60,
    },
    allowedDurations: {
      type: [Number],
      default: [60],
    },
    maintenanceStatus: {
      type: String,
      enum: ['operational', 'maintenance'],
      default: 'operational',
    },
    maintenanceWindows: {
      type: [maintenanceWindowSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

resourceSchema.index({ facilityId: 1, activityId: 1, isActive: 1 });
resourceSchema.index({ facilityId: 1, name: 1 }, { unique: true });
resourceSchema.index({ 'pricing.basePricePaise': 1, isActive: 1 });

export const Resource = mongoose.model('Resource', resourceSchema);
