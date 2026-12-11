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
  return jwt.sign({ jti: 'peringatan-test-token' }, jwtSecret, {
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

describe('GET /peringatan/stok-menipis', () => {
  it('returns active low-stock materials for kepala_lab', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('FROM bahan b') && sql.includes('HAVING')) {
        return [[
          {
            id_bahan: 5,
            nama_bahan: 'Masker',
            satuan: 'pcs',
            stok_tersedia: '4.00',
            batas_minimum: '10.00',
          },
          {
            id_bahan: 6,
            nama_bahan: 'Kapas',
            satuan: 'botol',
            stok_tersedia: '10.00',
            batas_minimum: '10.00',
          },
        ], undefined];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('kepala_lab', queryHandler);

    const response = await request(app)
      .get('/api/v1/peringatan/stok-menipis')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [
        {
          id_bahan: 5,
          nama_bahan: 'Masker',
          satuan: 'pcs',
          stok_tersedia: 4,
          batas_minimum: 10,
        },
        {
          id_bahan: 6,
          nama_bahan: 'Kapas',
          satuan: 'botol',
          stok_tersedia: 10,
          batas_minimum: 10,
        },
      ],
    });

    expect(queryHandler).toHaveBeenCalledTimes(1);
    expect(queryHandler.mock.calls[0][0]).toContain('b.status_aktif = TRUE');
    expect(queryHandler.mock.calls[0][0]).toContain(
      'bb.tanggal_kedaluwarsa >= CURDATE()',
    );
    expect(queryHandler.mock.calls[0][0]).toContain(
      'HAVING stok_tersedia <= b.batas_minimum',
    );
  });

  it('allows laboran to read low-stock warnings', async () => {
    mockUser('laboran', async (sql) => {
      if (sql.includes('FROM bahan b')) return [[[]][0], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/peringatan/stok-menipis')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'success', data: [] });
  });

  it('rejects dosen_asisten', async () => {
    mockUser('dosen_asisten');

    const response = await request(app)
      .get('/api/v1/peringatan/stok-menipis')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(403);
  });

  it('rejects requests without a token', async () => {
    const response = await request(app).get(
      '/api/v1/peringatan/stok-menipis',
    );

    expect(response.status).toBe(401);
  });
});
