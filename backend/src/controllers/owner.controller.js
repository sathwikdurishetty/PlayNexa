import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as ownerService from '../services/owner.service.js';

const getCtx = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

export const registerPartner = asyncHandler(async (req, res) => {
  const result = await ownerService.registerFacilityOwner(req.body, getCtx(req));
  return ApiResponse.created(
    res,
    result,
    'Partner account created. Please verify your email using the OTP sent to your inbox.'
  );
});

export const registerStaff = asyncHandler(async (req, res) => {
  const result = await ownerService.registerStaffRequest(
    req.body,
    { ...getCtx(req), password: req.body.password }
  );
  return ApiResponse.created(
    res,
    result,
    'Staff registration submitted. Verify your email OTP and await approval from your facility owner.'
  );
});

export const submitFacility = asyncHandler(async (req, res) => {
  const facility = await ownerService.submitPartnerFacility(req.user, req.body, getCtx(req));
  return ApiResponse.created(
    res,
    { facility },
    'Facility submitted for Super Admin review. It will accept bookings once approved.'
  );
});

export const getOverview = asyncHandler(async (req, res) => {
  const overview = await ownerService.getOwnerDashboardOverview(req.user);
  return ApiResponse.ok(res, overview, 'Owner dashboard retrieved');
});

export const updateFacility = asyncHandler(async (req, res) => {
  const facility = await ownerService.updateOwnedFacility(req.user, req.params.facilityId, req.body, getCtx(req));
  return ApiResponse.ok(res, { facility }, 'Facility updated');
});

export const addCourt = asyncHandler(async (req, res) => {
  const court = await ownerService.addCourtToOwnedFacility(req.user, req.params.facilityId, req.body, getCtx(req));
  return ApiResponse.created(res, { court }, 'Court added to facility');
});

export const updateCourt = asyncHandler(async (req, res) => {
  const court = await ownerService.updateOwnedCourt(req.user, req.params.resourceId, req.body, getCtx(req));
  return ApiResponse.ok(res, { court }, 'Court updated');
});

export const verifyCheckIn = asyncHandler(async (req, res) => {
  const result = await ownerService.verifyOwnerQrCheckIn(req.user, req.body, getCtx(req));
  return ApiResponse.ok(res, result, 'Check-in verified');
});

export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await ownerService.cancelOwnedFacilityBooking(
    req.user,
    req.params.bookingId,
    req.body?.reason,
    getCtx(req)
  );
  return ApiResponse.ok(res, { booking }, 'Booking cancelled');
});

export const listStaff = asyncHandler(async (req, res) => {
  const staff = await ownerService.listFacilityStaff(req.user);
  return ApiResponse.ok(res, { staff }, 'Facility staff retrieved');
});

export const addStaff = asyncHandler(async (req, res) => {
  const staff = await ownerService.createFacilityStaff(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { staff }, 'Facility staff created');
});

export const decideStaff = asyncHandler(async (req, res) => {
  const staff = await ownerService.decideStaffRequest(
    req.user,
    req.params.staffId,
    req.body,
    getCtx(req)
  );
  return ApiResponse.ok(res, { staff }, 'Staff status updated');
});
