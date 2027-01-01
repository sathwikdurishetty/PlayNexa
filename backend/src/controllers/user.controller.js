import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as userService from '../services/user.service.js';

export const getMe = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfile(req.auth.userId);
  return ApiResponse.ok(res, { user }, 'Profile retrieved');
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await userService.updateUserProfile(req.auth.userId, req.body, {
    ipAddress: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });
  return ApiResponse.ok(res, { user }, 'Profile updated');
});

export const getSavedFacilities = asyncHandler(async (req, res) => {
  const facilities = await userService.getSavedFacilities(req.auth.userId);
  return ApiResponse.ok(res, { facilities }, 'Saved facilities retrieved');
});

export const saveFacility = asyncHandler(async (req, res) => {
  const facilities = await userService.toggleSavedFacility(req.auth.userId, req.params.facilityId, true);
  return ApiResponse.ok(res, { facilities }, 'Facility saved');
});

export const unsaveFacility = asyncHandler(async (req, res) => {
  const facilities = await userService.toggleSavedFacility(req.auth.userId, req.params.facilityId, false);
  return ApiResponse.ok(res, { facilities }, 'Facility removed from saved');
});
