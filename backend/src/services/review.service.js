import mongoose from 'mongoose';
import { Review } from '../models/Review.model.js';
import { Booking } from '../models/Booking.model.js';
import { Facility } from '../models/Facility.model.js';
import { BOOKING_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

export const createVerifiedReview = async ({ customerId, bookingId, rating, comment = '' }) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }
  if (String(booking.customerId) !== String(customerId)) {
    throw ApiError.forbidden('You can only review your own bookings', 'REVIEW_FORBIDDEN');
  }
  if (![BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN, BOOKING_STATUS.COMPLETED].includes(booking.status)) {
    throw ApiError.badRequest('Only confirmed or completed bookings can be reviewed', null, 'BOOKING_NOT_ELIGIBLE');
  }

  const existing = await Review.findOne({ bookingId });
  if (existing) {
    throw ApiError.conflict('You have already reviewed this booking', null, 'DUPLICATE_REVIEW');
  }

  const review = await Review.create({
    bookingId: booking._id,
    customerId,
    facilityId: booking.facilityId,
    activityId: booking.activityId,
    rating,
    comment,
    isPublished: true,
  });

  await recalculateFacilityRating(booking.facilityId);
  return review;
};

export const listPublishedReviews = async ({ facilityId = '', limit = 20 } = {}) => {
  const filter = { isPublished: true };
  if (facilityId) {
    if (!mongoose.Types.ObjectId.isValid(facilityId)) {
      throw ApiError.badRequest('Invalid facilityId', null, 'INVALID_ID');
    }
    filter.facilityId = facilityId;
  }

  return Review.find(filter)
    .populate('customerId', 'fullName')
    .populate('facilityId', 'name slug')
    .sort({ createdAt: -1 })
    .limit(Math.min(Number(limit) || 20, 50))
    .lean();
};

export const recalculateFacilityRating = async (facilityId) => {
  const stats = await Review.aggregate([
    { $match: { facilityId: new mongoose.Types.ObjectId(facilityId), isPublished: true } },
    {
      $group: {
        _id: '$facilityId',
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const summary = stats.length
    ? { average: Number(stats[0].average.toFixed(2)), count: stats[0].count }
    : { average: 0, count: 0 };

  await Facility.updateOne({ _id: facilityId }, { $set: { ratingSummary: summary } });
  return summary;
};
