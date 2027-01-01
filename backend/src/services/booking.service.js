import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Booking } from '../models/Booking.model.js';
import { SlotAllocation } from '../models/SlotAllocation.model.js';
import { Resource } from '../models/Resource.model.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { PlatformSetting } from '../models/PlatformSetting.model.js';
import {
  BOOKING_MODELS,
  BOOKING_STATUS,
  FACILITY_APPROVAL_STATUS,
  ROLES,
} from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { computeSlotUnitPricePaise } from '../utils/time.util.js';
import { runWithTransactionRetry } from '../utils/transaction.util.js';
import { assertRangeMatchesOperatingHours } from './availability.service.js';
import { recordAudit } from './audit.service.js';
import { dispatchNotification } from './notification.service.js';

const generateBookingReference = () => {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `PNX-${datePart}-${randPart}`;
};

const getActiveMembershipBenefit = async ({ customerId, facilityId, categoryId }) => {
  if (!mongoose.modelNames().includes('UserMembership')) {
    return null;
  }

  const UserMembershipModel = mongoose.model('UserMembership');
  const activeSubs = await UserMembershipModel.find({
    customerId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  })
    .populate('planId')
    .lean();

  let bestSub = null;
  let bestDiscount = 0;

  for (const sub of activeSubs) {
    const plan = sub.planId;
    if (!plan || !plan.isActive) continue;

    const facilityMatches = !plan.facilityId || String(plan.facilityId) === String(facilityId);
    const eligibleCats = plan.eligibleCategoryIds || [];
    const categoryMatches =
      eligibleCats.length === 0 || eligibleCats.some((id) => String(id) === String(categoryId));

    if (facilityMatches && categoryMatches && plan.discountPercent > bestDiscount) {
      bestDiscount = plan.discountPercent;
      bestSub = sub;
    }
  }

  return bestSub ? { membershipId: bestSub._id, discountPercent: bestDiscount, planName: bestSub.planId.name } : null;
};

const resolveBookingContextAndPricing = async ({
  customerId,
  resourceId,
  startAt,
  durationMinutes,
  participantCount = 1,
}) => {
  const resource = await Resource.findOne({ _id: resourceId, isActive: true }).lean();
  if (!resource) {
    throw ApiError.notFound('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  const [facility, activity, settings] = await Promise.all([
    Facility.findOne({
      _id: resource.facilityId,
      approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
      isActive: true,
    }).lean(),
    Activity.findOne({ _id: resource.activityId, isActive: true }).lean(),
    PlatformSetting.findOne({ key: 'global' }).lean(),
  ]);

  if (!facility || !activity) {
    throw ApiError.notFound('Facility or activity is unavailable', 'RESOURCE_UNAVAILABLE');
  }

  const effectiveDuration = durationMinutes || resource.slotDurationMinutes || activity.defaultDurationMinutes;
  const allowedDurations =
    resource.allowedDurations && resource.allowedDurations.length
      ? resource.allowedDurations
      : [resource.slotDurationMinutes];

  if (!allowedDurations.includes(effectiveDuration)) {
    throw ApiError.badRequest(
      `Invalid duration. Allowed durations for this resource: ${allowedDurations.join(', ')} minutes`,
      null,
      'INVALID_DURATION'
    );
  }

  const startDate = new Date(startAt);
  const endDate = new Date(startDate.getTime() + effectiveDuration * 60 * 1000);
  const slotKeys = assertRangeMatchesOperatingHours({
    facility,
    resource,
    startAt: startDate,
    endAt: endDate,
  });

  if (
    participantCount < activity.minParticipants ||
    participantCount > activity.maxParticipants
  ) {
    throw ApiError.badRequest(
      `Participant count must be between ${activity.minParticipants} and ${activity.maxParticipants}`,
      null,
      'INVALID_PARTICIPANT_COUNT'
    );
  }

  const isCapacityMode =
    resource.pricing.unitType === 'per_person' ||
    activity.bookingModel === BOOKING_MODELS.CAPACITY_SESSION;
  const unitsBooked = isCapacityMode ? participantCount : 1;

  if (unitsBooked > resource.capacity) {
    throw ApiError.badRequest(
      `Requested units (${unitsBooked}) exceed resource capacity (${resource.capacity})`,
      null,
      'CAPACITY_EXCEEDED'
    );
  }

  const unitPricePaise = computeSlotUnitPricePaise({ resource, slotStartAt: startDate });
  const slotMultiplier = Math.max(slotKeys.length, 1);
  const basePaise =
    resource.pricing.unitType === 'per_person'
      ? unitPricePaise * participantCount * slotMultiplier
      : unitPricePaise * slotMultiplier;

  // Multi-hour promotional offer: 30% off base court price for bookings >= 2 hours (120+ mins)
  const durationOfferPercent = effectiveDuration >= 120 ? 30 : 0;
  const durationOfferPaise = durationOfferPercent
    ? Math.round((basePaise * durationOfferPercent) / 100)
    : 0;
  const afterDurationOfferPaise = Math.max(basePaise - durationOfferPaise, 0);

  const membership = await getActiveMembershipBenefit({
    customerId,
    facilityId: facility._id,
    categoryId: activity.categoryId,
  });

  const membershipDiscountPaise = membership
    ? Math.round((afterDurationOfferPaise * membership.discountPercent) / 100)
    : 0;
  const discountPaise = durationOfferPaise + membershipDiscountPaise;
  const courtSubtotalPaise = Math.max(basePaise - discountPaise, 0);

  const platformFeePercent = settings?.platformFeePercent ?? 0;
  const platformFeePaise = Math.round((courtSubtotalPaise * platformFeePercent) / 100);
  const taxablePaise = courtSubtotalPaise + platformFeePaise;
  const taxPercent = settings?.taxPercent ?? 0;
  const taxPaise = Math.round((taxablePaise * taxPercent) / 100);
  const finalPaise = courtSubtotalPaise + platformFeePaise + taxPaise;

  return {
    resource,
    facility,
    activity,
    settings,
    startDate,
    endDate,
    slotKeys,
    unitsBooked,
    participantCount,
    membership,
    pricingBreakdown: {
      unitPricePaise,
      basePaise,
      durationOfferPercent,
      durationOfferPaise,
      membershipDiscountPaise,
      discountPaise,
      platformFeePercent,
      platformFeePaise,
      taxPercent,
      taxPaise,
      finalPaise,
      currency: resource.pricing.currency || 'INR',
    },
  };
};

