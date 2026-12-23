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
  return jwt.sign({ jti: 'test-token-id' }, jwtSecret, {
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

describe('Bahan endpoints', () => {
  it('creates a bahan for laboran and maps its category to the database enum', async () => {
    const material = {
      id_bahan: 2,
      nama_bahan: 'HCl',
      kategori: 'Bahan',
      satuan: 'liter',
      batas_minimum: '1.00',
      status_aktif: 1,
      lokasi_simpan: 'Lemari B',
      stok_total: '0.00',
      stok_tersedia: '0.00',
    };
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('INSERT INTO bahan')) return [{ insertId: 2 }, undefined];
      if (sql.includes('FROM bahan b')) return [[material], undefined];

      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('laboran', queryHandler);

    const response = await request(app)
      .post('/api/v1/bahan')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'HCl',
        kategori: 'bahan',
        satuan: 'liter',
        batas_minimum: 1,
        lokasi_simpan: 'Lemari B',
      });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      id_bahan: 2,
      kategori: 'bahan',
      status_aktif: true,
    });
    expect(queryHandler.mock.calls[0][1]).toEqual([
      'HCl',
      'Bahan',
      'liter',
      1,
      'Lemari B',
    ]);
  });

  it('returns conflict when creating a bahan with a duplicate name', async () => {
    const duplicateError = Object.assign(new Error('duplicate entry'), {
      code: 'ER_DUP_ENTRY',
    });
    mockUser('laboran', async () => {
      throw duplicateError;
    });

    const response = await request(app)
      .post('/api/v1/bahan')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'hexane',
        kategori: 'bahan',
        satuan: 'liter',
        batas_minimum: 1,
        lokasi_simpan: 'Rak A',
      });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      status: 'error',
      message: 'Nama bahan sudah digunakan',
    });
  });

  it('lists materials with stock totals and normalized API fields for any authenticated role', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 1 }], undefined];
      if (sql.includes('FROM bahan b')) {
        return [
          [
            {
              id_bahan: 1,
              nama_bahan: 'Etanol',
              kategori: 'Bahan',
              satuan: 'liter',
              batas_minimum: '2.00',
              status_aktif: 1,
              lokasi_simpan: 'Rak A',
              stok_total: '12.00',
              stok_tersedia: '10.00',
            },
          ],
          undefined,
        ];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('dosen_asisten', queryHandler);

    const response = await request(app)
      .get('/api/v1/bahan?search=Etanol&kategori=bahan&status_aktif=true&page=1&limit=20')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [
        {
          id_bahan: 1,
          nama_bahan: 'Etanol',
          kategori: 'bahan',
          satuan: 'liter',
          batas_minimum: 2,
          status_aktif: true,
          lokasi_simpan: 'Rak A',
          stok_total: 12,
          stok_tersedia: 10,
        },
      ],
      meta: { page: 1, limit: 20, total: 1 },
    });
    expect(queryHandler).toHaveBeenCalledTimes(2);
    expect(queryHandler.mock.calls[0][1]).toEqual(['%Etanol%', 'bahan', true]);
    expect(queryHandler.mock.calls[1][1]).toEqual([
      '%Etanol%',
      'bahan',
      true,
      20,
      0,
    ]);
  });

  it('returns a material detail to any authenticated role', async () => {
    mockUser('kepala_lab', async (sql) => {
      if (sql.includes('FROM bahan b')) {
        return [[{
          id_bahan: 1,
          nama_bahan: 'Etanol',
          kategori: 'Bahan',
          satuan: 'liter',
          batas_minimum: '2.00',
          status_aktif: 1,
          lokasi_simpan: 'Rak A',
          stok_total: '0.00',
          stok_tersedia: '0.00',
        }], undefined];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/bahan/1')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id_bahan: 1,
      kategori: 'bahan',
      stok_total: 0,
    });
  });

  it('rejects material writes from a non-laboran role', async () => {
    mockUser('dosen_asisten');

    const response = await request(app)
      .post('/api/v1/bahan')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'Etanol',
        kategori: 'bahan',
        satuan: 'liter',
        batas_minimum: 2,
        lokasi_simpan: 'Rak A',
      });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      status: 'error',
      message: 'Anda tidak berhak mengakses fitur ini',
    });
    expect(pool.execute).toHaveBeenCalledTimes(2);
  });

  it('rejects changing the unit after a material has a batch', async () => {
    const connection = {
      beginTransaction: vi.fn(),
      execute: vi.fn()
        .mockResolvedValueOnce([[{
          id_bahan: 1,
          nama_bahan: 'Etanol',
          kategori: 'Bahan',
          satuan: 'liter',
          batas_minimum: '2.00',
          status_aktif: 1,
          lokasi_simpan: 'Rak A',
        }], undefined])
        .mockResolvedValueOnce([[{ total: 1 }], undefined]),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .put('/api/v1/bahan/1')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'Etanol',
        kategori: 'bahan',
        satuan: 'ml',
        batas_minimum: 2,
        lokasi_simpan: 'Rak A',
      });

    expect(response.status).toBe(422);
    expect(connection.rollback).toHaveBeenCalledOnce();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledOnce();
  });

  it('updates material details when the unit remains unchanged', async () => {
    const connection = {
      beginTransaction: vi.fn(),
      execute: vi.fn()
        .mockResolvedValueOnce([[{ id_bahan: 1, satuan: 'liter' }], undefined])
        .mockResolvedValueOnce([{ affectedRows: 1 }, undefined])
        .mockResolvedValueOnce([[{
          id_bahan: 1,
          nama_bahan: 'Etanol 96%',
          kategori: 'Bahan',
          satuan: 'liter',
          batas_minimum: '3.00',
          status_aktif: 1,
          lokasi_simpan: 'Rak Baru',
          stok_total: '0.00',
          stok_tersedia: '0.00',
        }], undefined]),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .put('/api/v1/bahan/1')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'Etanol 96%',
        kategori: 'bahan',
        satuan: 'liter',
        batas_minimum: 3,
        lokasi_simpan: 'Rak Baru',
      });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      nama_bahan: 'Etanol 96%',
      satuan: 'liter',
      batas_minimum: 3,
    });
    expect(connection.commit).toHaveBeenCalledOnce();
    expect(connection.rollback).not.toHaveBeenCalled();
  });

  it('returns conflict when updating to a duplicate material name', async () => {
    const duplicateError = Object.assign(new Error('duplicate entry'), {
      code: 'ER_DUP_ENTRY',
    });
    const connection = {
      beginTransaction: vi.fn(),
      execute: vi.fn()
        .mockResolvedValueOnce([[{ id_bahan: 1, satuan: 'liter' }], undefined])
        .mockRejectedValueOnce(duplicateError),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .put('/api/v1/bahan/1')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        nama_bahan: 'hexane',
        kategori: 'bahan',
        satuan: 'liter',
        batas_minimum: 2,
        lokasi_simpan: 'Rak A',
      });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      status: 'error',
      message: 'Nama bahan sudah digunakan',
    });
    expect(connection.rollback).toHaveBeenCalledOnce();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalledOnce();
  });

  it('updates the active status for a laboran', async () => {
    mockUser('laboran', async (sql) => {
      if (sql.includes('SELECT id_bahan FROM bahan')) {
        return [[{ id_bahan: 1 }], undefined];
      }
      if (sql.includes('UPDATE bahan SET status_aktif')) {
        return [{ affectedRows: 1 }, undefined];
      }
      if (sql.includes('FROM bahan b')) {
        return [[{
          id_bahan: 1,
          nama_bahan: 'Etanol',
          kategori: 'Bahan',
          satuan: 'liter',
          batas_minimum: '2.00',
          status_aktif: 0,
          lokasi_simpan: 'Rak A',
          stok_total: '0.00',
          stok_tersedia: '0.00',
        }], undefined];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .patch('/api/v1/bahan/1/status')
      .set('Authorization', `Bearer ${token()}`)
      .send({ status_aktif: false });

    expect(response.status).toBe(200);
    expect(response.body.data.status_aktif).toBe(false);
  });

  it('requires authentication to read materials', async () => {
    const response = await request(app).get('/api/v1/bahan');

    expect(response.status).toBe(401);
  });

  it('returns the documented validation error for invalid list filters', async () => {
    const queryHandler = vi.fn();
    mockUser('laboran', queryHandler);

    const response = await request(app)
      .get('/api/v1/bahan?status_aktif=active')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'Validasi gagal',
      errors: [{ field: 'status_aktif' }],
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });
});
