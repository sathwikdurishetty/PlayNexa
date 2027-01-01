import crypto from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { connectDatabase } from '../../src/config/db.js';
import { OtpToken, OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { Facility } from '../../src/models/Facility.model.js';
import { Resource } from '../../src/models/Resource.model.js';
import { Booking } from '../../src/models/Booking.model.js';
import { QRAccessToken } from '../../src/models/QRAccessToken.model.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { setEmailTransporterOverride } from '../../src/services/email.service.js';
import { retryPendingConfirmationEmails } from '../../src/services/bookingEmail.service.js';
import { setCashfreeClientOverride } from '../../src/services/cashfree.client.js';
import { Payment } from '../../src/models/Payment.model.js';
import { sha256 } from '../../src/utils/crypto.util.js';

const signCashfreeWebhook = (timestamp, rawBody, secret) =>
  crypto.createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');

describe('Tasks 1, 2 & 3 — Gmail SMTP OTP, Confirmed Booking QR Email & MongoDB Production Safety', () => {
  const app = createApp();
  const TEST_WEBHOOK_SECRET = 'cf_whsec_email_qr_suite_12345';

  let sentEmails = [];
  let shouldFailEmail = false;
  let mockCfPaymentStatus = 'SUCCESS';

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(() => {
    sentEmails = [];
    shouldFailEmail = false;
    mockCfPaymentStatus = 'SUCCESS';

    process.env.CASHFREE_CLIENT_ID = 'cf_test_client_email';
    process.env.CASHFREE_CLIENT_SECRET = 'cf_test_secret_email';
    process.env.CASHFREE_WEBHOOK_SECRET = TEST_WEBHOOK_SECRET;

    setEmailTransporterOverride({
      async sendMail(mailOptions) {
        if (shouldFailEmail) {
          throw new Error('Simulated SMTP connection timeout');
        }
        sentEmails.push(mailOptions);
        return { messageId: `<msg_${sentEmails.length}@playnexa.test>` };
      },
    });

    setCashfreeClientOverride({
      async PGCreateOrder(opts) {
        return {
          data: {
            cf_order_id: `cf_ord_${opts.order_id}`,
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
        return {
          data: {
            order_id: orderId,
            order_amount: stored ? Number((stored.amountPaise / 100).toFixed(2)) : 1500,
            order_currency: 'INR',
            order_status: mockCfPaymentStatus === 'SUCCESS' ? 'PAID' : 'ACTIVE',
          },
        };
      },
      async PGOrderFetchPayments(orderId) {
        return {
          data: [
            {
              cf_payment_id: `cf_pay_${orderId}`,
              order_id: orderId,
              payment_status: mockCfPaymentStatus,
              payment_group: 'upi',
            },
          ],
        };
      },
    });
  });

  afterEach(async () => {
    setEmailTransporterOverride(null);
    setCashfreeClientOverride(null);
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  test('Task 1: OTP stores only hashed code, expires in 5m, enforces 60s resend cooldown, 5 wrong attempts lock, duplicate email & forgot password', async () => {
    const email = 'otp.strict@playnexa.test';

    const regRes = await request(app).post('/api/auth/register').send({
      fullName: 'Aarav Rao',
      email,
      phone: '+91 9848011223',
      password: 'StrictOtpPassword1!',
    });
    expect(regRes.statusCode).toBe(201);
    expect(sentEmails.length).toBe(1);
    expect(sentEmails[0].to).toBe(email);
    expect(sentEmails[0].html).toContain('Verify Your PlayNexa Account');

    const rawOtp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);
    expect(rawOtp).toMatch(/^\d{6}$/);
    expect(sentEmails[0].html).toContain(rawOtp);

    // Unverified account cannot log in
    const blockedLogin = await request(app).post('/api/auth/login').send({
      email,
      password: 'StrictOtpPassword1!',
    });
    expect(blockedLogin.statusCode).toBe(403);
    expect(blockedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Stored OTP in MongoDB is strictly SHA-256 hashed (never raw)
    const otpDoc = await OtpToken.findOne({ email, purpose: OTP_PURPOSES.EMAIL_VERIFY }).lean();
    expect(otpDoc.otpHash).toBe(sha256(rawOtp));
    expect(otpDoc.otpHash).not.toBe(rawOtp);
    const ttlMinutes = Math.round((otpDoc.expiresAt.getTime() - otpDoc.createdAt.getTime()) / 60000);
    expect(ttlMinutes).toBe(5);

    // Immediate resend hits 60s cooldown
    const resendTooFast = await request(app).post('/api/auth/resend-otp').send({ email });
    expect(resendTooFast.statusCode).toBe(429);
    expect(resendTooFast.body.code).toBe('OTP_COOLDOWN');

    // Expired OTP check
    await OtpToken.updateOne({ _id: otpDoc._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expiredRes = await request(app).post('/api/auth/verify-otp').send({ email, otp: rawOtp });
    expect(expiredRes.statusCode).toBe(400);
    expect(expiredRes.body.code).toBe('OTP_EXPIRED');

    // Bypass cooldown by backdating createdAt > 61s, resend succeeds
    await OtpToken.collection.updateMany({ email }, { $set: { createdAt: new Date(Date.now() - 62000) } });
    const resendOk = await request(app).post('/api/auth/resend-otp').send({ email });
    expect(resendOk.statusCode).toBe(200);
    const freshOtp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);

    // 5 wrong attempts exceed limit and invalidate token
    for (let i = 1; i <= 4; i += 1) {
      const wrong = await request(app).post('/api/auth/verify-otp').send({ email, otp: '000000' });
      expect(wrong.statusCode).toBe(400);
    }
    const fifth = await request(app).post('/api/auth/verify-otp').send({ email, otp: '000000' });
    expect(fifth.statusCode).toBe(429);
    expect(fifth.body.code).toBe('OTP_ATTEMPTS_EXCEEDED');

    // Even valid old code fails after consumption
    const postLock = await request(app).post('/api/auth/verify-otp').send({ email, otp: freshOtp });
    expect(postLock.statusCode).toBe(400);

    // Re-issue after clearing cooldown & verify cleanly -> duplicate registration rejected
    await OtpToken.collection.updateMany({ email }, { $set: { createdAt: new Date(Date.now() - 62000) } });
    await request(app).post('/api/auth/resend-otp').send({ email });
    const finalOtp = getLastIssuedOtpForTest(email, OTP_PURPOSES.EMAIL_VERIFY);
    const verifiedRes = await request(app).post('/api/auth/verify-otp').send({ email, otp: finalOtp });
    expect(verifiedRes.statusCode).toBe(200);

    // Consumed OTP cannot be reused
    const reuseRes = await request(app).post('/api/auth/verify-otp').send({ email, otp: finalOtp });
    expect(reuseRes.statusCode).toBe(400);

    // Duplicate registration rejected for verified email
    const dupReg = await request(app).post('/api/auth/register').send({
      fullName: 'Aarav Copy',
      email,
      password: 'StrictOtpPassword1!',
    });
    expect(dupReg.statusCode).toBe(409);

    // Forgot-password OTP cooldown + reset flow
    const fp1 = await request(app).post('/api/auth/forgot-password').send({ email });
    expect(fp1.statusCode).toBe(200);
    const fp2 = await request(app).post('/api/auth/forgot-password').send({ email });
    expect(fp2.statusCode).toBe(429);
    const resetOtp = getLastIssuedOtpForTest(email, OTP_PURPOSES.PASSWORD_RESET);
    const resetOk = await request(app).post('/api/auth/reset-password').send({
      email,
      otp: resetOtp,
      newPassword: 'UpdatedPassword2!',
    });
    expect(resetOk.statusCode).toBe(200);
  });

  test('Task 2: Confirmed Cashfree payment sends 1 branded QR email with inline + attached PNG, blocks duplicates/failed QR & retries SMTP failure', async () => {
    await seedCatalogData();
    const customerEmail = 'qr.booking@playnexa.test';
    await request(app).post('/api/auth/register').send({
      fullName: 'Meera Reddy',
      email: customerEmail,
      phone: '+91 9849055667',
      password: 'BookingUser1!',
    });
    const otp = getLastIssuedOtpForTest(customerEmail, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: customerEmail, otp });
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({ email: customerEmail, password: 'BookingUser1!' });

    const hydFac = await Facility.findOne({ slug: 'aqua-turf-pavilion' }).lean();
    const resource = await Resource.findOne({ facilityId: hydFac._id, name: 'Turf Pitch North' }).lean();
    const startAt = new Date(Date.now() + 2 * 86400000);
    startAt.setUTCHours(13, 0, 0, 0);

    const bookRes = await agent.post('/api/bookings').send({
      resourceId: String(resource._id),
      startAt: startAt.toISOString(),
      durationMinutes: 60,
      participantCount: 8,
    });
    const bookingId = bookRes.body.data.booking._id;
    const bookingRef = bookRes.body.data.booking.bookingReference;

    const orderRes = await agent.post('/api/payments/cashfree/order').send({ bookingId });
    const orderId = orderRes.body.data.order_id;
    sentEmails = [];

    // Failed payment must NEVER generate QR or confirmation email
    mockCfPaymentStatus = 'FAILED';
    const failVerify = await agent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(failVerify.body.data.verified).toBe(false);
    expect(await QRAccessToken.findOne({ bookingId })).toBeNull();
    expect(sentEmails.length).toBe(0);

    // Simulate temporary SMTP outage during genuine payment confirmation: booking MUST still confirm!
    mockCfPaymentStatus = 'SUCCESS';
    shouldFailEmail = true;
    const okVerify = await agent.post('/api/payments/cashfree/verify').send({ orderId });
    expect(okVerify.statusCode).toBe(200);
    expect(okVerify.body.data.booking.status).toBe('confirmed');

    const confirmedAfterOutage = await Booking.findById(bookingId).lean();
    expect(confirmedAfterOutage.confirmationEmail.status).toBe('failed');
    expect(await QRAccessToken.findOne({ bookingId })).toBeTruthy();

    // Recover SMTP and run automatic background retry -> 1 confirmation email sent with inline CID + attachment + full details
    shouldFailEmail = false;
    const retriedCount = await retryPendingConfirmationEmails();
    expect(retriedCount).toBe(1);
    expect(sentEmails.length).toBe(1);

    const mail = sentEmails[0];
    expect(mail.to).toBe(customerEmail);
    expect(mail.html).toContain('Meera Reddy');
    expect(mail.html).toContain(bookingRef);
    expect(mail.html).toContain('Aqua &amp; Turf Pavilion');
    expect(mail.html).toContain('Jubilee Hills Road No. 36');
    expect(mail.html).toContain('Turf Pitch North');
    expect(mail.html).toContain('cid:booking-qr@playnexa');
    expect(mail.attachments.length).toBe(2);
    expect(Buffer.isBuffer(mail.attachments[0].content)).toBe(true);

    const qrRecord = await QRAccessToken.findOne({ bookingId }).lean();
    expect(qrRecord.qrPayload).not.toContain(customerEmail);
    expect(qrRecord.qrPayload).not.toContain('Meera Reddy');
    expect(qrRecord.tokenHash).toBe(sha256(qrRecord.qrPayload));

    // Replaying Cashfree webhook does NOT send a duplicate confirmation email
    const ts = String(Date.now());
    const whBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: orderId,
          order_amount: orderRes.body.data.order_amount,
          order_currency: 'INR',
        },
        payment: { cf_payment_id: `cf_pay_${orderId}`, payment_status: 'SUCCESS', payment_group: 'upi' },
      },
    });
    await request(app)
      .post('/api/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('x-webhook-signature', signCashfreeWebhook(ts, whBody, TEST_WEBHOOK_SECRET))
      .set('x-webhook-timestamp', ts)
      .send(whBody);
    expect(sentEmails.length).toBe(1);

    // Explicit resend endpoint works for owner
    const resendEndpoint = await agent.post(`/api/bookings/${bookingId}/resend-confirmation`).send();
    expect(resendEndpoint.statusCode).toBe(200);
    expect(sentEmails.length).toBe(2);

    // Booking cancellation revokes active QR pass
    const cancelRes = await agent.post(`/api/bookings/${bookingId}/cancel`).send({ reason: 'Schedule change' });
    expect(cancelRes.statusCode).toBe(200);
    const revokedQr = await QRAccessToken.findOne({ bookingId }).lean();
    expect(revokedQr.status).toBe('revoked');
  });

  test('Task 3: Production DB connection rejects missing/placeholder URI and seeders remain non-destructive & idempotent', async () => {
    await expect(connectDatabase('', { requireUri: true })).rejects.toThrow(/MONGODB_URI is required/i);
    await expect(
      connectDatabase('mongodb+srv://<username>:<password>@<cluster>.mongodb.net/playnexa', { requireUri: true })
    ).rejects.toThrow(/placeholders/i);

    await seedCatalogData();
    await Facility.updateOne({ slug: 'aqua-turf-pavilion' }, { $set: { amenities: ['Custom Prod Amenity'] } });
    // Second seed run must preserve custom field changes & create zero duplicates
    await seedCatalogData();
    const hydCount = await Facility.countDocuments({ slug: 'aqua-turf-pavilion' });
    const hydFac = await Facility.findOne({ slug: 'aqua-turf-pavilion' }).lean();
    expect(hydCount).toBe(1);
    expect(hydFac.amenities).toEqual(['Custom Prod Amenity']);

    const firstAdmin = await provisionSuperAdmin({
      fullName: 'Seed Admin',
      email: 'seedadmin@playnexa.test',
      password: 'SeedAdminPassword1!',
    });
    const secondAdmin = await provisionSuperAdmin({
      fullName: 'Seed Admin Changed',
      email: 'seedadmin@playnexa.test',
      password: 'SeedAdminPassword1!',
    });
    expect(firstAdmin.created).toBe(true);
    expect(secondAdmin.created).toBe(false);
  });
});
