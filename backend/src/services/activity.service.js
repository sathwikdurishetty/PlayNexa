import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Activity } from '../models/Activity.model.js';
import { Facility } from '../models/Facility.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Resource } from '../models/Resource.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

export const listPublicActivities = async (query = {}) => {
  const { facilityId = '', categoryId = '', categorySlug = '', bookingModel = '', q = '' } = query;

  const facilityFilter = {
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
  };
  if (!env.isTest) {
    facilityFilter['address.city'] = { $regex: '^hyderabad$', $options: 'i' };
  }
  const approvedFacilityIds = await Facility.distinct('_id', facilityFilter);

  const filter = {
    isActive: true,
    facilityId: { $in: approvedFacilityIds },
  };

  if (facilityId && mongoose.Types.ObjectId.isValid(facilityId)) {
    const isApproved = approvedFacilityIds.some((id) => String(id) === String(facilityId));
    if (!isApproved) return [];
    filter.facilityId = facilityId;
  }

  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    filter.categoryId = categoryId;
  } else if (categorySlug) {
    const cat = await SportsCategory.findOne({ slug: categorySlug.toLowerCase(), isActive: true }).select('_id');
    if (!cat) return [];
    filter.categoryId = cat._id;
  }

  if (bookingModel) {
    filter.bookingModel = bookingModel;
  }

  if (q && q.trim()) {
    const regex = { $regex: q.trim(), $options: 'i' };
    filter.$or = [{ name: regex }, { description: regex }];
  }

  const activities = await Activity.find(filter)
    .populate('facilityId', 'name slug address.city address.area ratingSummary')
    .populate('categoryId', 'name slug')
    .sort({ name: 1 })
    .lean();

  const activityIds = activities.map((a) => a._id);
  const resources = await Resource.find({ activityId: { $in: activityIds }, isActive: true })
    .select('activityId pricing.basePricePaise capacity')
    .lean();

  return activities.map((activity) => {
    const actResources = resources.filter((r) => String(r.activityId) === String(activity._id));
    const minPricePaise = actResources.length
      ? Math.min(...actResources.map((r) => r.pricing?.basePricePaise ?? 0))
      : null;

    return {
      ...activity,
      resourceCount: actResources.length,
      startingPricePaise: minPricePaise,
    };
  });
};

export const getPublicActivityById = async (activityId) => {
  if (!mongoose.Types.ObjectId.isValid(activityId)) {
    throw ApiError.badRequest('Invalid activity identifier', null, 'INVALID_ID');
  }

  const activity = await Activity.findOne({ _id: activityId, isActive: true })
    .populate('facilityId', 'name slug address operatingHours bookingPolicy ratingSummary approvalStatus isActive')
    .populate('categoryId', 'name slug')
    .lean();

  if (
    !activity ||
    !activity.facilityId ||
    activity.facilityId.approvalStatus !== FACILITY_APPROVAL_STATUS.APPROVED ||
    !activity.facilityId.isActive
  ) {
    throw ApiError.notFound('Activity not found', 'ACTIVITY_NOT_FOUND');
  }

  const resources = await Resource.find({ activityId: activity._id, isActive: true })
    .sort({ name: 1 })
    .lean();

  return { activity, resources };
};
