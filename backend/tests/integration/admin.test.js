import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { provisionSuperAdmin } from '../../src/scripts/seedAdmin.js';
import { getLastIssuedOtpForTest } from '../../src/services/otp.service.js';
import { OTP_PURPOSES } from '../../src/models/OtpToken.model.js';

describe('Phase 4 Super Admin Portal & Authorization Integration Tests', () => {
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

  const setupUsers = async () => {
    await provisionSuperAdmin({
      fullName: 'Root Admin',
      email: 'root@playnexa.com',
      password: 'RootAdminPassword1!',
    });

    const adminAgent = request.agent(app);
    await adminAgent.post('/api/auth/admin/login').send({
      email: 'root@playnexa.com',
      password: 'RootAdminPassword1!',
    });

    const custPayload = {
      fullName: 'Priya Nair',
      email: 'priya@playnexa.test',
      password: 'CustomerPassword1!',
    };
    await request(app).post('/api/auth/register').send(custPayload);
    const otp = getLastIssuedOtpForTest(custPayload.email, OTP_PURPOSES.EMAIL_VERIFY);
    await request(app).post('/api/auth/verify-otp').send({ email: custPayload.email, otp });

    const customerAgent = request.agent(app);
    await customerAgent.post('/api/auth/login').send({
      email: custPayload.email,
      password: custPayload.password,
    });

    return { adminAgent, customerAgent, custPayload };
  };

  test('Customers and unauthenticated callers are strictly blocked from /api/admin/*', async () => {
    const { customerAgent } = await setupUsers();

    const unauth = await request(app).get('/api/admin/overview');
    expect(unauth.statusCode).toBe(401);

    const custAttempt = await customerAgent.get('/api/admin/overview');
    expect(custAttempt.statusCode).toBe(403);
    expect(custAttempt.body.code).toBe('INSUFFICIENT_ROLE');

    const custCreateCat = await customerAgent.post('/api/admin/categories').send({ name: 'Padel' });
    expect(custCreateCat.statusCode).toBe(403);
  });

  test('Super Admin dynamically creates category, facility, activity, and resource exposed publicly', async () => {
    const { adminAgent } = await setupUsers();

    const catRes = await adminAgent.post('/api/admin/categories').send({
      name: 'Padel & Squash',
      description: 'Glass-walled precision courts',
    });
    expect(catRes.statusCode).toBe(201);
    const categoryId = catRes.body.data.category._id;

    const facRes = await adminAgent.post('/api/admin/facilities').send({
      name: 'Titanium Padel Club',
      address: { line1: 'MG Road', city: 'Pune', state: 'Maharashtra' },
      approvalStatus: 'approved',
      isActive: true,
    });
    expect(facRes.statusCode).toBe(201);
    const facilityId = facRes.body.data.facility._id;

    const actRes = await adminAgent.post('/api/admin/activities').send({
      facilityId,
      categoryId,
      name: 'Doubles Padel Session',
      bookingModel: 'time_slot',
    });
    expect(actRes.statusCode).toBe(201);
    const activityId = actRes.body.data.activity._id;

    const resCreate = await adminAgent.post('/api/admin/resources').send({
      activityId,
      name: 'Panoramic Court 1',
      resourceType: 'court',
      capacity: 1,
      pricing: { unitType: 'per_slot', basePricePaise: 110000 },
    });
    expect(resCreate.statusCode).toBe(201);

    // Public API reflects newly created facility & resource
    const pubFac = await request(app).get('/api/facilities?city=Pune');
    expect(pubFac.statusCode).toBe(200);
    expect(pubFac.body.data.facilities.some((f) => f.name === 'Titanium Padel Club')).toBe(true);

    // Admin overview aggregates reflect real DB counts
    const overview = await adminAgent.get('/api/admin/overview');
    expect(overview.statusCode).toBe(200);
    expect(overview.body.data.kpis.totalFacilities).toBe(1);
    expect(overview.body.data.kpis.totalResources).toBe(1);
    expect(overview.body.data.kpis.totalCustomers).toBe(1);
  });

  test('Super Admin can deactivate a customer, revoking active sessions, and update platform settings', async () => {
    const { adminAgent, customerAgent } = await setupUsers();

    const listCust = await adminAgent.get('/api/admin/customers');
    const customerId = listCust.body.data.customers[0]._id;

    const disableRes = await adminAgent
      .patch(`/api/admin/customers/${customerId}/status`)
      .send({ isActive: false });
    expect(disableRes.statusCode).toBe(200);
    expect(disableRes.body.data.customer.isActive).toBe(false);

    // Customer session is immediately invalidated
    const custMe = await customerAgent.get('/api/users/me');
    expect(custMe.statusCode).toBe(401);

    // Platform settings persist cleanly
    const setRes = await adminAgent.put('/api/admin/settings').send({
      defaultHoldMinutes: 15,
      taxPercent: 18,
    });
    expect(setRes.statusCode).toBe(200);
    expect(setRes.body.data.settings.defaultHoldMinutes).toBe(15);
    expect(setRes.body.data.settings.taxPercent).toBe(18);
  });
});
