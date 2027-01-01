import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as adminService from '../services/admin.service.js';
import * as analyticsService from '../services/analytics.service.js';

const getCtx = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

export const getOverview = asyncHandler(async (_req, res) => {
  const overview = await analyticsService.getPlatformOverview();
  return ApiResponse.ok(res, overview, 'Platform overview retrieved');
});

export const getUtilization = asyncHandler(async (req, res) => {
  const utilization = await analyticsService.getResourceUtilizationAnalytics({ days: req.query.days });
  return ApiResponse.ok(res, { utilization }, 'Resource utilization analytics retrieved');
});

// Customers
export const listCustomers = asyncHandler(async (req, res) => {
  const result = await adminService.listCustomers(req.query);
  return ApiResponse.ok(res, { customers: result.customers }, 'Customers retrieved', result.pagination);
});

export const listOwners = asyncHandler(async (_req, res) => {
  const owners = await adminService.listFacilityOwners();
  return ApiResponse.ok(res, { owners }, 'Facility owners retrieved');
});

export const setFacilityApproval = asyncHandler(async (req, res) => {
  const facility = await adminService.updateFacilityApproval(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { facility }, 'Facility approval updated');
});

export const setCustomerStatus = asyncHandler(async (req, res) => {
  const customer = await adminService.updateCustomerStatus(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { customer }, 'Customer status updated');
});

// Categories
export const listCategories = asyncHandler(async (_req, res) => {
  const categories = await adminService.listAllCategories();
  return ApiResponse.ok(res, { categories }, 'Categories retrieved');
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await adminService.createCategory(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { category }, 'Sports category created');
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await adminService.updateCategory(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { category }, 'Sports category updated');
});

// Facilities
export const listFacilities = asyncHandler(async (req, res) => {
  const facilities = await adminService.listAllFacilities(req.query);
  return ApiResponse.ok(res, { facilities }, 'Facilities retrieved');
});

export const createFacility = asyncHandler(async (req, res) => {
  const facility = await adminService.createFacility(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { facility }, 'Facility created');
});

export const updateFacility = asyncHandler(async (req, res) => {
  const facility = await adminService.updateFacility(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { facility }, 'Facility updated');
});

// Activities
export const listActivities = asyncHandler(async (req, res) => {
  const activities = await adminService.listAllActivities(req.query);
  return ApiResponse.ok(res, { activities }, 'Activities retrieved');
});

export const createActivity = asyncHandler(async (req, res) => {
  const activity = await adminService.createActivity(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { activity }, 'Activity created');
});

export const updateActivity = asyncHandler(async (req, res) => {
  const activity = await adminService.updateActivity(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { activity }, 'Activity updated');
});

// Resources
export const listResources = asyncHandler(async (req, res) => {
  const resources = await adminService.listAllResources(req.query);
  return ApiResponse.ok(res, { resources }, 'Resources retrieved');
});

export const createResource = asyncHandler(async (req, res) => {
  const resource = await adminService.createResource(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { resource }, 'Resource created');
});

export const updateResource = asyncHandler(async (req, res) => {
  const resource = await adminService.updateResource(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { resource }, 'Resource updated');
});

// Reviews, Audit Logs, Settings
export const listReviews = asyncHandler(async (_req, res) => {
  const reviews = await adminService.listAllReviews();
  return ApiResponse.ok(res, { reviews }, 'Reviews retrieved');
});

export const moderateReview = asyncHandler(async (req, res) => {
  const review = await adminService.updateReviewVisibility(req.user, req.params.id, req.body, getCtx(req));
  return ApiResponse.ok(res, { review }, 'Review visibility updated');
});

export const listAuditLogs = asyncHandler(async (req, res) => {
  const result = await adminService.listAuditLogs(req.query);
  return ApiResponse.ok(res, { logs: result.logs }, 'Audit logs retrieved', result.pagination);
});

export const getSettings = asyncHandler(async (_req, res) => {
  const settings = await adminService.getPlatformSettings();
  return ApiResponse.ok(res, { settings }, 'Platform settings retrieved');
});

export const updateSettings = asyncHandler(async (req, res) => {
  const settings = await adminService.updatePlatformSettings(req.user, req.body, getCtx(req));
  return ApiResponse.ok(res, { settings }, 'Platform settings updated');
});
