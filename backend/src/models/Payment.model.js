import mongoose from 'mongoose';
import { PAYMENT_STATUS } from '../config/constants.js';

const paymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
      index: true,
    },
    userMembershipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'UserMembership',
      default: null,
    },
    membershipPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MembershipPlan',
      default: null,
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
      default: null,
      index: true,
    },
    purpose: {
      type: String,
      enum: ['booking', 'membership'],
      required: true,
    },
    gateway: {
      type: String,
      enum: ['cashfree', 'razorpay'],
      default: 'cashfree',
      index: true,
    },
    razorpayOrderId: {
      type: String,
      unique: true,
      sparse: true,
    },
    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true,
    },
    cashfreeOrderId: {
      type: String,
      unique: true,
      sparse: true,
    },
    cashfreeCfOrderId: {
      type: String,
      default: null,
    },
    cashfreePaymentSessionId: {
      type: String,
      default: null,
    },
    cashfreePaymentId: {
      type: String,
      unique: true,
      sparse: true,
    },
    amountPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    commissionPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    ownerPayoutPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    method: {
      type: String,
      default: 'cashfree',
    },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUS),
      default: PAYMENT_STATUS.PENDING,
      index: true,
    },
    signatureVerified: {
      type: Boolean,
      default: false,
    },
    webhookEventIds: {
      type: [String],
      default: [],
    },
    failureReason: {
      type: String,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

paymentSchema.index({ customerId: 1, createdAt: -1 });
paymentSchema.index(
  { bookingId: 1, purpose: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: PAYMENT_STATUS.PENDING,
      bookingId: { $type: 'objectId' },
    },
  }
);
paymentSchema.index(
  { customerId: 1, membershipPlanId: 1, purpose: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: PAYMENT_STATUS.PENDING,
      purpose: 'membership',
      membershipPlanId: { $type: 'objectId' },
    },
  }
);

export const Payment = mongoose.model('Payment', paymentSchema);
