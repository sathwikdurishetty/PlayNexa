import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as membershipService from '../services/membership.service.js';

const getCtx = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

export const listPlans = asyncHandler(async (req, res) => {
  const plans = await membershipService.listMembershipPlans({
    includeInactive: req.query.includeInactive === 'true',
    facilityId: req.query.facilityId || '',
  });
  return ApiResponse.ok(res, { plans }, 'Membership plans retrieved');
});

export const createPlan = asyncHandler(async (req, res) => {
  const plan = await membershipService.createMembershipPlan(req.user, req.body, getCtx(req));
  return ApiResponse.created(res, { plan }, 'Membership plan created');
});

export const updatePlan = asyncHandler(async (req, res) => {
  const plan = await membershipService.updateMembershipPlan(
    req.user,
    req.params.id,
    req.body,
    getCtx(req)
  );
  return ApiResponse.ok(res, { plan }, 'Membership plan updated');
});

export const getMyMemberships = asyncHandler(async (req, res) => {
  const memberships = await membershipService.listCustomerMemberships(req.auth.userId);
  return ApiResponse.ok(res, { memberships }, 'Customer memberships retrieved');
});

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const order = await membershipService.createMembershipOrder({
    customerId: req.auth.userId,
    planId: req.body.planId,
  });
  if (order.reused) {
    return ApiResponse.ok(res, order, 'Active membership payment order retrieved');
  }
  return ApiResponse.created(res, order, 'Membership payment order created');
});

export const verifyPurchase = asyncHandler(async (req, res) => {
  const result = await membershipService.verifyMembershipPurchase(
    {
      customerId: req.auth.userId,
      orderId: req.body.orderId,
    },
    getCtx(req)
  );
  return ApiResponse.ok(res, result, result.message || 'Membership verification complete');
});
