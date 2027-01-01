import mongoose from 'mongoose';

const checkInSchema = new mongoose.Schema(
  {
    qrTokenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QRAccessToken',
      required: true,
      unique: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
    },
    facilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      required: true,
      index: true,
    },
    verifiedByAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    verificationMethod: {
      type: String,
      enum: ['qr_scan', 'manual_code'],
      default: 'qr_scan',
    },
    checkedInAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

export const CheckIn = mongoose.model('CheckIn', checkInSchema);
