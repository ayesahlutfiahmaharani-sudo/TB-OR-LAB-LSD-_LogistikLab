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
  return jwt.sign({ jti: 'stok-test-token' }, jwtSecret, {
    subject: String(user.id_pengguna),
    expiresIn: '1h',
  });
}

describe('GET /pengembalian', () => {
    it('lists returns with pagination for laboran', async () => {
      const queryHandler = vi.fn(async (sql) => {
        if (sql.includes('COUNT(*)')) return [[{ total: 1 }], undefined];
        if (sql.includes('FROM pengembalian p')) {
          return [[{
            id_pengembalian: 8,
            id_detail_penyerahan: 40,
            id_batch: 3,
            kode_batch: 'BTH-20261211-001',
            jumlah_sisa: '2.50',
            waktu_pengembalian: new Date('2026-12-11T10:00:00.000Z'),
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });
      mockUser('laboran', queryHandler);

      const response = await request(app)
        .get('/api/v1/pengembalian?page=2&limit=50')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        status: 'success',
        data: [{
          id_pengembalian: 8,
          id_detail_penyerahan: 40,
          id_batch: 3,
          kode_batch: 'BTH-20261211-001',
          jumlah_sisa: 2.5,
          waktu_pengembalian: '2026-12-11T10:00:00.000Z',
        }],
        meta: { page: 2, limit: 50, total: 1 },
      });
    });

    it('rejects kepala_lab and dosen_asisten', async () => {
      mockUser('kepala_lab');
      const kepalaResponse = await request(app)
        .get('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`);
      expect(kepalaResponse.status).toBe(403);

      mockUser('dosen_asisten');
      const dosenResponse = await request(app)
        .get('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`);
      expect(dosenResponse.status).toBe(403);
    });

    it('rejects requests without a token', async () => {
      const response = await request(app).get('/api/v1/pengembalian');
      expect(response.status).toBe(401);
    });
  });

describe('POST /pengembalian', () => {
    it('returns batches to origin and records masuk mutations atomically', async () => {
      const connection = {
        execute: vi.fn(async (sql) => {
          if (sql.includes('FROM detail_penyerahan dp') && sql.includes('FOR UPDATE')) {
            return [[{
              id_detail_penyerahan: 40,
              id_batch: 3,
              kode_batch: 'BTH-20261211-001',
              jumlah_diserahkan: '5.00',
              stok_sisa: '8.00',
            }], undefined];
          }
          if (sql.includes('COALESCE(SUM(p.jumlah_sisa)')) {
            return [[{ returned: '1.00' }], undefined];
          }
          if (sql.includes('INSERT INTO pengembalian')) {
            return [{ insertId: 8 }, undefined];
          }
          if (sql.includes('UPDATE batch_bahan')) {
            return [{ affectedRows: 1 }, undefined];
          }
          if (sql.includes('INSERT INTO mutasi_stok')) {
            return [{ insertId: 30 }, undefined];
          }
          if (sql.includes('FROM pengembalian p')) {
            return [[{
              id_pengembalian: 8,
              id_detail_penyerahan: 40,
              id_batch: 3,
              kode_batch: 'BTH-20261211-001',
              jumlah_sisa: '2.50',
              waktu_pengembalian: new Date('2026-12-11T10:00:00.000Z'),
            }], undefined];
          }
          throw new Error(`Unexpected query: ${sql}`);
        }),
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn(),
        release: vi.fn(),
      };
      pool.getConnection.mockResolvedValue(connection);
      mockUser('laboran');

      const response = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [{ id_detail_penyerahan: 40, jumlah_sisa: 2.5 }] });

      expect(response.status).toBe(201);
      expect(response.body.data).toEqual([{
        id_pengembalian: 8,
        id_detail_penyerahan: 40,
        id_batch: 3,
        kode_batch: 'BTH-20261211-001',
        jumlah_sisa: 2.5,
        waktu_pengembalian: '2026-12-11T10:00:00.000Z',
      }]);
      expect(connection.commit).toHaveBeenCalled();
    });

    it('rejects total return above delivered quantity with 422', async () => {
      const connection = {
        execute: vi.fn(async (sql) => {
          if (sql.includes('FROM detail_penyerahan dp') && sql.includes('FOR UPDATE')) {
            return [[{
              id_detail_penyerahan: 40,
              id_batch: 3,
              kode_batch: 'BTH-20261211-001',
              jumlah_diserahkan: '5.00',
              stok_sisa: '8.00',
            }], undefined];
          }
          if (sql.includes('COALESCE(SUM(p.jumlah_sisa)')) {
            return [[{ returned: '4.00' }], undefined];
          }
          throw new Error(`Unexpected query: ${sql}`);
        }),
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn(),
        release: vi.fn(),
      };
      pool.getConnection.mockResolvedValue(connection);
      mockUser('laboran');

      const response = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [{ id_detail_penyerahan: 40, jumlah_sisa: 2 }] });

      expect(response.status).toBe(422);
      expect(connection.rollback).toHaveBeenCalled();
    });

    it('returns 404 for missing detail and 422 for invalid payload', async () => {
      const connection = {
        execute: vi.fn(async () => [[], undefined]),
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn(),
        release: vi.fn(),
      };
      pool.getConnection.mockResolvedValue(connection);
      mockUser('laboran');

      const missing = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [{ id_detail_penyerahan: 999, jumlah_sisa: 1 }] });
      expect(missing.status).toBe(404);

      const invalid = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [] });
      expect(invalid.status).toBe(422);
    });

    it('rejects dosen_asisten and kepala_lab', async () => {
      mockUser('dosen_asisten');
      const dosenResponse = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [{ id_detail_penyerahan: 40, jumlah_sisa: 1 }] });
      expect(dosenResponse.status).toBe(403);

      mockUser('kepala_lab');
      const kepalaResponse = await request(app)
        .post('/api/v1/pengembalian')
        .set('Authorization', `Bearer ${token()}`)
        .send({ items: [{ id_detail_penyerahan: 40, jumlah_sisa: 1 }] });
      expect(kepalaResponse.status).toBe(403);
    });
});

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
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('PORT', '3000');
  vi.stubEnv('CORS_ORIGIN', 'http://localhost:5173');
  vi.stubEnv('DB_HOST', '127.0.0.1');
  vi.stubEnv('DB_PORT', '3306');
  vi.stubEnv('DB_NAME', 'logistiklab_test');
  vi.stubEnv('DB_USER', 'test');
  vi.stubEnv('DB_PASSWORD', '');
  vi.stubEnv('JWT_SECRET', jwtSecret);
  vi.stubEnv('JWT_EXPIRES_IN', '8h');
  vi.stubEnv('BCRYPT_ROUNDS', '4');

  app = (await import('../src/app.js')).default;
});

