import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';

const testUser = {
  id_pengguna: 17,
  nama: 'Ayu Pratiwi',
  username: 'ayu.pratiwi',
  peran: 'dosen_asisten',
};

const { pool } = vi.hoisted(() => ({
  pool: { execute: vi.fn() },
}));

vi.mock('../src/config/database.js', () => ({ pool }));

let app;
let passwordHash;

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

  passwordHash = await bcrypt.hash('password123', 4);
  app = (await import('../src/app.js')).default;
});

beforeEach(() => {
  pool.execute.mockReset();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Auth endpoints', () => {
  it('registers a dosen_asisten account without returning its password hash', async () => {
    pool.execute.mockResolvedValueOnce([{ insertId: testUser.id_pengguna }, undefined]);

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        nama: testUser.nama,
        username: testUser.username,
        password: 'password123',
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ status: 'success', data: testUser });
    expect(pool.execute).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO pengguna'),
      [testUser.nama, testUser.username, expect.any(String), 'dosen_asisten'],
    );
    expect(pool.execute.mock.calls[0][1][2]).not.toBe('password123');
  });

  it('rejects attempts to provide a role during public registration', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        nama: testUser.nama,
        username: testUser.username,
        password: 'password123',
        peran: 'laboran',
      });

    expect(response.status).toBe(422);
    expect(response.body.status).toBe('error');
    expect(pool.execute).not.toHaveBeenCalled();
  });

  it('returns 409 when a username is already registered', async () => {
    pool.execute.mockRejectedValueOnce({ code: 'ER_DUP_ENTRY' });

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        nama: testUser.nama,
        username: testUser.username,
        password: 'password123',
      });

    expect(response.status).toBe(409);
  });

  it('logs in and returns a bearer token with the public user profile', async () => {
    pool.execute.mockResolvedValueOnce([
      [{ ...testUser, password: passwordHash }],
      undefined,
    ]);

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: testUser.username, password: 'password123' });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('success');
    expect(response.body.data.pengguna).toEqual(testUser);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data).not.toHaveProperty('pengguna.password');
  });

  it('rejects invalid login credentials with 401', async () => {
    pool.execute.mockResolvedValueOnce([[], undefined]);

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: testUser.username, password: 'incorrect!' });

    expect(response.status).toBe(401);
  });

  it('returns the authenticated user from GET /auth/me', async () => {
    pool.execute.mockResolvedValueOnce([
      [{ ...testUser, password: passwordHash }],
      undefined,
    ]);

    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: testUser.username, password: 'password123' });
    pool.execute
      .mockResolvedValueOnce([[], undefined])
      .mockResolvedValueOnce([[testUser], undefined]);

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.data.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'success', data: testUser });
  });

  it('revokes the current token on logout', async () => {
    pool.execute.mockResolvedValueOnce([
      [{ ...testUser, password: passwordHash }],
      undefined,
    ]);
    const login = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: testUser.username, password: 'password123' });
    pool.execute
      .mockResolvedValueOnce([[], undefined])
      .mockResolvedValueOnce([[testUser], undefined])
      .mockResolvedValueOnce([{ affectedRows: 0 }, undefined])
      .mockResolvedValueOnce([{ affectedRows: 1 }, undefined]);

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${login.body.data.token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: { message: 'Berhasil logout' },
    });
    expect(pool.execute).toHaveBeenLastCalledWith(
      expect.stringContaining('INSERT INTO auth_token_revocations'),
      [expect.any(String), expect.any(Number)],
    );

    pool.execute.mockResolvedValueOnce([[{ jti: 'revoked' }], undefined]);
    const meResponse = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${login.body.data.token}`);

    expect(meResponse.status).toBe(401);
  });

  it('requires a valid bearer token for protected endpoints', async () => {
    const response = await request(app).get('/api/v1/auth/me');

    expect(response.status).toBe(401);
  });
});