export const quoteBooking = async (params) => {
  await releaseExpiredHolds();
  const ctx = await resolveBookingContextAndPricing(params);
  return {
    resourceId: ctx.resource._id,
    resourceName: ctx.resource.name,
    facilityName: ctx.facility.name,
    activityName: ctx.activity.name,
    bookingModel: ctx.activity.bookingModel,
    startAt: ctx.startDate.toISOString(),
    endAt: ctx.endDate.toISOString(),
    unitsBooked: ctx.unitsBooked,
    participantCount: ctx.participantCount,
    membershipApplied: ctx.membership,
    pricingBreakdown: ctx.pricingBreakdown,
  };
};

export const createBookingHold = async (
  { customerId, resourceId, startAt, durationMinutes, participantCount = 1 },
  reqCtx = {}
) => {
  await releaseExpiredHolds();
  const ctx = await resolveBookingContextAndPricing({
    customerId,
    resourceId,
    startAt,
    durationMinutes,
    participantCount,
  });

  const holdMinutes = ctx.facility.bookingPolicy?.holdMinutes || ctx.settings?.defaultHoldMinutes || 10;
  const holdExpiresAt = new Date(Date.now() + holdMinutes * 60 * 1000);

  const booking = await runWithTransactionRetry(async (session) => {
    for (const slotKey of ctx.slotKeys) {
      await SlotAllocation.updateOne(
        { resourceId: ctx.resource._id, slotKey },
        {
          $setOnInsert: {
            resourceId: ctx.resource._id,
            slotKey,
            maxCapacity: ctx.resource.capacity,
            bookedUnits: 0,
          },
        },
        { upsert: true, session }
      );

      const incremented = await SlotAllocation.findOneAndUpdate(
        {
          resourceId: ctx.resource._id,
          slotKey,
          $expr: { $lte: [{ $add: ['$bookedUnits', ctx.unitsBooked] }, '$maxCapacity'] },
        },
        { $inc: { bookedUnits: ctx.unitsBooked } },
        { session, new: true }
      );

      if (!incremented) {
        throw ApiError.conflict(
          'Selected slot does not have enough capacity available',
          { slotKey },
          'SLOT_UNAVAILABLE'
        );
      }
    }

    const [created] = await Booking.create(
      [
        {
          bookingReference: generateBookingReference(),
          customerId,
          facilityId: ctx.facility._id,
          categoryId: ctx.activity.categoryId,
          activityId: ctx.activity._id,
          resourceId: ctx.resource._id,
          bookingModel: ctx.activity.bookingModel,
          startAt: ctx.startDate,
          endAt: ctx.endDate,
          slotKeys: ctx.slotKeys,
          unitsBooked: ctx.unitsBooked,
          participantCount: ctx.participantCount,
          pricingBreakdown: ctx.pricingBreakdown,
          appliedMembershipId: ctx.membership?.membershipId || null,
          status: BOOKING_STATUS.PENDING_PAYMENT,
          holdExpiresAt,
        },
      ],
      { session }
    );

    return created;
  });

  await recordAudit({
    actorId: customerId,
    actorRole: ROLES.CUSTOMER,
    action: 'booking_hold_created',
    targetCollection: 'bookings',
    targetId: booking._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
    metadata: { bookingReference: booking.bookingReference, unitsBooked: booking.unitsBooked },
  });

  return booking;
};

