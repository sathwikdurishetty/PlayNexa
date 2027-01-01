import request from 'supertest';
import { createApp } from '../../src/app.js';
import { setupTestDatabase, clearTestDatabase, teardownTestDatabase } from '../setup.js';
import { seedCatalogData } from '../../src/scripts/seedCatalog.js';
import { Facility } from '../../src/models/Facility.model.js';
import { FACILITY_APPROVAL_STATUS } from '../../src/config/constants.js';

describe('Phase 3 Public Catalog & Discovery Integration Tests', () => {
  const app = createApp();

  beforeAll(async () => {
    await setupTestDatabase();
  }, 120000);

  beforeEach(async () => {
    await seedCatalogData();
  });

  afterEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await teardownTestDatabase();
  });

  test('GET /api/categories returns seeded multi-sport categories', async () => {
    const res = await request(app).get('/api/categories');
    expect(res.statusCode).toBe(200);
    expect(res.body.data.categories.length).toBeGreaterThanOrEqual(6);
    const slugs = res.body.data.categories.map((c) => c.slug);
    expect(slugs).toContain('cricket');
    expect(slugs).toContain('racing-motorsports');
  });

  test('GET /api/facilities filters by city and sport category and hides unapproved facilities', async () => {
    // Create a pending/unapproved facility that must NOT be publicly exposed
    await Facility.create({
      name: 'Hidden Unapproved Club',
      slug: 'hidden-unapproved-club',
      address: { line1: '1 Road', city: 'Bengaluru', state: 'KA' },
      approvalStatus: FACILITY_APPROVAL_STATUS.PENDING,
      isActive: true,
    });

    const res = await request(app).get('/api/facilities?city=Bengaluru&categorySlug=racing-motorsports');
    expect(res.statusCode).toBe(200);
    const names = res.body.data.facilities.map((f) => f.name);
    expect(names).toContain('Velocity Motorsport Park');
    expect(names).not.toContain('Hidden Unapproved Club');
    expect(names).not.toContain('Obsidian Racquet Club');
  });

  test('GET /api/facilities/:slug returns facility, activities, and resources', async () => {
    const res = await request(app).get('/api/facilities/apex-arena-bengaluru');
    expect(res.statusCode).toBe(200);
    expect(res.body.data.facility.name).toBe('Apex Arena Bengaluru');
    expect(res.body.data.activities.length).toBeGreaterThanOrEqual(2);
    expect(res.body.data.resources.length).toBeGreaterThanOrEqual(3);
  });

  test('GET /api/activities and /api/resources return multi-model resources', async () => {
    const actRes = await request(app).get('/api/activities?bookingModel=capacity_session');
    expect(actRes.statusCode).toBe(200);
    expect(actRes.body.data.activities.length).toBeGreaterThanOrEqual(2);

    const resResp = await request(app).get('/api/resources?maxPricePaise=70000');
    expect(resResp.statusCode).toBe(200);
    expect(resResp.body.data.resources.every((r) => r.pricing.basePricePaise <= 70000)).toBe(true);
  });

  test('Customer HTML pages are served cleanly', async () => {
    const pages = ['/', '/pages/sports.html', '/pages/facilities.html', '/pages/facility-detail.html'];
    for (const p of pages) {
      const res = await request(app).get(p);
      expect(res.statusCode).toBe(200);
      expect(res.text).toContain('PlayNexa');
    }
  });
});
