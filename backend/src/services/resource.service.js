import mongoose from 'mongoose';
import { Resource } from '../models/Resource.model.js';
import { Facility } from '../models/Facility.model.js';
import { FACILITY_APPROVAL_STATUS } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';

export const listPublicResources = async (query = {}) => {
  const { facilityId = '', activityId = '', categoryId = '', maxPricePaise = '' } = query;

  const approvedFacilityIds = await Facility.distinct('_id', {
    approvalStatus: FACILITY_APPROVAL_STATUS.APPROVED,
    isActive: true,
  });

  const filter = {
    isActive: true,
    facilityId: { $in: approvedFacilityIds },
  };

  if (facilityId && mongoose.Types.ObjectId.isValid(facilityId)) {
    const allowed = approvedFacilityIds.some((id) => String(id) === String(facilityId));
    if (!allowed) return [];
    filter.facilityId = facilityId;
  }
  if (activityId && mongoose.Types.ObjectId.isValid(activityId)) {
    filter.activityId = activityId;
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    filter.categoryId = categoryId;
  }
  if (maxPricePaise !== '' && !Number.isNaN(Number(maxPricePaise))) {
    filter['pricing.basePricePaise'] = { $lte: Number(maxPricePaise) };
  }

  return Resource.find(filter)
    .populate('facilityId', 'name slug address.city address.area')
    .populate('activityId', 'name slug bookingModel defaultDurationMinutes')
    .populate('categoryId', 'name slug')
    .sort({ 'pricing.basePricePaise': 1, name: 1 })
    .lean();
};

export const getPublicResourceById = async (resourceId) => {
  if (!mongoose.Types.ObjectId.isValid(resourceId)) {
    throw ApiError.badRequest('Invalid resource identifier', null, 'INVALID_ID');
  }

  const resource = await Resource.findOne({ _id: resourceId, isActive: true })
    .populate('facilityId', 'name slug address operatingHours bookingPolicy approvalStatus isActive')
    .populate('activityId', 'name slug bookingModel defaultDurationMinutes minParticipants maxParticipants')
    .populate('categoryId', 'name slug')
    .lean();

  if (
    !resource ||
    !resource.facilityId ||
    resource.facilityId.approvalStatus !== FACILITY_APPROVAL_STATUS.APPROVED ||
    !resource.facilityId.isActive
  ) {
    throw ApiError.notFound('Resource not found', 'RESOURCE_NOT_FOUND');
  }

  return resource;
};
