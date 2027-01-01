import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'otp',
        'security',
        'booking_confirmed',
        'booking_cancelled',
        'payment_confirmed',
        'refund_update',
        'booking_reminder',
        'membership_confirmed',
        'membership_expiry',
        'system',
      ],
      default: 'system',
    },
    channel: {
      type: String,
      enum: ['email', 'in_app', 'both'],
      default: 'both',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    emailStatus: {
      type: String,
      enum: ['not_applicable', 'sent', 'skipped_unconfigured', 'failed'],
      default: 'not_applicable',
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
