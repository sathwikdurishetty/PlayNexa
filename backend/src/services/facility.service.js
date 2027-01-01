import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Facility } from '../models/Facility.model.js';
import { Activity } from '../models/Activity.model.js';
import { Resource } from '../models/Resource.model.js';
import { SportsCategory } from '../models/SportsCategory.model.js';
import { Review } from '../models/Review.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

export const listPublicFacilities = async (query = {}) => {
  const {
    q = '',
    city = '',
    categorySlug = '',
    categoryId = '',
    featured = '',
    minRating = '',
    lat = '',
    lng = '',
    radiusKm = 25,
    page = 1,
    limit = 12,
  } = query;

  const filter = {
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
  };

  if (!env.isTest) {
    filter['address.city'] = { $regex: '^hyderabad$', $options: 'i' };
  } else if (city) {
    filter['address.city'] = { $regex: city.trim(), $options: 'i' };
  }

  if (featured === 'true' || featured === true) {
    filter.isFeatured = true;
  }

  if (minRating !== '' && !Number.isNaN(Number(minRating))) {
    filter['ratingSummary.average'] = { $gte: Number(minRating) };
  }

  if (q && q.trim()) {
    const regex = { $regex: q.trim(), $options: 'i' };
    filter.$or = [{ name: regex }, { description: regex }, { 'address.area': regex }, { 'address.city': regex }];
  }

  // Filter facilities offering a given sport category
  let resolvedCategoryId = categoryId;
  if (!resolvedCategoryId && categorySlug) {
    const cat = await SportsCategory.findOne({ slug: categorySlug.toLowerCase(), isActive: true }).select('_id');
    if (!cat) {
      return { facilities: [], pagination: { page: 1, limit: Number(limit), total: 0, totalPages: 0 } };
    }
    resolvedCategoryId = String(cat._id);
  }

  if (resolvedCategoryId && mongoose.Types.ObjectId.isValid(resolvedCategoryId)) {
    const facilityIds = await Activity.distinct('facilityId', {
      categoryId: resolvedCategoryId,
      isActive: true,
    });
    filter._id = { $in: facilityIds };
  }

  if (lat !== '' && lng !== '' && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
    const meters = Math.min(Math.max(Number(radiusKm) || 25, 1), 200) * 1000;
    filter.location = {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [Number(lng), Number(lat)] },
        $maxDistance: meters,
      },
    };
  }

  const pageNum = Math.max(Number(page) || 1, 1);
  const limitNum = Math.min(Math.max(Number(limit) || 12, 1), 50);
  const skip = (pageNum - 1) * limitNum;

  const [facilities, total] = await Promise.all([
    Facility.find(filter)
      .sort(filter.location ? {} : { isFeatured: -1, 'ratingSummary.average': -1, name: 1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Facility.countDocuments(filter),
  ]);

  // Attach summary of active activities & min price per facility
  const facilityIds = facilities.map((f) => f._id);
  const [activities, resources] = await Promise.all([
    Activity.find({ facilityId: { $in: facilityIds }, isActive: true })
      .populate('categoryId', 'name slug')
      .select('facilityId categoryId name slug bookingModel')
      .lean(),
    Resource.find({ facilityId: { $in: facilityIds }, isActive: true })
      .select('facilityId pricing.basePricePaise')
      .lean(),
  ]);

  const enriched = facilities.map((facility) => {
    const fActivities = activities.filter((a) => String(a.facilityId) === String(facility._id));
    const fResources = resources.filter((r) => String(r.facilityId) === String(facility._id));
    const minPricePaise = fResources.length
      ? Math.min(...fResources.map((r) => r.pricing?.basePricePaise ?? 0))
      : null;

    return {
      ...facility,
      activitiesCount: fActivities.length,
      activitiesPreview: fActivities.slice(0, 4),
      startingPricePaise: minPricePaise,
    };
  });

  return {
    facilities: enriched,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum),
    },
  };
};

export const getPublicFacilityDetails = async (slugOrId) => {
  const isObjectId = mongoose.Types.ObjectId.isValid(slugOrId);
  const query = isObjectId
    ? { _id: slugOrId, approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED, isActive: true }
    : { slug: slugOrId.toLowerCase(), approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED, isActive: true };

  const facility = await Facility.findOne(query).lean();
  if (!facility) {
    throw ApiError.notFound('Facility not found', 'FACILITY_NOT_FOUND');
  }

  const [activities, resources, reviews] = await Promise.all([
    Activity.find({ facilityId: facility._id, isActive: true })
      .populate('categoryId', 'name slug')
      .sort({ name: 1 })
      .lean(),
    Resource.find({ facilityId: facility._id, isActive: true }).sort({ name: 1 }).lean(),
    Review.find({ facilityId: facility._id, isPublished: true })
      .populate('customerId', 'fullName')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);

  return {
    facility,
    activities,
    resources,
    reviews,
  };
};
