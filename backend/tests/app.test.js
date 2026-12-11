import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';

let app;

beforeAll(async () => {
  const testEnvironment = {
    NODE_ENV: 'test',
    PORT: '3000',
    CORS_ORIGIN: 'http://localhost:5173',
    DB_HOST: '127.0.0.1',
    DB_PORT: '3306',
    DB_NAME: 'logistiklab_test',
    DB_USER: 'test',
    DB_PASSWORD: '',
    JWT_SECRET: 'test-secret-with-more-than-thirty-two-characters',
    JWT_EXPIRES_IN: '8h',
    BCRYPT_ROUNDS: '4',
  };

  for (const [key, value] of Object.entries(testEnvironment)) {
    vi.stubEnv(key, value);
  }

  app = (await import('../src/app.js')).default;
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Express app', () => {
  it('returns a successful health response', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: { status: 'ok' },
    });
  });

  it('serves the OpenAPI contract as JSON', async () => {
    const response = await request(app).get('/api-docs/openapi.json');

    expect(response.status).toBe(200);
    expect(response.body.info.title).toBe('LogistikLab API');
    expect(response.body.paths['/auth/login']).toBeDefined();
  });

  it('serves the Swagger UI for API documentation', async () => {
    const response = await request(app).get('/api-docs/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('LogistikLab API Docs');
    expect(response.headers['content-security-policy']).toContain(
      "script-src 'self' 'unsafe-inline'",
    );
  });

  it('returns the standard error shape for unknown routes', async () => {
    const response = await request(app).get('/api/v1/not-implemented');

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      status: 'error',
      message: 'Endpoint tidak ditemukan',
    });
  });

  it('allows requests from the configured frontend origin', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');

    expect(response.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
  });

  it('does not allow a different frontend origin', async () => {
    const response = await request(app)
      .get('/health')
      .set('Origin', 'http://untrusted.example');

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns a consistent error response for malformed JSON', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .set('Content-Type', 'application/json')
      .send('{');

    expect(response.status).toBe(400);
    expect(response.body.status).toBe('error');
    expect(response.body.message).toBeTruthy();
  });

  it('wires the low-stock warning route behind authentication', async () => {
    const response = await request(app).get('/api/v1/peringatan/stok-menipis');

    expect(response.status).toBe(401);
  });

  it('wires the mutation log route behind authentication', async () => {
    const response = await request(app).get('/api/v1/mutasi');

    expect(response.status).toBe(401);
  });

  it('wires the semester report route behind authentication', async () => {
    const response = await request(app).get(
      '/api/v1/laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil',
    );

    expect(response.status).toBe(401);
  });
});
