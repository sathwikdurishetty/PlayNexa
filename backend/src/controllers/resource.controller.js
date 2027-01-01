import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as resourceService from '../services/resource.service.js';
import * as availabilityService from '../services/availability.service.js';

export const getResources = asyncHandler(async (req, res) => {
  const resources = await resourceService.listPublicResources(req.query);
  return ApiResponse.ok(res, { resources }, 'Resources retrieved');
});

export const getResourceById = asyncHandler(async (req, res) => {
  const resource = await resourceService.getPublicResourceById(req.params.id);
  return ApiResponse.ok(res, { resource }, 'Resource retrieved');
});

export const getResourceAvailability = asyncHandler(async (req, res) => {
  const availability = await availabilityService.getResourceAvailability({
    resourceId: req.params.id,
    dateStr: req.query.date,
  });
  return ApiResponse.ok(res, availability, 'Resource availability retrieved');
});
