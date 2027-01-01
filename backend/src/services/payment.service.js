import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Booking } from '../models/Booking.model.js';
import { Facility } from '../models/Facility.model.js';
import { PlatformSetting } from '../models/PlatformSetting.model.js';
import { Payment } from '../models/Payment.model.js';
import { Refund } from '../models/Refund.model.js';
import { User } from '../models/User.model.js';
import { UserMembership } from '../models/UserMembership.model.js';
import { BOOKING_STATUS, PAYMENT_STATUS, ROLES } from '../config/constants.js';
import { ApiError } from '../utils/ApiError.js';
import { runWithTransactionRetry } from '../utils/transaction.util.js';
import {
  getCashfreeClient,
  getCashfreeCredentials,
  getCashfreeNotifyUrl,
  verifyCashfreeWebhookSignature,
} from './cashfree.client.js';
import { dispatchNotification } from './notification.service.js';
import { sendBookingConfirmationWithQrEmail } from './bookingEmail.service.js';
import { recordAudit } from './audit.service.js';

let bookingConfirmedHook = null;
let membershipPaidHook = null;

export const registerBookingConfirmedHook = (fn) => {
  bookingConfirmedHook = fn;
};

export const registerMembershipPaidHook = (fn) => {
  membershipPaidHook = fn;
};

export const sanitizeCashfreePhone = (rawPhone) => {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '9999999999';
};

const extractCashfreeMethodGroup = (paymentEntity) => {
  const rawGroup = paymentEntity?.payment_group || '';
  if (rawGroup) return String(rawGroup).toLowerCase();
  const methodObj = paymentEntity?.payment_method;
  if (methodObj && typeof methodObj === 'object') {
    const firstKey = Object.keys(methodObj)[0];
    if (firstKey) return String(firstKey).toLowerCase();
  }
  return 'cashfree';
};

const formatCashfreeOrderResponse = ({ payment, booking = null, plan = null, reused = false }) => ({
  order_id: payment.cashfreeOrderId,
  payment_session_id: payment.cashfreePaymentSessionId,
  cf_order_id: payment.cashfreeCfOrderId || null,
  order_amount: Number((payment.amountPaise / 100).toFixed(2)),
  order_currency: payment.currency || 'INR',
  environment: getCashfreeCredentials().environment,
  paymentId: payment._id,
  bookingId: booking?._id || payment.bookingId || null,
  bookingReference: booking?.bookingReference || null,
  bookingStatus: booking?.status || null,
  membershipPlanId: plan?._id || payment.membershipPlanId || null,
  reused,
});

/**
 * Finalizes a verified Cashfree payment inside a MongoDB transaction.
 * Used identically by both active checkout verification and verified webhooks.
 */
