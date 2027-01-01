import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { Payment } from '../../src/models/Payment.model.js';
import { MembershipPlan } from '../../src/models/MembershipPlan.model.js';
import { UserMembership } from '../../src/models/UserMembership.model.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';

const signCashfreeWebhook = (timestamp, rawBody, secret) =>
  crypto.createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');

describe('Phase 7 Cashfree Payments, Verification, Webhooks & Refund Integration Tests', () => {
  const app = createApp();
  const TEST_WEBHOOK_SECRET = 'cf_whsec_test_1234567890abcdef';

  let lastCreateOrderPayload = null;

  let mockPaymentState = {
    order_status: 'ACTIVE',
    payment_status: 'PENDING',
    order_amount_override: null,
    refund_status: 'SUCCESS',
  };

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(() => {
    process.env.CASHFREE_CLIENT_ID = 'cf_test_client_id_123';
    process.env.CASHFREE_CLIENT_SECRET = 'cf_test_client_secret_123';
    process.env.CASHFREE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;
    process.env.CASHFREE_ENV = 'SANDBOX';
    delete process.env.PUBLIC_BASE_URL;
    lastCreateOrderPayload = null;

    mockPaymentState = {
      order_status: 'ACTIVE',
      payment_status: 'PENDING',
      order_amount_override: null,
      refund_status: 'SUCCESS',
    };

    setCashfreeClientOverride({
      async PGCreateOrder(opts) {
        lastCreateOrderPayload = opts;
        return {
          data: {
            cf_order_id: 'cf_int_order_9991',
            order_id: opts.order_id,
            order_amount: opts.order_amount,
            order_currency: opts.order_currency,
            payment_session_id: `session_${opts.order_id}`,
            order_status: 'ACTIVE',
          },
        };
      },
      async PGFetchOrder(orderId) {
        const stored = await Payment.findOne({ cashfreeOrderId: orderId }).lean();
        const expectedAmount = stored ? Number((stored.amountPaise / 100).toFixed(2)) : 1500;
        return {
          data: {
            cf_order_id: 'cf_int_order_9991',
            order_id: orderId,
            order_amount: mockPaymentState.order_amount_override ?? expectedAmount,
            order_currency: 'INR',
            order_status: mockPaymentState.order_status,
          },
        };
      },
      async PGOrderFetchPayments(orderId) {
        if (mockPaymentState.payment_status === 'NOT_ATTEMPTED') {
          return { data: [] };
        }
        return {
          data: [
            {
              cf_payment_id: 'cf_pay_test_777',
              order_id: orderId,
              payment_status: mockPaymentState.payment_status,
              payment_amount: mockPaymentState.order_amount_override ?? 1500,
              payment_group: 'upi',
              payment_message:
                mockPaymentState.payment_status === 'SUCCESS'
                  ? 'Transaction Successful'
                  : 'Payment did not complete',
            },
          ],
        };
      },
      async PGOrderCreateRefund(orderId, opts) {
        return {
          data: {
            cf_refund_id: 'cf_rfnd_9911',
            refund_id: opts.refund_id,
            order_id: orderId,
            refund_amount: opts.refund_amount,
            refund_status: mockPaymentState.refund_status,
          },
        };
      },
    });
  });

  afterEach(async () => {
    setCashfreeClientOverride(null);
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const setupBookingScenario = async () => {
    await seedCatalogData();
    await provisionSuperAdmin({
      fullName: 'Pay Admin',
      email: 'pay-admin@playnexa.com',
      password: 'PayAdminPassword1!',
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/admin/login').send({
      email: 'pay-admin@playnexa.com',
      password: 'PayAdminPassword1!',
    });

    const custPayload = {
      fullName: 'Neha Verma',
      email: 'neha@playnexa.test',
      phone: '+91 9849012345',
      password: 'NehaPassword1!',
    };
    await request(app).post('/api/auth/register').send(custPayload);
    const otp = getLastIssuedOtpForTest(custPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: custPayload.email, otp });

    const customerAgent = request.agent(app);
    await customerAgent.post('/api/auth/login').send({
      email: custPayload.email,
      password: custPayload.password,
    });

    const resource = await Resource.findOne({ name: 'Cricket Box Alpha' });
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(16, 0, 0, 0);

    const bookingRes = await customerAgent.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 10,
    });

    return { adminAgent, customerAgent, booking: bookingRes.body.data.booking };
  };

  test('Cashfree verification handles pending, failed, amount mismatch, success, idempotency & refunds', async () => {
    const { adminAgent, customerAgent, booking } = await setupBookingScenario();

    const orderRes = await customerAgent
      .post('/api/payments/cashfree/order')
      .send({ bookingId: booking._id });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.body.data.order_id;
    expect(orderId).toMatch(/^CF_/);
    expect(orderRes.body.data.payment_session_id).toBe(`session_${orderId}`);

    // 1. Pending state at Cashfree keeps booking pending_payment
    mockPaymentState = { order_status: 'ACTIVE', payment_status: 'PENDING' };
    const pendingRes = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(pendingRes.statusCode).toBe(200);
    expect(pendingRes.body.data.verified).toBe(false);
    expect(pendingRes.body.data.status).toBe('pending');
    expect((await Booking.findById(booking._id)).status).toBe('pending_payment');

    // 2. Cancelled / USER_DROPPED state keeps booking unpaid
    mockPaymentState = { order_status: 'ACTIVE', payment_status: 'USER_DROPPED' };
    const droppedRes = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(droppedRes.statusCode).toBe(200);
    expect(droppedRes.body.data.verified).toBe(false);
    expect(droppedRes.body.data.status).toBe('failed');
    expect((await Booking.findById(booking._id)).status).toBe('pending_payment');

    // 3. Amount mismatch from gateway is rejected with 400
    mockPaymentState = { order_status: 'PAID', payment_status: 'SUCCESS', order_amount_override: 1 };
    const mismatchRes = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(mismatchRes.statusCode).toBe(400);
    expect(mismatchRes.body.code).toBe('PAYMENT_AMOUNT_MISMATCH');
    expect((await Booking.findById(booking._id)).status).toBe('pending_payment');

    // 4. Genuine SUCCESS response verifies & confirms booking atomically
    mockPaymentState = {
      order_status: 'PAID',
      payment_status: 'SUCCESS',
      order_amount_override: null,
      refund_status: 'SUCCESS',
    };
    const verifyRes = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.data.verified).toBe(true);
    expect(verifyRes.body.data.booking.status).toBe('confirmed');
    expect(verifyRes.body.data.payment.status).toBe('paid');
    expect(verifyRes.body.data.qrCredential?.qrPayload).toBeTruthy();
    const paymentId = verifyRes.body.data.payment._id;

    // 5. Idempotent repeated verification
    const dupVerify = await customerAgent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(dupVerify.statusCode).toBe(200);
    expect(dupVerify.body.data.alreadyProcessed).toBe(true);

    // 6. Customer blocked from refund; Admin processes refund & duplicates blocked
    const custRefund = await customerAgent
      .post(`/api/payments/${paymentId}/refund`)
      .send({ reason: 'Unauthorized attempt' });
    expect(custRefund.statusCode).toBe(403);

    const adminRefund = await adminAgent
      .post(`/api/payments/${paymentId}/refund`)
      .send({ reason: 'Weather cancellation' });
    expect(adminRefund.statusCode).toBe(200);
    expect(adminRefund.body.data.refund.status).toBe('processed');
    expect(adminRefund.body.data.refund.cashfreeRefundId).toMatch(/^RF_/);

    const dupRefund = await adminAgent
      .post(`/api/payments/${paymentId}/refund`)
      .send({ reason: 'Double refund' });
    expect(dupRefund.statusCode).toBe(409);
  });

  test('Cashfree webhook enforces raw-body Base64 HMAC signature verification, amount check, and deduplication', async () => {
    const { customerAgent, booking } = await setupBookingScenario();
    const orderRes = await customerAgent
      .post('/api/payments/cashfree/order')
      .send({ bookingId: booking._id });
    const orderId = orderRes.body.data.order_id;
    const expectedAmount = orderRes.body.data.order_amount;
    const ts = String(Date.now());

    const webhookBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: expectedAmount,
          order_currency: 'INR',
        },
        payment: {
          cf_payment_id: 'cf_wh_pay_555',
          payment_status: 'SUCCESS',
          payment_group: 'upi',
        },
      },
    });

    // Invalid webhook signature -> 401
    const badWh = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', 'bad_sig')
      .set('x-webhook-timestamp', ts)
      .send(webhookBody);
    expect(badWh.statusCode).toBe(401);

    // Valid webhook signature confirms booking
    const validWhSig = signCashfreeWebhook(ts, webhookBody, TEST_WEBHOOK_SECRET);
    const goodWh = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', validWhSig)
      .set('x-webhook-timestamp', ts)
      .send(webhookBody);
    expect(goodWh.statusCode).toBe(200);
    expect(goodWh.body.data.handled).toBe(true);
    expect((await Booking.findById(booking._id)).status).toBe('confirmed');

    // Replayed identical webhook event is deduplicated idempotently
    const replayWh = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', validWhSig)
      .set('x-webhook-timestamp', ts)
      .send(webhookBody);
    expect(replayWh.statusCode).toBe(200);
    expect(replayWh.body.data.deduplicated).toBe(true);
  });

  test('Membership order sends notify_url, webhook verifies via Client Secret fallback & prevents duplicate activation', async () => {
    const { customerAgent } = await setupBookingScenario();
    const plan = await MembershipPlan.create({
      name: 'Gold Monthly Pass',
      tier: 'premium',
      pricePaise: 99900,
      durationDays: 30,
      discountPercent: 15,
      isActive: true,
    });

    process.env.PUBLIC_BASE_URL = 'https://playnexa.example.com';
    // Leave CASHFREE_WEBHOOK_SECRET empty so Client Secret verifies webhook signature
    process.env.CASHFREE_WEBHOOK_SECRET = '';

    const memOrderRes = await customerAgent
      .post('/api/memberships/purchase/order')
      .send({ planId: String(plan._id) });
    expect(memOrderRes.statusCode).toBe(201);
    expect(memOrderRes.body.data.environment).toBe('SANDBOX');
    expect(lastCreateOrderPayload.order_meta.notify_url).toBe(
      'https://playnexa.example.com/api/payments/webhook'
    );

    // Duplicate membership order creation reuses active pending order idempotently
    const memOrderReuse = await customerAgent
      .post('/api/memberships/purchase/order')
      .send({ planId: String(plan._id) });
    expect(memOrderReuse.statusCode).toBe(200);
    expect(memOrderReuse.body.data.reused).toBe(true);
    expect(memOrderReuse.body.data.order_id).toBe(memOrderRes.body.data.order_id);
    expect(await Payment.countDocuments({ membershipPlanId: plan._id, status: 'pending' })).toBe(1);

    const orderId = memOrderRes.body.data.order_id;
    const orderAmount = memOrderRes.body.data.order_amount;
    const ts = String(Date.now());
    const webhookBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: orderAmount,
          order_currency: 'INR',
        },
        payment: {
          cf_payment_id: 'cf_wh_mem_901',
          payment_status: 'SUCCESS',
          payment_group: 'upi',
        },
      },
    });

    // Reject missing or non-numeric timestamp even with matching HMAC
    const badTsSig = signCashfreeWebhook('not-a-timestamp', webhookBody, process.env.CASHFREE_CLIENT_SECRET);
    const badTsRes = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', badTsSig)
      .set('x-webhook-timestamp', 'not-a-timestamp')
      .send(webhookBody);
    expect(badTsRes.statusCode).toBe(401);

    // Valid signature using CASHFREE_CLIENT_SECRET confirms membership once
    const clientSecretSig = signCashfreeWebhook(ts, webhookBody, process.env.CASHFREE_CLIENT_SECRET);
    const okWh = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', clientSecretSig)
      .set('x-webhook-timestamp', ts)
      .send(webhookBody);
    expect(okWh.statusCode).toBe(200);
    expect(okWh.body.data.status).toBe('paid');

    const memberships = await UserMembership.find({ planId: plan._id }).lean();
    expect(memberships).toHaveLength(1);
    expect(memberships[0].status).toBe('active');

    // Duplicate webhook cannot create a second membership
    const dupWh = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', clientSecretSig)
      .set('x-webhook-timestamp', ts)
      .send(webhookBody);
    expect(dupWh.statusCode).toBe(200);
    expect(dupWh.body.data.deduplicated).toBe(true);
    expect(await UserMembership.countDocuments({ planId: plan._id })).toBe(1);
  });

  test('Failed/dropped webhooks and expired holds never confirm bookings even if client tries verify', async () => {
    const { customerAgent, booking } = await setupBookingScenario();
    const orderRes = await customerAgent
      .post('/api/payments/cashfree/order')
      .send({ bookingId: booking._id });
    const orderId = orderRes.body.data.order_id;
    const expectedAmount = orderRes.body.data.order_amount;
    const ts = String(Date.now());

    // Frontend verify with extra forged fields rejected by strict schema
    const forgedVerify = await customerAgent
      .post('/api/payments/cashfree/verify')
      .send({ orderId, paid: true, status: 'SUCCESS' });
    expect(forgedVerify.statusCode).toBe(400);

    // Failed webhook keeps booking pending_payment
    const failedBody = JSON.stringify({
      type: 'PAYMENT_FAILED_WEBHOOK',
      data: {
        order: { order_id: orderId, order_amount: expectedAmount, order_currency: 'INR' },
        payment: { cf_payment_id: 'cf_wh_fail_1', payment_status: 'FAILED', payment_message: 'Bank declined' },
      },
    });
    const failedSig = signCashfreeWebhook(ts, failedBody, TEST_WEBHOOK_SECRET);
    const failedRes = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', failedSig)
      .set('x-webhook-timestamp', ts)
      .send(failedBody);
    expect(failedRes.statusCode).toBe(200);
    expect(failedRes.body.data.status).toBe('failed');
    expect((await Booking.findById(booking._id)).status).toBe('pending_payment');

    // Simulate expired hold before late success webhook -> never transitions expired booking to confirmed
    await Booking.updateOne({ _id: booking._id }, { $set: { status: 'expired' } });
    const lateOrderRes = await Booking.findById(booking._id).lean();
    expect(lateOrderRes.status).toBe('expired');

    const lateSuccessBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: orderId, order_amount: expectedAmount, order_currency: 'INR' },
        payment: { cf_payment_id: 'cf_wh_late_2', payment_status: 'SUCCESS', payment_group: 'upi' },
      },
    });
    const lateSig = signCashfreeWebhook(ts, lateSuccessBody, TEST_WEBHOOK_SECRET);
    const lateRes = await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', lateSig)
      .set('x-webhook-timestamp', ts)
      .send(lateSuccessBody);
    expect(lateRes.statusCode).toBe(200);
    expect((await Booking.findById(booking._id)).status).toBe('expired');
  });
});