export const releaseExpiredHolds = async () => {
  const now = new Date();
  const expiredBookings = await Booking.find({
    status: BOOKING_STATUS.PENDING_PAYMENT,
    holdExpiresAt: { $lte: now },
  })
    .limit(50)
    .lean();

  let releasedCount = 0;

  for (const stale of expiredBookings) {
    await runWithTransactionRetry(async (session) => {
      const updated = await Booking.findOneAndUpdate(
        { _id: stale._id, status: BOOKING_STATUS.PENDING_PAYMENT },
        { $set: { status: BOOKING_STATUS.EXPIRED } },
        { session, new: true }
      );
      if (!updated) return;

      for (const slotKey of stale.slotKeys) {
        await SlotAllocation.updateOne(
          { resourceId: stale.resourceId, slotKey, bookedUnits: { $gte: stale.unitsBooked } },
          { $inc: { bookedUnits: -stale.unitsBooked } },
          { session }
        );
      }
      releasedCount += 1;
    });
  }

  return releasedCount;
};

export const cancelBooking = async ({ bookingId, actorUser, reason = '' }, reqCtx = {}) => {
  const existing = await Booking.findById(bookingId).populate('facilityId', 'bookingPolicy name');
  if (!existing) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }

  const isOwner = String(existing.customerId) === String(actorUser._id);
  const isAdmin = actorUser.role === ROLES.SUPER_ADMIN;
  if (!isOwner && !isAdmin) {
    throw ApiError.forbidden('You cannot cancel another user booking', 'BOOKING_FORBIDDEN');
  }

  if (![BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.CONFIRMED].includes(existing.status)) {
    throw ApiError.badRequest(`Cannot cancel booking with status '${existing.status}'`, null, 'INVALID_STATUS');
  }

  if (isOwner && !isAdmin && existing.status === BOOKING_STATUS.CONFIRMED) {
    const windowHours = existing.facilityId?.bookingPolicy?.cancellationWindowHours ?? 6;
    const cutoffMs = existing.startAt.getTime() - windowHours * 3600 * 1000;
    if (Date.now() > cutoffMs) {
      throw ApiError.badRequest(
        `Bookings can only be cancelled at least ${windowHours} hours prior to start time`,
        null,
        'CANCELLATION_WINDOW_PASSED'
      );
    }
  }

  const updated = await runWithTransactionRetry(async (session) => {
    const cancelled = await Booking.findOneAndUpdate(
      {
        _id: existing._id,
        status: { $in: [BOOKING_STATUS.PENDING_PAYMENT, BOOKING_STATUS.CONFIRMED] },
      },
      {
        $set: {
          status: BOOKING_STATUS.CANCELLED,
          cancellationReason: reason || 'Cancelled',
          cancelledAt: new Date(),
        },
      },
      { session, new: true }
    );

    if (!cancelled) {
      throw ApiError.conflict('Booking state changed concurrently', null, 'CONFLICT');
    }

    for (const slotKey of existing.slotKeys) {
      await SlotAllocation.updateOne(
        { resourceId: existing.resourceId, slotKey, bookedUnits: { $gte: existing.unitsBooked } },
        { $inc: { bookedUnits: -existing.unitsBooked } },
        { session }
      );
    }

    // Revoke QR credential if Phase 8 QRAccessToken exists
    if (mongoose.modelNames().includes('QRAccessToken')) {
      const QRModel = mongoose.model('QRAccessToken');
      await QRModel.updateMany(
        { bookingId: existing._id, status: 'active' },
        { $set: { status: 'revoked' } },
        { session }
      );
    }

    return cancelled;
  });

  await dispatchNotification({
    userId: existing.customerId,
    type: 'booking_cancelled',
    channel: 'in_app',
    title: 'Booking Cancelled',
    message: `Booking ${existing.bookingReference} at ${existing.facilityId?.name || 'PlayNexa'} has been cancelled.`,
    metadata: { bookingId: existing._id },
  });

  await recordAudit({
    actorId: actorUser._id,
    actorRole: actorUser.role,
    action: 'booking_cancelled',
    targetCollection: 'bookings',
    targetId: existing._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
  });

  return updated;
};

export const listCustomerBookings = async (customerId) => {
  await releaseExpiredHolds();
  return Booking.find({ customerId })
    .populate('facilityId', 'name slug address.city')
    .populate('activityId', 'name bookingModel')
    .populate('resourceId', 'name resourceType')
    .sort({ createdAt: -1 })
    .lean();
};

export const getBookingDetails = async (bookingId, actorUser) => {
  const booking = await Booking.findById(bookingId)
    .populate('facilityId', 'name slug address bookingPolicy')
    .populate('activityId', 'name bookingModel')
    .populate('resourceId', 'name resourceType capacity')
    .lean();

  if (!booking) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }

  const isOwner = String(booking.customerId) === String(actorUser._id);
  if (!isOwner && actorUser.role !== ROLES.SUPER_ADMIN) {
    throw ApiError.forbidden('You do not have access to this booking', 'BOOKING_FORBIDDEN');
  }

  return booking;
};

export const listAllBookingsAdmin = async ({ status = '', limit = 50 } = {}) => {
  const filter = {};
  if (status) filter.status = status;

  return Booking.find(filter)
    .populate('customerId', 'fullName email')
    .populate('facilityId', 'name')
    .populate('resourceId', 'name')
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) || 50, 200))
    .lean();
};
