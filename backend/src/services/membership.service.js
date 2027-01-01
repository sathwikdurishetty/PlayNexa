import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { MembershipPlan } from '../models/MembershipPlan.model.js';
import { UserMembership } from '../models/UserMembership.model.js';
import { Payment } from '../models/Payment.model.js';
import { User } from '../models/User.model.js';
import { PAYMENT_STATUS, ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import {
  getCashfreeClient,
  getCashfreeCredentials,
  getCashfreeNotifyUrl,
} from './cashfree.client.js';
import { sanitizeCashfreePhone, verifyAndFinalizeCashfreeOrder } from './payment.service.js';
import { recordAudit } from './audit.service.js';

export const listMembershipPlans = async ({ includeInactive = false, facilityId = '' } = {}) => {
  const filter = {};
  if (!includeInactive) filter.isActive = true;
  if (facilityId) filter.facilityId = facilityId;

  return MembershipPlan.find(filter)
    .populate('facilityId', 'name slug')
    .populate('eligibleCategoryIds', 'name slug')
    .sort({ pricePaise: 1 })
    .lean();
};

export const createMembershipPlan = async (adminUser, data, reqCtx = {}) => {
  const plan = await MembershipPlan.create({
    facilityId: data.facilityId || null,
    name: data.name,
    tier: data.tier || 'basic',
    description: data.description || '',
    pricePaise: data.pricePaise,
    durationDays: data.durationDays || 30,
    discountPercent: data.discountPercent ?? 10,
    eligibleCategoryIds: data.eligibleCategoryIds || [],
    benefits: data.benefits || [],
    isActive: data.isActive !== undefined ? data.isActive : true,
  });

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'membership_plan_created',
    targetCollection: 'membershipplans',
    targetId: plan._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
  });

  return plan;
};

export const updateMembershipPlan = async (adminUser, planId, data, reqCtx = {}) => {
  const plan = await MembershipPlan.findByIdAndUpdate(
    planId,
    { $set: data },
    { new: true, runValidators: true }
  );
  if (!plan) throw ApiError.notFound('Membership plan not found', 'PLAN_NOT_FOUND');

  await recordAudit({
    actorId: adminUser._id,
    actorRole: adminUser.role,
    action: 'membership_plan_updated',
    targetCollection: 'membershipplans',
    targetId: plan._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
  });
  return plan;
};

export const listCustomerMemberships = async (customerId) => {
  await UserMembership.updateMany(
    { customerId, status: 'active', expiresAt: { $lte: new Date() } },
    { $set: { status: 'expired' } }
  );

  return UserMembership.find({ customerId })
    .populate('planId')
    .populate('facilityId', 'name slug')
    .sort({ createdAt: -1 })
    .lean();
};

export const activateMembershipFromPayment = async (payment, session = null) => {
  if (!payment || !payment.membershipPlanId) return null;

  const existing = await UserMembership.findOne({ paymentId: payment._id }).session(session);
  if (existing) return existing;

  const plan = await MembershipPlan.findById(payment.membershipPlanId).session(session);
  if (!plan) throw ApiError.notFound('Membership plan not found', 'PLAN_NOT_FOUND');

  const startsAt = new Date();
  const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400000);

  const [sub] = await UserMembership.create(
    [
      {
        customerId: payment.customerId,
        planId: plan._id,
        facilityId: plan.facilityId || null,
        paymentId: payment._id,
        status: 'active',
        startsAt,
        expiresAt,
      },
    ],
    session ? { session } : {}
  );

  await Payment.updateOne(
    { _id: payment._id },
    { $set: { userMembershipId: sub._id } },
    session ? { session } : {}
  );

  return sub;
};

