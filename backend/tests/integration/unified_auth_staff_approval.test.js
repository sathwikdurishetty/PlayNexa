import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { ROLES } from '../../src/config/constants.js';
import { User } from '../../src/models/User.model.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';

describe('Unified Login, Sports Business Registration & Staff Approval Workflow Tests', () => {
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

  test('Unified POST /api/auth/login authenticates Customer, Super Admin, Facility Owner & Approved Staff by DB role', async () => {
    // 1. Customer signup with confirmPassword mismatch fails
    const badConfirm = await request(app).post('/api/auth/register').send({
      fullName: 'Riya Kapoor',
      email: 'riya.customer@playnexa.test',
      phone: '+91 9849011122',
      password: 'Password1!',
      confirmPassword: 'Mismatch1!',
    });
    expect(badConfirm.statusCode).toBe(400);

    const custReg = await request(app).post('/api/auth/register').send({
      fullName: 'Riya Kapoor',
      email: 'riya.customer@playnexa.test',
      phone: '+91 9849011122',
      password: 'Password1!',
      confirmPassword: 'Password1!',
    });
    expect(custReg.statusCode).toBe(201);
    const custOtp = getLastIssuedOtpForTest('riya.customer@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'riya.customer@playnexa.test', otp: custOtp });

    const custLogin = await request(app).post('/api/auth/login').send({
      email: 'riya.customer@playnexa.test',
      password: 'Password1!',
    });
    expect(custLogin.statusCode).toBe(200);
    expect(custLogin.body.data.user.role).toBe(ROLES.CUSTOMER);

    // 2. Super Admin login via unified POST /api/auth/login identifies super_admin from DB
    await provisionSuperAdmin({
      fullName: 'Platform Chief',
      email: 'chief.unified@playnexa.com',
      password: 'AdminPassword123!',
    });
    const adminLogin = await request(app).post('/api/auth/login').send({
      email: 'chief.unified@playnexa.com',
      password: 'AdminPassword123!',
    });
    expect(adminLogin.statusCode).toBe(200);
    expect(adminLogin.body.data.user.role).toBe(ROLES.SUPER_ADMIN);
  });

  test('Sports Business Owner registration, Staff request, Owner approval/rejection & cross-owner isolation', async () => {
    // Owner A registers Sports Business
    const ownerMismatch = await request(app).post('/api/partner/register').send({
      fullName: 'Vikram Rao',
      businessName: 'Jubilee Shuttle Arena',
      email: 'vikram.owner@playnexa.test',
      phone: '+91 9849022233',
      password: 'OwnerPassword1!',
      confirmPassword: 'WrongPassword1!',
    });
    expect(ownerMismatch.statusCode).toBe(400);

    const ownerReg = await request(app).post('/api/partner/register').send({
      fullName: 'Vikram Rao',
      businessName: 'Jubilee Shuttle Arena',
      email: 'vikram.owner@playnexa.test',
      phone: '+91 9849022233',
      password: 'OwnerPassword1!',
      confirmPassword: 'OwnerPassword1!',
    });
    expect(ownerReg.statusCode).toBe(201);
    expect(ownerReg.body.data.user.businessName).toBe('Jubilee Shuttle Arena');

    const ownerOtp = getLastIssuedOtpForTest('vikram.owner@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'vikram.owner@playnexa.test', otp: ownerOtp });

    const ownerAgent = request.agent(app);
    const ownerLogin = await ownerAgent.post('/api/auth/login').send({
      email: 'vikram.owner@playnexa.test',
      password: 'OwnerPassword1!',
    });
    expect(ownerLogin.statusCode).toBe(200);
    expect(ownerLogin.body.data.user.role).toBe(ROLES.FACILITY_OWNER);

    // Owner A submits facility profile
    const facRes = await ownerAgent.post('/api/partner/facilities').send({
      name: 'Jubilee Shuttle Arena',
      address: {
        line1: 'Road No 45',
        area: 'Jubilee Hills',
        city: 'Hyderabad',
        state: 'Telangana',
        pincode: '500033',
      },
    });
    expect(facRes.statusCode).toBe(201);

    // Unknown business rejected cleanly for staff registration
    const unknownBiz = await request(app).post('/api/partner/staff/register').send({
      fullName: 'Kiran Desk',
      email: 'kiran.staff@playnexa.test',
      phone: '+91 9849033344',
      businessName: 'Non Existent Club',
      password: 'StaffPassword1!',
      confirmPassword: 'StaffPassword1!',
    });
    expect(unknownBiz.statusCode).toBe(404);
    expect(unknownBiz.body.code).toBe('BUSINESS_NOT_FOUND');

    // Staff submits joining request matching Owner A's business
    const staffReg = await request(app).post('/api/partner/staff/register').send({
      fullName: 'Kiran Desk',
      email: 'kiran.staff@playnexa.test',
      phone: '+91 9849033344',
      businessName: 'Jubilee Shuttle Arena',
      password: 'StaffPassword1!',
      confirmPassword: 'StaffPassword1!',
    });
    expect(staffReg.statusCode).toBe(201);
    expect(staffReg.body.data.approvalStatus).toBe('pending');
    const staffId = staffReg.body.data.user._id;

    // Staff cannot login before OTP verification
    const preOtpLogin = await request(app).post('/api/auth/login').send({
      email: 'kiran.staff@playnexa.test',
      password: 'StaffPassword1!',
    });
    expect(preOtpLogin.statusCode).toBe(403);
    expect(preOtpLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

    // Verify staff OTP -> still blocked awaiting owner approval
    const staffOtp = getLastIssuedOtpForTest('kiran.staff@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'kiran.staff@playnexa.test', otp: staffOtp });

    const preApproveLogin = await request(app).post('/api/auth/login').send({
      email: 'kiran.staff@playnexa.test',
      password: 'StaffPassword1!',
    });
    expect(preApproveLogin.statusCode).toBe(403);
    expect(preApproveLogin.body.code).toBe('STAFF_PENDING_APPROVAL');

    // Unrelated Owner B cannot approve Owner A's staff request
    await request(app).post('/api/partner/register').send({
      fullName: 'Other Owner',
      businessName: 'Kondapur Tennis Park',
      email: 'other.owner@playnexa.test',
      phone: '+91 9849044455',
      password: 'OwnerPassword1!',
      confirmPassword: 'OwnerPassword1!',
    });
    const otherOtp = getLastIssuedOtpForTest('other.owner@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'other.owner@playnexa.test', otp: otherOtp });
    const otherAgent = request.agent(app);
    await otherAgent.post('/api/auth/login').send({
      email: 'other.owner@playnexa.test',
      password: 'OwnerPassword1!',
    });
    const crossDecision = await otherAgent.patch(`/api/owner/staff/${staffId}/decision`).send({
      decision: 'approve',
    });
    expect(crossDecision.statusCode).toBe(403);

    // Owner A views pending request and approves Kiran
    const staffListRes = await ownerAgent.get('/api/owner/staff');
    expect(staffListRes.statusCode).toBe(200);
    expect(staffListRes.body.data.staff.some((s) => s._id === staffId && s.staffApprovalStatus === 'pending')).toBe(true);

    const approveRes = await ownerAgent.patch(`/api/owner/staff/${staffId}/decision`).send({
      decision: 'approve',
    });
    expect(approveRes.statusCode).toBe(200);
    expect(approveRes.body.data.staff.staffApprovalStatus).toBe('approved');

    // Approved Staff logs in cleanly through unified /api/auth/login
    const staffAgent = request.agent(app);
    const staffLogin = await staffAgent.post('/api/auth/login').send({
      email: 'kiran.staff@playnexa.test',
      password: 'StaffPassword1!',
    });
    expect(staffLogin.statusCode).toBe(200);
    expect(staffLogin.body.data.user.role).toBe(ROLES.FACILITY_STAFF);

    // Staff sees workspace without owner financial revenue and cannot access owner staff/admin routes
    const staffOverview = await staffAgent.get('/api/owner/overview');
    expect(staffOverview.statusCode).toBe(200);
    expect(staffOverview.body.data.kpis.grossRevenuePaise).toBeNull();
    expect(staffOverview.body.data.kpis.netPayoutPaise).toBeNull();

    expect((await staffAgent.get('/api/owner/staff')).statusCode).toBe(403);
    expect((await staffAgent.get('/api/admin/overview')).statusCode).toBe(403);

    // Reject a second staff applicant and verify login is blocked
    await request(app).post('/api/partner/staff/register').send({
      fullName: 'Rejected Applicant',
      email: 'rejected.staff@playnexa.test',
      phone: '+91 9849055566',
      businessName: 'Jubilee Shuttle Arena',
      password: 'StaffPassword1!',
      confirmPassword: 'StaffPassword1!',
    });
    const rejDoc = await User.findOne({ email: 'rejected.staff@playnexa.test' }).lean();
    const rejOtp = getLastIssuedOtpForTest('rejected.staff@playnexa.test', OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: 'rejected.staff@playnexa.test', otp: rejOtp });

    const rejectRes = await ownerAgent.patch(`/api/owner/staff/${rejDoc._id}/decision`).send({
      decision: 'reject',
    });
    expect(rejectRes.statusCode).toBe(200);

    const rejectedLogin = await request(app).post('/api/auth/login').send({
      email: 'rejected.staff@playnexa.test',
      password: 'StaffPassword1!',
    });
    expect(rejectedLogin.statusCode).toBe(403);
    expect(rejectedLogin.body.code).toBe('STAFF_REJECTED');
  });
});
