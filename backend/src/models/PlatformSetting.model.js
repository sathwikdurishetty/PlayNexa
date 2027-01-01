import mongoose from 'mongoose';

const platformSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    platformName: {
      type: String,
      default: 'PlayNexa',
    },
    supportEmail: {
      type: String,
      default: 'support@playnexa.com',
    },
    defaultHoldMinutes: {
      type: Number,
      min: 5,
      max: 30,
      default: 10,
    },
    taxPercent: {
      type: Number,
      min: 0,
      max: 30,
      default: 0,
    },
    platformFeePercent: {
      type: Number,
      min: 0,
      max: 20,
      default: 0,
    },
    defaultCommissionPercent: {
      type: Number,
      min: 0,
      max: 50,
      default: 10,
    },
    maintenanceBanner: {
      type: String,
      default: '',
      maxlength: 300,
    },
    aiAssistantEnabled: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

export const PlatformSetting = mongoose.model('PlatformSetting', platformSettingSchema);