const finalizeVerifiedCashfreePayment = async ({
  payment,
  gatewayPaymentId,
  paymentMethod = 'cashfree',
  webhookEventKey = null,
}) => {
  const result = await runWithTransactionRetry(async (session) => {
    const updateOps = {
      $set: {
        cashfreePaymentId: gatewayPaymentId ? String(gatewayPaymentId) : payment.cashfreePaymentId || null,
        method: paymentMethod || 'cashfree',
        signatureVerified: true,
        status: PAYMENT_STATUS.PAID,
        paidAt: new Date(),
        failureReason: null,
      },
    };
    if (webhookEventKey) {
      updateOps.$addToSet = { webhookEventIds: webhookEventKey };
    }

    const updatedPayment = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.FAILED] } },
      updateOps,
      { session, new: true }
    );

    if (!updatedPayment) {
      const latestPayment = await Payment.findById(payment._id).session(session);
      if (webhookEventKey && latestPayment && !latestPayment.webhookEventIds.includes(webhookEventKey)) {
        await Payment.updateOne(
          { _id: payment._id },
          { $addToSet: { webhookEventIds: webhookEventKey } },
          { session }
        );
      }
      const existingBooking = payment.bookingId
        ? await Booking.findById(payment.bookingId).session(session)
        : null;
      const existingMembership = payment.purpose === 'membership'
        ? await UserMembership.findOne({ paymentId: payment._id }).session(session)
        : null;

      return {
        payment: latestPayment || payment,
        booking: existingBooking,
        membership: existingMembership,
        qrCredential: null,
        alreadyProcessed: true,
      };
    }

    let updatedBooking = null;
    let qrCredential = null;
    let membership = null;
    let inactiveBookingStatus = null;

    if (payment.purpose === 'booking' && payment.bookingId) {
      updatedBooking = await Booking.findOneAndUpdate(
        { _id: payment.bookingId, status: BOOKING_STATUS.PENDING_PAYMENT },
        {
          $set: {
            status: BOOKING_STATUS.CONFIRMED,
            holdExpiresAt: null,
          },
        },
        { session, new: true }
      );

      if (!updatedBooking) {
        const currentBooking = await Booking.findById(payment.bookingId).session(session);
        if (
          currentBooking &&
          [BOOKING_STATUS.CONFIRMED, BOOKING_STATUS.CHECKED_IN, BOOKING_STATUS.COMPLETED].includes(
            currentBooking.status
          )
        ) {
          updatedBooking = currentBooking;
        } else if (currentBooking) {
          inactiveBookingStatus = currentBooking.status;
          await Payment.updateOne(
            { _id: payment._id },
            {
              $set: {
                failureReason: `Payment captured after booking became '${currentBooking.status}'; requires refund review`,
              },
            },
            { session }
          );
        }
      }

      if (bookingConfirmedHook && updatedBooking) {
        qrCredential = await bookingConfirmedHook(updatedBooking, session);
      }
    } else if (payment.purpose === 'membership' && membershipPaidHook) {
      membership = await membershipPaidHook(updatedPayment, session);
    }

    return {
      payment: updatedPayment,
      booking: updatedBooking,
      inactiveBookingStatus,
      membership,
      qrCredential,
      alreadyProcessed: false,
    };
  });

  if (!result.alreadyProcessed && result.inactiveBookingStatus) {
    await recordAudit({
      actorId: payment.customerId,
      actorRole: ROLES.CUSTOMER,
      action: 'late_cashfree_payment_for_inactive_booking',
      targetCollection: 'payments',
      targetId: result.payment._id,
      metadata: {
        bookingId: payment.bookingId,
        bookingStatus: result.inactiveBookingStatus,
        cashfreeOrderId: result.payment.cashfreeOrderId,
      },
    });
  }

  if (!result.alreadyProcessed) {
    if (result.booking) {
      await dispatchNotification({
        userId: payment.customerId,
        type: 'booking_confirmed',
        channel: 'in_app',
        title: `Booking Confirmed · ${result.booking.bookingReference}`,
        message: `Your Cashfree payment of ₹${Math.round(payment.amountPaise / 100)} is verified and your PlayNexa QR pass is ready.`,
        metadata: { bookingId: result.booking._id, paymentId: result.payment._id },
      });

      const emailStatusResult = await sendBookingConfirmationWithQrEmail(result.booking._id);
      if (emailStatusResult?.status) {
        result.emailDelivery = emailStatusResult;
      }

      await recordAudit({
        actorId: payment.customerId,
        actorRole: ROLES.CUSTOMER,
        action: 'cashfree_payment_verified_booking_confirmed',
        targetCollection: 'payments',
        targetId: result.payment._id,
        metadata: {
          bookingId: result.booking._id,
          cashfreeOrderId: result.payment.cashfreeOrderId,
          amountPaise: result.payment.amountPaise,
        },
      });
    } else if (result.membership) {
      await dispatchNotification({
        userId: payment.customerId,
        type: 'membership_confirmed',
        channel: 'both',
        title: 'PlayNexa Membership Activated',
        message: 'Your membership payment is verified! Member discounts apply automatically at booking checkout.',
        metadata: { membershipId: result.membership._id, paymentId: result.payment._id },
      });

      await recordAudit({
        actorId: payment.customerId,
        actorRole: ROLES.CUSTOMER,
        action: 'cashfree_membership_purchased',
        targetCollection: 'usermemberships',
        targetId: result.membership._id,
        metadata: { cashfreeOrderId: result.payment.cashfreeOrderId },
      });
    }
  }

  return result;
};

