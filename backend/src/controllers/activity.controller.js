import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as activityService from '../services/activity.service.js';

export const getActivities = asyncHandler(async (req, res) => {
  const activities = await activityService.listPublicActivities(req.query);
  return ApiResponse.ok(res, { activities }, 'Activities retrieved');
});

export const getActivityById = asyncHandler(async (req, res) => {
  const details = await activityService.getPublicActivityById(req.params.id);
  return ApiResponse.ok(res, details, 'Activity retrieved');
});
