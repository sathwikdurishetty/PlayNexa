import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import { ROLES } from '../config/constants.js';

const BCRYPT_COST = 12;

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      trim: true,
      default: null,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.CUSTOMER,
      immutable: true,
    },
    businessName: {
      type: String,
      trim: true,
      maxlength: 140,
      default: null,
    },
    staffApprovalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', null],
      default: null,
    },
    requestedFacilityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Facility',
      default: null,
    },
    approvedByOwnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    // Assigned facilities for facility owners, managers, and approved staff
    assignedFacilityIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Facility',
      default: [],
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    favouriteCategoryIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'SportsCategory',
      default: [],
    },
    savedFacilityIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Facility',
      default: [],
    },
    preferences: {
      city: { type: String, trim: true, default: '' },
      maxBudgetPaise: { type: Number, min: 0, default: null },
      preferredSports: { type: [String], default: [] },
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    lockUntil: {
      type: Date,
      default: null,
      select: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.failedLoginAttempts;
        delete ret.lockUntil;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, isActive: 1 });
userSchema.index({ role: 1, staffApprovalStatus: 1, requestedFacilityId: 1 });
userSchema.index({ 'preferences.city': 1 });

userSchema.methods.comparePassword = async function comparePassword(plainText) {
  return bcrypt.compare(plainText, this.passwordHash);
};

userSchema.statics.hashPassword = async function hashPassword(plainText) {
  return bcrypt.hash(plainText, BCRYPT_COST);
};

export const User = mongoose.model('User', userSchema);