beforeEach(() => {
  pool.execute.mockReset();
  pool.getConnection.mockReset();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('GET /penyesuaian-stok', () => {
  it('lists adjustments with pagination for laboran', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 1 }], undefined];
      if (sql.includes('FROM kelola_stok ks')) {
        return [[{
          id_kelola: 4,
          id_batch: 3,
          kode_batch: 'BTH-20261211-001',
          jenis: 'kurang',
          jumlah: '2.00',
          alasan: 'Bahan pecah',
          waktu_kelola: new Date('2026-12-11T10:00:00.000Z'),
          stok_sisa_baru: '8.00',
          id_pengguna: 17,
          nama_pengguna: 'Ayu Pratiwi',
          username_pengguna: 'ayu.pratiwi',
        }], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('laboran', queryHandler);

    const response = await request(app)
      .get('/api/v1/penyesuaian-stok?id_batch=3&jenis=kurang&page=2&limit=50')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [{
        id_kelola: 4,
        id_batch: 3,
        kode_batch: 'BTH-20261211-001',
        jenis: 'kurang',
        jumlah: 2,
        alasan: 'Bahan pecah',
        waktu_kelola: '2026-12-11T10:00:00.000Z',
        stok_sisa_baru: 8,
        pengguna: {
          id_pengguna: 17,
          nama: 'Ayu Pratiwi',
          username: 'ayu.pratiwi',
        },
      }],
      meta: { page: 2, limit: 50, total: 1 },
    });
  });

  it('allows kepala_lab to list adjustments', async () => {
    mockUser('kepala_lab', async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }], undefined];
      if (sql.includes('FROM kelola_stok ks')) return [[[]][0], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
  });

  it('rejects dosen_asisten', async () => {
    mockUser('dosen_asisten');

    const response = await request(app)
      .get('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(403);
  });
});

