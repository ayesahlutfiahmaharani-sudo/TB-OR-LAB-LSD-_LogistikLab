import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const user = {
  id_pengguna: 17,
  nama: 'Ayu Pratiwi',
  username: 'ayu.pratiwi',
};

const { pool } = vi.hoisted(() => ({
  pool: { execute: vi.fn(), getConnection: vi.fn() },
}));

vi.mock('../src/config/database.js', () => ({ pool }));

let app;
const jwtSecret = 'test-secret-with-more-than-thirty-two-characters';

function token() {
  return jwt.sign({ jti: 'test-batch-token-id' }, jwtSecret, {
    subject: String(user.id_pengguna),
    expiresIn: '1h',
  });
}

function mockUser(role, queryHandler = vi.fn()) {
  pool.execute.mockImplementation(async (sql, params) => {
    if (sql.includes('auth_token_revocations')) return [[], undefined];
    if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
      return [[{ ...user, peran: role }], undefined];
    }

    return queryHandler(sql, params);
  });

  return queryHandler;
}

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
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: '8h',
    BCRYPT_ROUNDS: '4',
  };

  for (const [key, value] of Object.entries(testEnvironment)) {
    vi.stubEnv(key, value);
  }

  app = (await import('../src/app.js')).default;
});

beforeEach(() => {
  pool.execute.mockReset();
  pool.getConnection.mockReset();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Batch endpoints', () => {
  it('returns a batch detail to kepala_lab', async () => {
    mockUser('kepala_lab', async (sql) => {
      if (sql.includes('FROM batch_bahan bb')) {
        return [[{
          id_batch: 31,
          kode_batch: 'BTH-20261210-ABCD1234',
          id_bahan: 1,
          nama_bahan: 'Etanol',
          satuan: 'liter',
          jumlah_awal: '5.00',
          stok_sisa: '5.00',
          tanggal_masuk: '2026-12-10',
          tanggal_kedaluwarsa: null,
          status_kedaluwarsa: 'tanpa_kedaluwarsa',
          id_pengguna: user.id_pengguna,
        }], undefined];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/batch/31')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id_batch: 31,
      id_bahan: 1,
      status_kedaluwarsa: 'tanpa_kedaluwarsa',
    });
  });

  it('allows kepala_lab to list batches', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }], undefined];
      if (sql.includes('FROM batch_bahan')) return [[], undefined];

      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('kepala_lab', queryHandler);

    const response = await request(app)
      .get('/api/v1/batch?id_bahan=1&status_kedaluwarsa=aman&masih_ada_stok=true&page=2&limit=5')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [],
      meta: { page: 2, limit: 5, total: 0 },
    });
    expect(queryHandler).toHaveBeenCalledTimes(2);
    expect(queryHandler.mock.calls[0][0]).toContain('bb.id_bahan = ?');
    expect(queryHandler.mock.calls[0][0]).toContain('bb.stok_sisa > 0');
    expect(queryHandler.mock.calls[0][0]).toContain('DATE_ADD(CURDATE(), INTERVAL 30 DAY)');
    expect(queryHandler.mock.calls[0][1]).toEqual([1]);
    expect(queryHandler.mock.calls[1][1]).toEqual([1, 5, 5]);
  });

  it('rejects batch reads for dosen_asisten', async () => {
    mockUser('dosen_asisten');

    const response = await request(app)
      .get('/api/v1/batch')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(403);
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });

  it('rejects batch creation for kepala_lab', async () => {
    mockUser('kepala_lab');

    const response = await request(app)
      .post('/api/v1/batch')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        id_bahan: 1,
        jumlah_awal: 5,
        tanggal_masuk: '2026-12-10',
      });

    expect(response.status).toBe(403);
    expect(pool.getConnection).not.toHaveBeenCalled();
  });

  it('creates a batch and its stock-in mutation in the same transaction', async () => {
    const connection = {
      beginTransaction: vi.fn(),
      execute: vi.fn()
        .mockResolvedValueOnce([[{
          id_bahan: 1,
          satuan: 'liter',
        }], undefined])
        .mockResolvedValueOnce([{ insertId: 31 }, undefined])
        .mockResolvedValueOnce([{ insertId: 41 }, undefined])
        .mockResolvedValueOnce([[{
          id_batch: 31,
          kode_batch: 'BTH-20261210-ABCD1234',
          id_bahan: 1,
          nama_bahan: 'Etanol',
          satuan: 'liter',
          jumlah_awal: '5.00',
          stok_sisa: '5.00',
          tanggal_masuk: '2026-12-10',
          tanggal_kedaluwarsa: null,
          id_pengguna: user.id_pengguna,
        }], undefined]),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/batch')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        id_bahan: 1,
        jumlah_awal: 5,
        tanggal_masuk: '2026-12-10',
      });

    expect(response.status).toBe(201);
    expect(response.body.status).toBe('success');
    expect(response.body.data).toMatchObject({
      id_batch: 31,
      id_bahan: 1,
      nama_bahan: 'Etanol',
      satuan: 'liter',
      jumlah_awal: 5,
      stok_sisa: 5,
      id_pengguna: user.id_pengguna,
    });
    expect(connection.beginTransaction).toHaveBeenCalledOnce();
    expect(connection.commit).toHaveBeenCalledOnce();
    expect(connection.rollback).not.toHaveBeenCalled();
    expect(connection.execute).toHaveBeenCalledTimes(4);
    expect(connection.execute.mock.calls[2][0]).toContain("'masuk', 'batch_baru'");
    expect(connection.release).toHaveBeenCalledOnce();
  });

  it('rolls back batch creation if its stock mutation cannot be recorded', async () => {
    const connection = {
      beginTransaction: vi.fn(),
      execute: vi.fn()
        .mockResolvedValueOnce([[{ id_bahan: 1, satuan: 'liter' }], undefined])
        .mockResolvedValueOnce([{ insertId: 31 }, undefined])
        .mockRejectedValueOnce(new Error('mutation insert failed')),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/batch')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        id_bahan: 1,
        jumlah_awal: 5,
        tanggal_masuk: '2026-12-10',
      });

    expect(response.status).toBe(500);
    expect(connection.rollback).toHaveBeenCalledOnce();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledOnce();
  });

  it('requires authentication to read batches', async () => {
    const response = await request(app).get('/api/v1/batch');

    expect(response.status).toBe(401);
  });

  it('returns the documented validation error for invalid list filters', async () => {
    const queryHandler = vi.fn();
    mockUser('laboran', queryHandler);

    const response = await request(app)
      .get('/api/v1/batch?status_kedaluwarsa=expired')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'Validasi gagal',
      errors: [{ field: 'status_kedaluwarsa' }],
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });
});