export const createMembershipOrder = async ({ customerId, planId }) => {
  const plan = await MembershipPlan.findOne({ _id: planId, isActive: true });
  if (!plan) {
    throw ApiError.notFound('Active membership plan not found', 'PLAN_NOT_FOUND');
  }

  const orderAmountInr = Number((plan.pricePaise / 100).toFixed(2));
  const formatMembershipOrder = (paymentDoc, reused = false) => ({
    order_id: paymentDoc.cashfreeOrderId,
    payment_session_id: paymentDoc.cashfreePaymentSessionId,
    order_amount: Number((paymentDoc.amountPaise / 100).toFixed(2)),
    order_currency: paymentDoc.currency || 'INR',
    environment: getCashfreeCredentials().environment,
    paymentId: paymentDoc._id,
    plan,
    reused,
  });

  const existingPending = await Payment.findOne({
    customerId,
    membershipPlanId: plan._id,
    purpose: 'membership',
    status: PAYMENT_STATUS.PENDING,
  });
  if (existingPending) {
    if (existingPending.gateway === 'cashfree' && existingPending.cashfreePaymentSessionId) {
      return formatMembershipOrder(existingPending, true);
    }
    throw ApiError.conflict(
      'An active payment order already exists for this membership plan',
      null,
      'ACTIVE_PAYMENT_ORDER_EXISTS'
    );
  }

  const customerDoc = await User.findById(customerId).select('fullName email phone').lean();
  if (!customerDoc) {
    throw ApiError.notFound('Customer account not found', 'USER_NOT_FOUND');
  }

  const cashfreeOrderId = `CF_MEM_${String(plan._id).slice(-6)}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const cashfreeClient = getCashfreeClient();

  let cfOrderData;
  try {
    const response = await cashfreeClient.PGCreateOrder({
      order_id: cashfreeOrderId,
      order_amount: orderAmountInr,
      order_currency: 'INR',
      customer_details: {
        customer_id: String(customerId),
        customer_name: customerDoc.fullName || 'PlayNexa Member',
        customer_email: customerDoc.email,
        customer_phone: sanitizeCashfreePhone(customerDoc.phone),
      },
      order_meta: {
        return_url: `${env.CLIENT_URL}/checkout?planId=${encodeURIComponent(String(plan._id))}&order_id={order_id}`,
        notify_url: getCashfreeNotifyUrl(),
      },
      order_note: `PlayNexa membership ${plan.name}`,
    });
    cfOrderData = response?.data || response;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const providerMessage =
      err?.response?.data?.message || err?.message || 'Cashfree membership order failed';
    throw new ApiError(502, `Cashfree gateway error: ${providerMessage}`, {
      code: 'CASHFREE_ORDER_FAILED',
    });
  }

  if (!cfOrderData?.order_id || !cfOrderData?.payment_session_id) {
    throw ApiError(502, 'Cashfree response missing order_id or payment_session_id', {
      code: 'CASHFREE_INVALID_RESPONSE',
    });
  }

  let payment;
  try {
    payment = await Payment.create({
      membershipPlanId: plan._id,
      customerId,
      facilityId: plan.facilityId || null,
      purpose: 'membership',
      gateway: 'cashfree',
      method: 'cashfree',
      cashfreeOrderId: cfOrderData.order_id,
      cashfreeCfOrderId: cfOrderData.cf_order_id ? String(cfOrderData.cf_order_id) : null,
      cashfreePaymentSessionId: cfOrderData.payment_session_id,
      amountPaise: plan.pricePaise,
      currency: cfOrderData.order_currency || 'INR',
      status: PAYMENT_STATUS.PENDING,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const winner = await Payment.findOne({
        customerId,
        membershipPlanId: plan._id,
        purpose: 'membership',
        status: PAYMENT_STATUS.PENDING,
      });
      if (winner?.gateway === 'cashfree' && winner.cashfreePaymentSessionId) {
        return formatMembershipOrder(winner, true);
      }
      if (winner) {
        throw ApiError.conflict(
          'An active payment order already exists for this membership plan',
          null,
          'ACTIVE_PAYMENT_ORDER_EXISTS'
        );
      }
    }
    throw err;
  }

  return formatMembershipOrder(payment, false);
};

export const verifyMembershipPurchase = async ({ customerId, orderId }, reqCtx = {}) =>
  verifyAndFinalizeCashfreeOrder({ customerId, orderId, purpose: 'membership' }, reqCtx);
