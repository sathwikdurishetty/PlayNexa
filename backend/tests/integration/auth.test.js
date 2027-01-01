import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';

describe('Phase 2 Authentication & Security Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  const customerPayload = {
    fullName: 'Rohan Sharma',
    email: 'rohan@playnexa.test',
    phone: '+919876543210',
    password: 'StrongPassword1',
  };

  test('Customer cannot self-assign super_admin role during registration', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...customerPayload, role: 'super_admin' });

    expect(res.statusCode).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('Customer registration -> OTP verification -> login -> profile access -> logout', async () => {
    const regRes = await request(app).post('/api/auth/register').send(customerPayload);
    expect(regRes.statusCode).toBe(201);
    expect(regRes.body.data.user.role).toBe('customer');
    expect(regRes.body.data.user.isEmailVerified).toBe(false);

    // Login before OTP verification must be rejected
    const unverifiedLogin = await request(app).post('/api/auth/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });
    expect(unverifiedLogin.statusCode).toBe(403);
    expect(unverifiedLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Wrong OTP attempt fails
    const badOtpRes = await request(app).post('/api/auth/verify-otp').send({
      email: customerPayload.email,
      otp: '000000',
    });
    expect(badOtpRes.statusCode).toBe(400);

    // Valid OTP verifies account
    const otpCode = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    expect(otpCode).toMatch(/^\d{6}$/);

    const verifyAgent = request.agent(app);
    const verifyRes = await verifyAgent.post('/api/auth/verify-otp').send({
      email: customerPayload.email,
      otp: otpCode,
    });
    expect(verifyRes.statusCode).toBe(200);
    expect(verifyRes.body.data.user.isEmailVerified).toBe(true);
    expect(verifyRes.body.data.authenticated).toBe(true);
    expect(verifyRes.headers['set-cookie'].some((c) => c.startsWith('pn_access='))).toBe(true);
    expect(verifyRes.headers['set-cookie'].some((c) => c.startsWith('pn_refresh='))).toBe(true);

    // Newly verified customer is already signed in directly without needing a second login
    const directMeRes = await verifyAgent.get('/api/users/me');
    expect(directMeRes.statusCode).toBe(200);
    expect(directMeRes.body.data.user.email).toBe(customerPayload.email);

    // Login sets HttpOnly cookies and allows /api/users/me
    const agent = request.agent(app);
    const loginRes = await agent.post('/api/auth/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.headers['set-cookie'].some((c) => c.startsWith('pn_access='))).toBe(true);
    expect(loginRes.headers['set-cookie'].some((c) => c.startsWith('pn_refresh='))).toBe(true);

    const meRes = await agent.get('/api/users/me');
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.data.user.email).toBe(customerPayload.email);

    // Logout revokes session immediately
    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.statusCode).toBe(200);

    const afterLogoutMe = await agent.get('/api/users/me');
    expect(afterLogoutMe.statusCode).toBe(401);
  });

  test('Refresh token rotation works and detects token reuse to revoke token family', async () => {
    await request(app).post('/api/auth/register').send(customerPayload);
    const otpCode = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({
      email: customerPayload.email,
      otp: otpCode,
    });

    const loginRes = await request(app).post('/api/auth/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });

    const initialCookies = loginRes.headers['set-cookie'];

    // First refresh rotates token cleanly
    const refresh1 = await request(app).post('/api/auth/refresh').set('Cookie', initialCookies);
    expect(refresh1.statusCode).toBe(200);
    const rotatedCookies = refresh1.headers['set-cookie'];

    // Replaying the old refresh token triggers reuse detection
    const reuseAttempt = await request(app).post('/api/auth/refresh').set('Cookie', initialCookies);
    expect(reuseAttempt.statusCode).toBe(401);
    expect(reuseAttempt.body.code).toBe('SESSION_REVOKED');

    // Rotated session in the compromised family is also revoked
    const rotatedAfterCompromise = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rotatedCookies);
    expect(rotatedAfterCompromise.statusCode).toBe(401);
  });

  test('Account locks after 5 consecutive failed logins', async () => {
    await request(app).post('/api/auth/register').send(customerPayload);
    const otp = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: customerPayload.email, otp });

    for (let i = 0; i < 5; i += 1) {
      const bad = await request(app).post('/api/auth/login').send({
        email: customerPayload.email,
        password: 'WrongPassword99',
      });
      expect(bad.statusCode).toBe(401);
    }

    const lockedRes = await request(app).post('/api/auth/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });
    expect(lockedRes.statusCode).toBe(429);
    expect(lockedRes.body.code).toBe('ACCOUNT_LOCKED');
  });

  test('Forgot password & reset password revokes prior sessions', async () => {
    await request(app).post('/api/auth/register').send(customerPayload);
    const verifyCode = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: customerPayload.email, otp: verifyCode });

    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });

    await request(app).post('/api/auth/forgot-password').send({ email: customerPayload.email });
    const resetOtp = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.PASSWORD_RESET);
    expect(resetOtp).toMatch(/^\d{6}$/);

    const resetRes = await request(app).post('/api/auth/reset-password').send({
      email: customerPayload.email,
      otp: resetOtp,
      newPassword: 'UpdatedPassword9',
    });
    expect(resetRes.statusCode).toBe(200);

    // Prior session must be invalidated
    const oldSessionRes = await agent.get('/api/users/me');
    expect(oldSessionRes.statusCode).toBe(401);

    // New password succeeds
    const newLoginRes = await request(app).post('/api/auth/login').send({
      email: customerPayload.email,
      password: 'UpdatedPassword9',
    });
    expect(newLoginRes.statusCode).toBe(200);
  });

  test('Super Admin provisioning and portal isolation work strictly', async () => {
    await request(app).post('/api/auth/register').send(customerPayload);
    const verifyCode = getLastIssuedOtpForTest(customerPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: customerPayload.email, otp: verifyCode });

    // Customer cannot log into admin portal
    const customerOnAdmin = await request(app).post('/api/auth/admin/login').send({
      email: customerPayload.email,
      password: customerPayload.password,
    });
    expect(customerOnAdmin.statusCode).toBe(403);

    // Provision Super Admin and sign in
    const seeded = await provisionSuperAdmin({
      fullName: 'Chief Admin',
      email: 'chief@playnexa.com',
      password: 'AdminPassword123!',
    });
    expect(seeded.created).toBe(true);

    const adminLogin = await request(app).post('/api/auth/admin/login').send({
      email: 'chief@playnexa.com',
      password: 'AdminPassword123!',
    });
    expect(adminLogin.statusCode).toBe(200);
    expect(adminLogin.body.data.user.role).toBe('super_admin');
  });
});
