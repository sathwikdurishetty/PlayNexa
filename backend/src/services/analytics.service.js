import mongoose from 'mongoose';
import { ROLES } from '../config/constants.js';
import { User } from '../models/User.model.js';
import { Facility } from '../models/Facility.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { AuditLog } from '../models/AuditLog.model.js';

const getOptionalModel = (name) =>
  mongoose.modelNames().includes(name) ? mongoose.model(name) : null;

export const getPlatformOverview = async () => {
  const BookingModel = getOptionalModel('Booking');
  const PaymentModel = getOptionalModel('Payment');

  const [
    totalCustomers,
    totalFacilities,
    approvedFacilities,
    totalCategories,
    totalActivities,
    totalResources,
    recentAuditLogs,
    totalBookings,
    confirmedBookings,
    revenueAgg,
    bookingsByCategory,
    revenueByFacility,
  ] = await Promise.all([
    User.countDocuments({ role: ROLES.CUSTOMER }),
    Facility.countDocuments({}),
    Facility.countDocuments({ approvalStatus: 'approved', isActive: true }),
    SportsCategory.countDocuments({ isActive: true }),
    Activity.countDocuments({ isActive: true }),
    Resource.countDocuments({ isActive: true }),
    AuditLog.find({}).sort({ createdAt: -1 }).limit(10).lean(),
    BookingModel ? BookingModel.countDocuments({}) : 0,
    BookingModel ? BookingModel.countDocuments({ status: { $in: ['confirmed', 'checked_in', 'completed'] } }) : 0,
    PaymentModel
      ? PaymentModel.aggregate([
          { $match: { status: 'paid' } },
          { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 } } },
        ])
      : [],
    BookingModel
      ? BookingModel.aggregate([
          { $match: { status: { $in: ['confirmed', 'checked_in', 'completed'] } } },
          { $group: { _id: '$categoryId', bookings: { $sum: 1 }, revenuePaise: { $sum: '$pricingBreakdown.finalPaise' } } },
          { $sort: { bookings: -1 } },
          { $limit: 6 },
          {
            $lookup: {
              from: 'sportscategories',
              localField: '_id',
              foreignField: '_id',
              as: 'category',
            },
          },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              categoryId: '$_id',
              categoryName: { $ifNull: ['$category.name', 'Uncategorized'] },
              bookings: 1,
              revenuePaise: 1,
            },
          },
        ])
      : [],
    BookingModel
      ? BookingModel.aggregate([
          { $match: { status: { $in: ['confirmed', 'checked_in', 'completed'] } } },
          { $group: { _id: '$facilityId', bookings: { $sum: 1 }, revenuePaise: { $sum: '$pricingBreakdown.finalPaise' } } },
          { $sort: { revenuePaise: -1 } },
          { $limit: 6 },
          {
            $lookup: {
              from: 'facilities',
              localField: '_id',
              foreignField: '_id',
              as: 'facility',
            },
          },
          { $unwind: { path: '$facility', preserveNullAndEmptyArrays: true } },
          {
            $project: {
              facilityId: '$_id',
              facilityName: { $ifNull: ['$facility.name', 'Unknown Facility'] },
              bookings: 1,
              revenuePaise: 1,
            },
          },
        ])
      : [],
  ]);

  const totalRevenuePaise = revenueAgg.length ? revenueAgg[0].totalPaise : 0;

  return {
    kpis: {
      totalCustomers,
      totalFacilities,
      approvedFacilities,
      totalCategories,
      totalActivities,
      totalResources,
      totalBookings,
      confirmedBookings,
      totalRevenuePaise,
    },
    charts: {
      bookingsByCategory,
      revenueByFacility,
    },
    recentAuditLogs,
  };
};

export const getResourceUtilizationAnalytics = async ({ days = 30 } = {}) => {
  const BookingModel = getOptionalModel('Booking');
  const since = new Date(Date.now() - Math.min(Math.max(Number(days) || 30, 1), 365) * 86400000);

  const resources = await Resource.find({ isActive: true })
    .populate('facilityId', 'name')
    .populate('activityId', 'name')
    .select('name facilityId activityId capacity pricing.basePricePaise')
    .lean();

  if (!BookingModel) {
    return resources.map((r) => ({
      resourceId: r._id,
      resourceName: r.name,
      facilityName: r.facilityId?.name || '',
      activityName: r.activityId?.name || '',
      bookingsCount: 0,
      revenuePaise: 0,
    }));
  }

  const bookingCounts = await BookingModel.aggregate([
    {
      $match: {
        createdAt: { $gte: since },
        status: { $in: ['confirmed', 'checked_in', 'completed'] },
      },
    },
    {
      $group: {
        _id: '$resourceId',
        bookingsCount: { $sum: 1 },
        revenuePaise: { $sum: '$pricingBreakdown.finalPaise' },
      },
    },
  ]);

  const byResource = new Map(bookingCounts.map((b) => [String(b._id), b]));

  return resources
    .map((r) => {
      const stats = byResource.get(String(r._id));
      return {
        resourceId: r._id,
        resourceName: r.name,
        facilityName: r.facilityId?.name || '',
        activityName: r.activityId?.name || '',
        bookingsCount: stats?.bookingsCount || 0,
        revenuePaise: stats?.revenuePaise || 0,
      };
    })
    .sort((a, b) => a.bookingsCount - b.bookingsCount);
};
