import { ApiResponse } from '../utils/ApiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as paymentService from '../services/payment.service.js';

const getCtx = (req) => ({
  ipAddress: req.ip || '',
  userAgent: req.headers['user-agent'] || '',
});

export const createCashfreeOrder = asyncHandler(async (req, res) => {
  const order = await paymentService.createCashfreeBookingOrder(
    {
      customerId: req.auth.userId,
      bookingId: req.body.bookingId,
    },
    getCtx(req)
  );
  if (order.reused) {
    return ApiResponse.ok(res, order, 'Active Cashfree payment order retrieved');
  }
  return ApiResponse.created(res, order, 'Cashfree payment order created');
});

export const verifyCashfreePayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyAndFinalizeCashfreeOrder(
    {
      customerId: req.auth.userId,
      orderId: req.body.orderId,
      purpose: 'booking',
    },
    getCtx(req)
  );
  return ApiResponse.ok(res, result, result.message || 'Payment verification complete');
});

export const cashfreeWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers['x-webhook-signature'];
  const timestamp = req.headers['x-webhook-timestamp'];
  const result = await paymentService.processCashfreeWebhook(
    {
      rawBody: req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(req.body),
      signature,
      timestamp,
      body: req.body,
    },
    getCtx(req)
  );
  return ApiResponse.ok(res, result, 'Cashfree webhook processed');
});

export const getMyPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.listCustomerPayments(req.auth.userId);
  return ApiResponse.ok(res, { payments }, 'Payment history retrieved');
});

export const getAllPaymentsAdmin = asyncHandler(async (_req, res) => {
  const payments = await paymentService.listAllPaymentsAdmin();
  return ApiResponse.ok(res, { payments }, 'Platform payments retrieved');
});

export const refundPayment = asyncHandler(async (req, res) => {
  const refund = await paymentService.initiatePaymentRefund(
    {
      paymentId: req.params.id,
      adminUser: req.user,
      reason: req.body?.reason,
    },
    getCtx(req)
  );
  return ApiResponse.ok(res, { refund }, 'Refund processed');
});