export const createCashfreeBookingOrder = async ({ customerId, bookingId }, reqCtx = {}) => {
  const booking = await Booking.findById(bookingId);
  if (!booking) {
    throw ApiError.notFound('Booking not found', 'BOOKING_NOT_FOUND');
  }
  if (String(booking.customerId) !== String(customerId)) {
    throw ApiError.forbidden('You cannot pay for another customer booking', 'BOOKING_FORBIDDEN');
  }
  if (booking.status !== BOOKING_STATUS.PENDING_PAYMENT) {
    throw ApiError.conflict(`Booking is already '${booking.status}'`, null, 'INVALID_BOOKING_STATUS');
  }
  if (booking.holdExpiresAt && booking.holdExpiresAt.getTime() <= Date.now()) {
    throw ApiError.conflict('Booking hold has expired. Please select a slot again.', null, 'HOLD_EXPIRED');
  }

  const existingPending = await Payment.findOne({
    bookingId: booking._id,
    purpose: 'booking',
    status: PAYMENT_STATUS.PENDING,
  });

  if (existingPending) {
    if (existingPending.gateway === 'cashfree' && existingPending.cashfreePaymentSessionId) {
      return formatCashfreeOrderResponse({ payment: existingPending, booking, reused: true });
    }
    throw ApiError.conflict(
      'An active payment order already exists for this booking',
      null,
      'ACTIVE_PAYMENT_ORDER_EXISTS'
    );
  }

  const amountPaise = Number(booking.pricingBreakdown?.finalPaise);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw ApiError.badRequest('Booking amount must be greater than zero', null, 'INVALID_BOOKING_AMOUNT');
  }

  const orderAmountInr = Number((amountPaise / 100).toFixed(2));
  const currency = booking.pricingBreakdown?.currency || 'INR';

  const [customerDoc, facilityDoc, settingsDoc] = await Promise.all([
    User.findById(customerId).select('fullName email phone').lean(),
    Facility.findById(booking.facilityId).select('commissionPercent').lean(),
    PlatformSetting.findOne({ key: 'global' }).select('defaultCommissionPercent').lean(),
  ]);

  if (!customerDoc) {
    throw ApiError.notFound('Customer account not found', 'USER_NOT_FOUND');
  }

  const uniqueSuffix = crypto.randomBytes(4).toString('hex').toUpperCase();
  const safeRef = String(booking.bookingReference || 'BK').replace(/[^A-Za-z0-9_-]/g, '');
  const cashfreeOrderId = `CF_${safeRef}_${uniqueSuffix}`.slice(0, 45);

  const cashfreeClient = getCashfreeClient();

  let cfOrderData;
  try {
    const response = await cashfreeClient.PGCreateOrder({
      order_id: cashfreeOrderId,
      order_amount: orderAmountInr,
      order_currency: currency,
      customer_details: {
        customer_id: String(customerId),
        customer_name: customerDoc.fullName || 'PlayNexa Player',
        customer_email: customerDoc.email,
        customer_phone: sanitizeCashfreePhone(customerDoc.phone),
      },
      order_meta: {
        return_url: `${env.CLIENT_URL}/checkout?bookingId=${encodeURIComponent(String(booking._id))}&order_id={order_id}`,
        notify_url: getCashfreeNotifyUrl(),
      },
      order_note: `PlayNexa court reservation ${booking.bookingReference}`,
    });
    cfOrderData = response?.data || response;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const providerMessage =
      err?.response?.data?.message || err?.message || 'Cashfree order creation failed';
    throw new ApiError(502, `Cashfree gateway error: ${providerMessage}`, {
      code: 'CASHFREE_ORDER_FAILED',
    });
  }

  if (!cfOrderData?.order_id || !cfOrderData?.payment_session_id) {
    throw new ApiError(
      502,
      'Cashfree order response did not include order_id and payment_session_id',
      { code: 'CASHFREE_INVALID_RESPONSE' }
    );
  }

  const commissionRate = facilityDoc?.commissionPercent ?? settingsDoc?.defaultCommissionPercent ?? 10;
  const commissionPaise = Math.round((amountPaise * commissionRate) / 100);
  const ownerPayoutPaise = Math.max(amountPaise - commissionPaise, 0);

  let payment;
  try {
    payment = await Payment.create({
      bookingId: booking._id,
      customerId,
      facilityId: booking.facilityId,
      purpose: 'booking',
      gateway: 'cashfree',
      method: 'cashfree',
      cashfreeOrderId: cfOrderData.order_id,
      cashfreeCfOrderId: cfOrderData.cf_order_id ? String(cfOrderData.cf_order_id) : null,
      cashfreePaymentSessionId: cfOrderData.payment_session_id,
      amountPaise,
      commissionPaise,
      ownerPayoutPaise,
      currency: cfOrderData.order_currency || currency,
      status: PAYMENT_STATUS.PENDING,
    });
  } catch (err) {
    if (err?.code === 11000) {
      const winner = await Payment.findOne({
        bookingId: booking._id,
        purpose: 'booking',
        status: PAYMENT_STATUS.PENDING,
      });
      if (winner?.gateway === 'cashfree' && winner.cashfreePaymentSessionId) {
        return formatCashfreeOrderResponse({ payment: winner, booking, reused: true });
      }
      if (winner) {
        throw ApiError.conflict(
          'An active payment order already exists for this booking',
          null,
          'ACTIVE_PAYMENT_ORDER_EXISTS'
        );
      }
    }
    throw err;
  }

  await recordAudit({
    actorId: customerId,
    actorRole: ROLES.CUSTOMER,
    action: 'cashfree_order_created',
    targetCollection: 'payments',
    targetId: payment._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
    metadata: {
      bookingId: booking._id,
      cashfreeOrderId: payment.cashfreeOrderId,
      amountPaise,
    },
  });

  return formatCashfreeOrderResponse({ payment, booking, reused: false });
};

