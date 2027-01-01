import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as facilityService from '../services/facility.service.js';

export const getFacilities = asyncHandler(async (req, res) => {
  const result = await facilityService.listPublicFacilities(req.query);
  return ApiResponse.ok(res, { facilities: result.facilities }, 'Facilities retrieved', result.pagination);
});

export const getFacilityBySlugOrId = asyncHandler(async (req, res) => {
  const details = await facilityService.getPublicFacilityDetails(req.params.slugOrId);
  return ApiResponse.ok(res, details, 'Facility details retrieved');
});