describe('POST /penyesuaian-stok', () => {
  it('adds stock and records a masuk mutation atomically', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_batch, kode_batch, stok_sisa')) {
          return [[{ id_batch: 3, kode_batch: 'BTH-20261211-001', stok_sisa: '8.00' }], undefined];
        }
        if (sql.includes('INSERT INTO kelola_stok')) return [{ insertId: 4 }, undefined];
        if (sql.includes('UPDATE batch_bahan')) return [{ affectedRows: 1 }, undefined];
        if (sql.includes('INSERT INTO mutasi_stok')) return [{ insertId: 9 }, undefined];
        if (sql.includes('FROM kelola_stok ks')) {
          return [[{
            id_kelola: 4,
            id_batch: 3,
            kode_batch: 'BTH-20261211-001',
            jenis: 'tambah',
            jumlah: '2.00',
            alasan: 'Hasil hitung ulang',
            waktu_kelola: new Date('2026-12-11T10:00:00.000Z'),
            stok_sisa_baru: '10.00',
            id_pengguna: 17,
            nama_pengguna: 'Ayu Pratiwi',
            username_pengguna: 'ayu.pratiwi',
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 3, jenis: 'tambah', jumlah: 2, alasan: 'Hasil hitung ulang' });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      id_kelola: 4,
      id_batch: 3,
      jenis: 'tambah',
      jumlah: 2,
      stok_sisa_baru: 10,
    });
    expect(connection.commit).toHaveBeenCalled();
  });

  it('reduces stock and records a keluar mutation atomically', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_batch, kode_batch, stok_sisa')) {
          return [[{ id_batch: 3, kode_batch: 'BTH-20261211-001', stok_sisa: '8.00' }], undefined];
        }
        if (sql.includes('INSERT INTO kelola_stok')) return [{ insertId: 5 }, undefined];
        if (sql.includes('UPDATE batch_bahan')) return [{ affectedRows: 1 }, undefined];
        if (sql.includes('INSERT INTO mutasi_stok')) return [{ insertId: 10 }, undefined];
        if (sql.includes('FROM kelola_stok ks')) {
          return [[{
            id_kelola: 5,
            id_batch: 3,
            kode_batch: 'BTH-20261211-001',
            jenis: 'kurang',
            jumlah: '3.00',
            alasan: 'Bahan rusak',
            waktu_kelola: new Date('2026-12-11T10:00:00.000Z'),
            stok_sisa_baru: '5.00',
            id_pengguna: 17,
            nama_pengguna: 'Ayu Pratiwi',
            username_pengguna: 'ayu.pratiwi',
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 3, jenis: 'kurang', jumlah: 3, alasan: 'Bahan rusak' });

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      jenis: 'kurang',
      jumlah: 3,
      stok_sisa_baru: 5,
    });
    expect(connection.commit).toHaveBeenCalled();
  });

  it('rejects reduction below zero and rolls back', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_batch, kode_batch, stok_sisa')) {
          return [[{ id_batch: 3, kode_batch: 'BTH-20261211-001', stok_sisa: '1.00' }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 3, jenis: 'kurang', jumlah: 2, alasan: 'Bahan rusak' });

    expect(response.status).toBe(422);
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 404 for missing batch', async () => {
    const connection = {
      execute: vi.fn(async () => [[], undefined]),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 99, jenis: 'tambah', jumlah: 2, alasan: 'Koreksi fisik' });

    expect(response.status).toBe(404);
  });

  it('rejects dosen_asisten and invalid payload', async () => {
    mockUser('dosen_asisten');

    const roleResponse = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 3, jenis: 'tambah', jumlah: 2, alasan: 'Koreksi fisik' });

    expect(roleResponse.status).toBe(403);

    mockUser('laboran');
    const invalidResponse = await request(app)
      .post('/api/v1/penyesuaian-stok')
      .set('Authorization', `Bearer ${token()}`)
      .send({ id_batch: 3, jenis: 'kurang', jumlah: 0, alasan: 'x' });

    expect(invalidResponse.status).toBe(422);
  });
});