/**
 * Server-side payment verification against Cashfree Orders & Payments APIs.
 * Never trusts frontend payment reports as proof.
 */
export const verifyAndFinalizeCashfreeOrder = async (
  { customerId, orderId, purpose = null },
  reqCtx = {}
) => {
  const filter = { cashfreeOrderId: orderId, ...(purpose ? { purpose } : {}) };
  const payment = await Payment.findOne(filter);
  if (!payment) {
    throw ApiError.notFound('Cashfree payment order not found', 'PAYMENT_NOT_FOUND');
  }
  if (String(payment.customerId) !== String(customerId)) {
    throw ApiError.forbidden('Unauthorized payment verification attempt', 'PAYMENT_FORBIDDEN');
  }

  // Idempotent return if already confirmed
  if (payment.status === PAYMENT_STATUS.PAID) {
    const [booking, membership] = await Promise.all([
      payment.bookingId ? Booking.findById(payment.bookingId) : null,
      payment.purpose === 'membership' ? UserMembership.findOne({ paymentId: payment._id }) : null,
    ]);
    return {
      verified: true,
      status: 'paid',
      terminalStatus: 'SUCCESS',
      message: 'Payment already verified',
      payment,
      booking,
      membership,
      alreadyProcessed: true,
    };
  }

  const cashfreeClient = getCashfreeClient();

  let orderEntity;
  let orderPayments = [];
  try {
    const [orderRes, paymentsRes] = await Promise.all([
      cashfreeClient.PGFetchOrder(orderId),
      cashfreeClient.PGOrderFetchPayments(orderId),
    ]);
    orderEntity = orderRes?.data || orderRes;
    const rawPayments = paymentsRes?.data || paymentsRes;
    orderPayments = Array.isArray(rawPayments) ? rawPayments : [];
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const providerMessage =
      err?.response?.data?.message || err?.message || 'Unable to verify order with Cashfree';
    throw new ApiError(502, `Cashfree verification error: ${providerMessage}`, {
      code: 'CASHFREE_VERIFY_FAILED',
    });
  }

  // Verify authoritative order amount & currency against stored DB payment
  const remoteOrderId = orderEntity?.order_id;
  const remoteAmountPaise = Math.round(Number(orderEntity?.order_amount || 0) * 100);
  const remoteCurrency = String(orderEntity?.order_currency || 'INR').toUpperCase();
  const expectedCurrency = String(payment.currency || 'INR').toUpperCase();

  if (remoteOrderId !== orderId || remoteAmountPaise !== payment.amountPaise || remoteCurrency !== expectedCurrency) {
    payment.status = PAYMENT_STATUS.FAILED;
    payment.failureReason = 'Order amount or currency mismatch during Cashfree verification';
    await payment.save();
    throw ApiError.badRequest(
      'Payment amount or currency verification mismatch',
      null,
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }

  const successPayment = orderPayments.find((p) => p?.payment_status === 'SUCCESS');
  const orderStatus = String(orderEntity?.order_status || '').toUpperCase();

  if (successPayment && (orderStatus === 'PAID' || Number(successPayment.payment_amount || orderEntity.order_amount) > 0)) {
    const finalized = await finalizeVerifiedCashfreePayment({
      payment,
      gatewayPaymentId: successPayment.cf_payment_id,
      paymentMethod: extractCashfreeMethodGroup(successPayment),
    });
    return {
      verified: true,
      status: 'paid',
      terminalStatus: 'SUCCESS',
      message: 'Payment verified and confirmed via Cashfree',
      ...finalized,
    };
  }

  const latestAttempt = orderPayments[0] || null;
  const attemptStatus = String(latestAttempt?.payment_status || '').toUpperCase();
  const booking = payment.bookingId ? await Booking.findById(payment.bookingId) : null;

  const terminalFailedStatuses = ['FAILED', 'CANCELLED', 'USER_DROPPED', 'VOID'];
  const terminalExpiredOrderStatuses = ['EXPIRED', 'TERMINATED', 'TERMINATION_REQUESTED'];

  if (
    terminalFailedStatuses.includes(attemptStatus) ||
    terminalExpiredOrderStatuses.includes(orderStatus)
  ) {
    const failureReason =
      latestAttempt?.payment_message ||
      latestAttempt?.error_details?.error_description ||
      `Payment ${attemptStatus || orderStatus || 'failed'} at Cashfree`;

    if (payment.status === PAYMENT_STATUS.PENDING) {
      payment.status = PAYMENT_STATUS.FAILED;
      payment.failureReason = failureReason;
      await payment.save();
    }

    await recordAudit({
      actorId: customerId,
      actorRole: ROLES.CUSTOMER,
      action: 'cashfree_payment_not_completed',
      targetCollection: 'payments',
      targetId: payment._id,
      ipAddress: reqCtx.ipAddress,
      userAgent: reqCtx.userAgent,
      metadata: { orderId, attemptStatus, orderStatus },
    });

    return {
      verified: false,
      status: 'failed',
      terminalStatus: attemptStatus || orderStatus,
      message: failureReason,
      payment,
      booking,
      alreadyProcessed: false,
    };
  }

  // Payment is still pending / active / not attempted -> never confirm booking prematurely
  return {
    verified: false,
    status: 'pending',
    terminalStatus: attemptStatus || orderStatus || 'ACTIVE',
    message: 'Payment is pending confirmation at Cashfree. Complete checkout or check status shortly.',
    payment,
    booking,
    alreadyProcessed: false,
  };
};

export const processCashfreeWebhook = async (
  { rawBody, signature, timestamp, body, secretOverride = null },
  reqCtx = {}
) => {
  const isValid = verifyCashfreeWebhookSignature({
    rawBody,
    signature,
    timestamp,
    secretOverride,
  });

  if (!isValid) {
    throw ApiError.unauthorized('Invalid Cashfree webhook signature', 'INVALID_WEBHOOK_SIGNATURE');
  }

  const eventType = String(body?.type || '').toUpperCase();
  const data = body?.data || {};

  // Handle Refund Webhooks
  if (eventType.includes('REFUND') && (data?.refund?.refund_id || data?.refund?.cf_refund_id)) {
    const refundInfo = data.refund;
    const refundStatus = String(refundInfo.refund_status || '').toUpperCase();
    const mappedStatus =
      refundStatus === 'SUCCESS'
        ? 'processed'
        : ['FAILED', 'CANCELLED'].includes(refundStatus)
        ? 'failed'
        : 'refund_pending';

    const refundDoc = await Refund.findOneAndUpdate(
      {
        $or: [
          ...(refundInfo.refund_id ? [{ cashfreeRefundId: refundInfo.refund_id }] : []),
          ...(refundInfo.cf_refund_id ? [{ cfRefundId: String(refundInfo.cf_refund_id) }] : []),
        ],
      },
      {
        $set: {
          status: mappedStatus,
          ...(mappedStatus === 'processed' ? { processedAt: new Date() } : {}),
        },
      },
      { new: true }
    );

    if (refundDoc && mappedStatus === 'processed') {
      await Payment.updateOne(
        { _id: refundDoc.paymentId },
        { $set: { status: PAYMENT_STATUS.REFUNDED } }
      );
    }

    return { handled: Boolean(refundDoc), event: eventType, refundStatus: mappedStatus };
  }

  const orderId = data?.order?.order_id;
  if (!orderId) {
    return { handled: false, event: eventType };
  }

  const payment = await Payment.findOne({ cashfreeOrderId: orderId });
  if (!payment) {
    return { handled: false, event: eventType };
  }

  const cfPaymentId = data?.payment?.cf_payment_id ? String(data.payment.cf_payment_id) : '';
  const eventKey = `${eventType}:${cfPaymentId || timestamp || 'no_id'}`;

  if (payment.webhookEventIds.includes(eventKey)) {
    return { handled: true, deduplicated: true, event: eventType };
  }

  // Validate amount & currency against authoritative stored order
  if (data?.order?.order_amount != null) {
    const whAmountPaise = Math.round(Number(data.order.order_amount) * 100);
    const whCurrency = String(data.order.order_currency || 'INR').toUpperCase();
    if (
      whAmountPaise !== payment.amountPaise ||
      whCurrency !== String(payment.currency || 'INR').toUpperCase()
    ) {
      throw ApiError.badRequest(
        'Webhook order amount or currency mismatch',
        null,
        'WEBHOOK_AMOUNT_MISMATCH'
      );
    }
  }

  const paymentStatus = String(data?.payment?.payment_status || '').toUpperCase();

  if (eventType === 'PAYMENT_SUCCESS_WEBHOOK' || paymentStatus === 'SUCCESS') {
    await finalizeVerifiedCashfreePayment({
      payment,
      gatewayPaymentId: cfPaymentId,
      paymentMethod: extractCashfreeMethodGroup(data.payment),
      webhookEventKey: eventKey,
    });
    return { handled: true, event: eventType, status: 'paid' };
  }

  if (
    ['PAYMENT_FAILED_WEBHOOK', 'PAYMENT_USER_DROPPED_WEBHOOK', 'PAYMENT_CHARGES_REFUNDED_WEBHOOK'].includes(eventType) ||
    ['FAILED', 'USER_DROPPED', 'CANCELLED'].includes(paymentStatus)
  ) {
    if (payment.status === PAYMENT_STATUS.PENDING) {
      payment.status = PAYMENT_STATUS.FAILED;
      payment.failureReason =
        data?.payment?.payment_message ||
        data?.error_details?.error_description ||
        `Webhook reported ${paymentStatus || eventType}`;
    }
    payment.webhookEventIds.push(eventKey);
    await payment.save();

    await recordAudit({
      actorId: payment.customerId,
      actorRole: 'system',
      action: 'cashfree_webhook_payment_failed',
      targetCollection: 'payments',
      targetId: payment._id,
      ipAddress: reqCtx.ipAddress,
      userAgent: reqCtx.userAgent,
      metadata: { eventType, orderId },
    });

    return { handled: true, event: eventType, status: 'failed' };
  }

  payment.webhookEventIds.push(eventKey);
  await payment.save();
  return { handled: true, event: eventType, status: payment.status };
};

export const initiatePaymentRefund = async (
  { paymentId, adminUser, reason = 'Refund initiated by Super Admin' },
  reqCtx = {}
) => {
  const payment = await Payment.findById(paymentId);
  if (!payment) {
    throw ApiError.notFound('Payment not found', 'PAYMENT_NOT_FOUND');
  }
  if (payment.status !== PAYMENT_STATUS.PAID) {
    throw ApiError.conflict(`Cannot refund payment with status '${payment.status}'`, null, 'REFUND_NOT_ELIGIBLE');
  }

  const existingRefund = await Refund.findOne({ paymentId: payment._id });
  if (existingRefund) {
    throw ApiError.conflict('Refund has already been initiated for this payment', null, 'DUPLICATE_REFUND');
  }

  if (!payment.cashfreeOrderId) {
    throw ApiError.badRequest(
      'Refund cannot be issued through Cashfree because this legacy payment has no Cashfree order ID',
      null,
      'MISSING_CASHFREE_ORDER_ID'
    );
  }

  const cashfreeClient = getCashfreeClient();
  const refundId = `RF_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`.slice(0, 40);
  const refundAmountInr = Number((payment.amountPaise / 100).toFixed(2));

  let cfRefundData;
  try {
    const response = await cashfreeClient.PGOrderCreateRefund(payment.cashfreeOrderId, {
      refund_id: refundId,
      refund_amount: refundAmountInr,
      refund_note: String(reason || 'Refund initiated by Super Admin').slice(0, 200),
    });
    cfRefundData = response?.data || response;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const providerMessage =
      err?.response?.data?.message || err?.message || 'Cashfree refund request failed';
    throw new ApiError(502, `Cashfree refund failed: ${providerMessage}`, {
      code: 'REFUND_FAILED',
    });
  }

  const cfRefundStatus = String(cfRefundData?.refund_status || 'PENDING').toUpperCase();
  if (['FAILED', 'CANCELLED'].includes(cfRefundStatus)) {
    throw ApiError.badRequest(
      cfRefundData?.status_description || 'Cashfree rejected the refund request',
      null,
      'REFUND_FAILED'
    );
  }

  const localRefundStatus = cfRefundStatus === 'SUCCESS' ? 'processed' : 'refund_pending';
  const localPaymentStatus =
    cfRefundStatus === 'SUCCESS' ? PAYMENT_STATUS.REFUNDED : PAYMENT_STATUS.REFUND_PENDING;

  const refund = await runWithTransactionRetry(async (session) => {
    const [createdRefund] = await Refund.create(
      [
        {
          paymentId: payment._id,
          bookingId: payment.bookingId,
          customerId: payment.customerId,
          facilityId: payment.facilityId,
          gateway: 'cashfree',
          cashfreeRefundId: cfRefundData?.refund_id || refundId,
          cfRefundId: cfRefundData?.cf_refund_id ? String(cfRefundData.cf_refund_id) : null,
          amountPaise: payment.amountPaise,
          reason,
          status: localRefundStatus,
          processedByAdminId: adminUser?._id || null,
          processedAt: cfRefundStatus === 'SUCCESS' ? new Date() : null,
        },
      ],
      { session }
    );

    await Payment.updateOne(
      { _id: payment._id },
      { $set: { status: localPaymentStatus } },
      { session }
    );

    return createdRefund;
  });

  await dispatchNotification({
    userId: payment.customerId,
    type: 'refund_update',
    channel: 'both',
    title: 'Refund Initiated',
    message: `A Cashfree refund of ₹${Math.round(refund.amountPaise / 100)} is ${refund.status.replace('_', ' ')}.`,
    metadata: { refundId: refund._id, paymentId: payment._id },
  });

  await recordAudit({
    actorId: adminUser?._id || null,
    actorRole: adminUser?.role || 'system',
    action: 'cashfree_refund_initiated',
    targetCollection: 'refunds',
    targetId: refund._id,
    ipAddress: reqCtx.ipAddress,
    userAgent: reqCtx.userAgent,
    metadata: {
      cashfreeOrderId: payment.cashfreeOrderId,
      refundId: refund.cashfreeRefundId,
      cfRefundStatus,
    },
  });

  return refund;
};

export const listCustomerPayments = async (customerId) =>
  Payment.find({ customerId })
    .populate('bookingId', 'bookingReference startAt status')
    .populate('facilityId', 'name')
    .sort({ createdAt: -1 })
    .lean();

export const listAllPaymentsAdmin = async () =>
  Payment.find({})
    .populate('customerId', 'fullName email')
    .populate('bookingId', 'bookingReference status')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
