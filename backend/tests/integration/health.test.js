import request from 'supertest';
import { createApp } from '../../src/app.js';

describe('Phase 1 Foundation Integration Tests', () => {
  const app = createApp();

  test('GET /api/health returns 200 with standard envelope and security headers', async () => {
    const res = await request(app).get('/api/health');

    expect(res.statusCode).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('PlayNexa API is healthy');
    expect(res.body.data.service).toBe('PlayNexa');
    expect(res.body.data.database).toHaveProperty('state');

    // Security headers check
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-request-id']).toBeDefined();
  });

  test('Unknown API route returns uniform JSON 404 envelope', async () => {
    const res = await request(app).get('/api/non-existent-endpoint');

    expect(res.statusCode).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
    expect(res.body.data).toBeNull();
  });

  test('GET / serves the PlayNexa foundation HTML shell', async () => {
    const res = await request(app).get('/');

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('PlayNexa');
  });

  test('GET /api/auth/session returns 200 without 401 noise when logged out and favicon resolves cleanly', async () => {
    const sessionRes = await request(app).get('/api/auth/session');
    expect(sessionRes.statusCode).toBe(200);
    expect(sessionRes.body.data.authenticated).toBe(false);
    expect(sessionRes.body.data.user).toBeNull();

    const icoRes = await request(app).get('/favicon.ico');
    expect(icoRes.statusCode).toBe(200);
  });
});
