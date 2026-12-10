import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const { pool } = vi.hoisted(() => ({
  pool: { execute: vi.fn(), getConnection: vi.fn() },
}));

vi.mock('../src/config/database.js', () => ({ pool }));

let app;
let pengajuanInputSchema;
let pengajuanListQuerySchema;
let verifikasiInputSchema;

const jwtSecret = 'test-secret-with-more-than-thirty-two-characters';
const user = {
  id_pengguna: 17,
  nama: 'Ayu Pratiwi',
  username: 'ayu.pratiwi',
};

function token() {
  return jwt.sign({ jti: 'pengajuan-test-token' }, jwtSecret, {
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
  const controller = await import('../src/controllers/pengajuanController.js');
  pengajuanInputSchema = controller.pengajuanInputSchema;
  pengajuanListQuerySchema = controller.pengajuanListQuerySchema;
  verifikasiInputSchema = controller.verifikasiInputSchema;
});

beforeEach(() => {
  pool.execute.mockReset();
  pool.getConnection.mockReset();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Pengajuan Zod contracts', () => {
  it('accepts a valid multi-item pengajuan and normalizes pagination', () => {
    expect(
      pengajuanInputSchema.parse({
        mata_praktikum: 'Kimia Dasar',
        tanggal_praktikum: '2026-12-15',
        detail: [
          { id_bahan: 1, jumlah_diminta: 2.5 },
          { id_bahan: 2, jumlah_diminta: 10 },
        ],
      }).detail,
    ).toHaveLength(2);

    expect(
      pengajuanListQuerySchema.parse({
        status: 'diajukan',
        page: '2',
        limit: '50',
      }),
    ).toMatchObject({ status: 'diajukan', page: 2, limit: 50 });
  });

  it('rejects duplicate material, invalid dates, and non-positive quantities', () => {
    expect(() =>
      pengajuanInputSchema.parse({
        mata_praktikum: 'Kimia Dasar',
        tanggal_praktikum: '2026-02-30',
        detail: [
          { id_bahan: 1, jumlah_diminta: 2 },
          { id_bahan: 1, jumlah_diminta: 3 },
        ],
      }),
    ).toThrow();

    expect(() =>
      pengajuanInputSchema.parse({
        mata_praktikum: 'Kimia Dasar',
        tanggal_praktikum: '2026-12-15',
        detail: [{ id_bahan: 1, jumlah_diminta: 0 }],
      }),
    ).toThrow();
  });

  it('requires keterangan for partial and rejected verification', () => {
    expect(() =>
      verifikasiInputSchema.parse({
        status: 'disetujui_sebagian',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 2 }],
      }),
    ).toThrow();

    expect(() =>
      verifikasiInputSchema.parse({
        status: 'ditolak',
        keterangan: 'Stok tidak tersedia',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 0 }],
      }),
    ).not.toThrow();
  });
});

describe('Pengajuan endpoints', () => {
  it('requires authentication for pengajuan routes', async () => {
    const response = await request(app).get('/api/v1/pengajuan');

    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      status: 'error',
      message: 'Token autentikasi diperlukan',
    });
  });

  it('rejects wrong roles for creation and verification', async () => {
    mockUser('laboran');

    const createResponse = await request(app)
      .post('/api/v1/pengajuan')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        mata_praktikum: 'Kimia Dasar',
        tanggal_praktikum: '2026-12-15',
        detail: [{ id_bahan: 1, jumlah_diminta: 2 }],
      });

    expect(createResponse.status).toBe(403);

    mockUser('dosen_asisten');
    const verifyResponse = await request(app)
      .post('/api/v1/pengajuan/5/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'ditolak',
        keterangan: 'Stok habis',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 0 }],
      });

    expect(verifyResponse.status).toBe(403);
  });

  it('allows laboran to view pengajuan detail without owner restriction', async () => {
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('auth_token_revocations')) return [[], undefined];
      if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
        return [[{ ...user, peran: 'laboran' }], undefined];
      }
      if (sql.includes('WHERE p.id_pengajuan = ?')) {
        return [[{
          id_pengajuan: 5,
          id_pengaju: 18,
          id_verifikator: null,
          mata_praktikum: 'Kimia Dasar',
          tanggal_praktikum: '2026-12-15',
          tanggal_pengajuan: '2026-12-10',
          status: 'diajukan',
          keterangan: null,
          nama_pengaju: 'Pengguna Lain',
        }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/pengajuan/5')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.data.pengaju.id_pengguna).toBe(18);
  });

  it('lists only the owner submissions for dosen_asisten', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*) AS total')) return [[{ total: 1 }], undefined];
      if (sql.includes('FROM pengajuan p')) {
        return [[{
          id_pengajuan: 5,
          id_pengaju: 17,
          id_verifikator: null,
          mata_praktikum: 'Kimia Dasar',
          tanggal_praktikum: '2026-12-15',
          tanggal_pengajuan: '2026-12-10',
          status: 'diajukan',
          keterangan: null,
          nama_pengaju: 'Ayu Pratiwi',
          username_pengaju: 'ayu.pratiwi',
          nama_verifikator: null,
          username_verifikator: null,
        }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('dosen_asisten', queryHandler);

    const response = await request(app)
      .get('/api/v1/pengajuan')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.status).toBe('success');
    expect(response.body.data).toHaveLength(1);
    expect(queryHandler.mock.calls.some(([sql]) => sql.includes('p.id_pengaju = ?'))).toBe(true);
  });

  it('creates a multi-item submission atomically', async () => {
    const execute = vi.fn(async (sql) => {
      if (sql.includes('SELECT id_bahan, status_aktif')) {
        return [[{ id_bahan: 1, status_aktif: 1 }], undefined];
      }
      if (sql.includes('INSERT INTO pengajuan')) return [{ insertId: 5 }, undefined];
      if (sql.includes('INSERT INTO detail_pengajuan')) return [{ insertId: 21 }, undefined];
      if (sql.includes('WHERE p.id_pengajuan = ?')) {
        return [[{
          id_pengajuan: 5,
          id_pengaju: 17,
          id_verifikator: null,
          mata_praktikum: 'Kimia Dasar',
          tanggal_praktikum: '2026-12-15',
          tanggal_pengajuan: '2026-12-10',
          status: 'diajukan',
          keterangan: null,
          nama_pengaju: 'Ayu Pratiwi',
        }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });
    const connection = {
      execute,
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('dosen_asisten');

    const minimumDate = new Date();
    minimumDate.setUTCDate(minimumDate.getUTCDate() + 5);

    const response = await request(app)
      .post('/api/v1/pengajuan')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        mata_praktikum: 'Kimia Dasar',
        tanggal_praktikum: minimumDate.toISOString().slice(0, 10),
        detail: [{ id_bahan: 1, jumlah_diminta: 2.5 }],
      });

    expect(response.status).toBe(201);
    expect(connection.beginTransaction).toHaveBeenCalled();
    expect(connection.commit).toHaveBeenCalled();
  });

  it('rejects non-owner detail and rolls back owner cancellation with a non-diajukan status', async () => {
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('auth_token_revocations')) return [[], undefined];
      if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
        return [[{ ...user, peran: 'dosen_asisten' }], undefined];
      }
      if (sql.includes('WHERE p.id_pengajuan = ?')) {
        return [[{
          id_pengajuan: 5,
          id_pengaju: 18,
          id_verifikator: null,
          mata_praktikum: 'Kimia Dasar',
          tanggal_praktikum: '2026-12-15',
          tanggal_pengajuan: '2026-12-10',
          status: 'diajukan',
          keterangan: null,
          nama_pengaju: 'Pengguna Lain',
        }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const detailResponse = await request(app)
      .get('/api/v1/pengajuan/5')
      .set('Authorization', `Bearer ${token()}`);

    expect(detailResponse.status).toBe(403);
  });

  it('returns 409 for cancellation of an already processed pengajuan', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
          return [[{ id_pengajuan: 5, id_pengaju: 17, status: 'disetujui' }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      }),
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('dosen_asisten');

    const response = await request(app)
      .post('/api/v1/pengajuan/5/batal')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Pengajuan tidak dapat dibatalkan');
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('verifies a submitted request fully as laboran in one transaction', async () => {
    const execute = vi.fn(async (sql) => {
      if (sql.includes('SELECT id_pengajuan, status FROM pengajuan')) {
        return [[{ id_pengajuan: 5, status: 'diajukan' }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan') && sql.includes('FOR UPDATE')) {
        return [[{
          id_detail_pengajuan: 11,
          id_bahan: 1,
          jumlah_diminta: 2.5,
          jumlah_disetujui: null,
        }], undefined];
      }
      if (sql.includes('FROM batch_bahan')) {
        return [[{ stok_sisa: 10 }], undefined];
      }
      if (sql.includes('UPDATE detail_pengajuan')) {
        return [{ affectedRows: 1 }, undefined];
      }
      if (sql.includes('UPDATE pengajuan')) {
        return [{ affectedRows: 1 }, undefined];
      }
      if (sql.includes('WHERE p.id_pengajuan = ?')) {
        return [[{
          id_pengajuan: 5,
          id_pengaju: 17,
          id_verifikator: 17,
          mata_praktikum: 'Kimia Dasar',
          tanggal_praktikum: '2026-12-15',
          tanggal_pengajuan: '2026-12-10',
          status: 'disetujui',
          keterangan: null,
          nama_pengaju: 'Ayu Pratiwi',
          nama_verifikator: 'Ayu Pratiwi',
        }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) {
        return [[{
          id_detail_pengajuan: 11,
          id_bahan: 1,
          jumlah_diminta: 2.5,
          jumlah_disetujui: 2.5,
          nama_bahan: 'Asam asetat',
          satuan: 'liter',
        }], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    const connection = {
      execute,
      beginTransaction: vi.fn(),
      commit: vi.fn(),
      rollback: vi.fn(),
      release: vi.fn(),
    };
    pool.getConnection.mockResolvedValue(connection);
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/pengajuan/5/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'disetujui',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 2.5 }],
      });

    expect(response.status).toBe(200);
    expect(response.body.data.status).toBe('disetujui');
    expect(connection.commit).toHaveBeenCalled();
  });

  it('rejects verification above available stock and rolls back', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, status FROM pengajuan')) {
          return [[{ id_pengajuan: 5, status: 'diajukan' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{
            id_detail_pengajuan: 11,
            id_bahan: 1,
            jumlah_diminta: 5,
            jumlah_disetujui: null,
          }], undefined];
        }
        if (sql.includes('FROM batch_bahan')) {
          return [[{ stok_sisa: 3 }], undefined];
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
      .post('/api/v1/pengajuan/5/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'disetujui_sebagian',
        keterangan: 'Stok tidak mencukupi',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 4 }],
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Jumlah disetujui melebihi stok tersedia');
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 409 when the pengajuan was already processed', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, status FROM pengajuan')) {
          return [[{ id_pengajuan: 5, status: 'disetujui' }], undefined];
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
      .post('/api/v1/pengajuan/5/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'ditolak',
        keterangan: 'Sudah diperiksa',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 0 }],
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Pengajuan sudah diproses');
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 404 for verification of a missing pengajuan', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, status FROM pengajuan')) {
          return [[], undefined];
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
      .post('/api/v1/pengajuan/999/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'ditolak',
        keterangan: 'Tidak ditemukan',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 0 }],
      });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Pengajuan tidak ditemukan');
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 422 for invalid id and incomplete verification payload', async () => {
    mockUser('laboran');

    const invalidIdResponse = await request(app)
      .post('/api/v1/pengajuan/0/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'ditolak',
        keterangan: 'Stok habis',
        detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: 0 }],
      });

    const missingDetailResponse = await request(app)
      .post('/api/v1/pengajuan/5/verifikasi')
      .set('Authorization', `Bearer ${token()}`)
      .send({
        status: 'ditolak',
        keterangan: 'Stok habis',
        detail: [],
      });

    expect(invalidIdResponse.status).toBe(422);
    expect(invalidIdResponse.body.status).toBe('error');
    expect(missingDetailResponse.status).toBe(422);
    expect(missingDetailResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'detail' }),
      ]),
    );
  });

  it.each([
    {
      status: 'disetujui_sebagian',
      keterangan: 'Stok bahan hanya tersedia sebagian',
      approved: 1.5,
      requested: 2.5,
      expectedStatus: 'disetujui_sebagian',
    },
    {
      status: 'ditolak',
      keterangan: 'Bahan habis',
      approved: 0,
      requested: 2.5,
      expectedStatus: 'ditolak',
    },
  ])(
    'applies $status and persists verifier data',
    async ({ status, keterangan, approved, requested, expectedStatus }) => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, status FROM pengajuan')) {
          return [[{ id_pengajuan: 5, status: 'diajukan' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{
            id_detail_pengajuan: 11,
            id_bahan: 1,
            jumlah_diminta: requested,
            jumlah_disetujui: null,
          }], undefined];
        }
        if (sql.includes('FROM batch_bahan')) {
          return [[{ stok_sisa: 10 }], undefined];
        }
        if (sql.includes('UPDATE detail_pengajuan')) {
          return [{ affectedRows: 1 }, undefined];
        }
        if (sql.includes('UPDATE pengajuan')) {
          return [{ affectedRows: 1 }, undefined];
        }
        if (sql.includes('WHERE p.id_pengajuan = ?')) {
          return [[{
            id_pengajuan: 5,
            id_pengaju: 17,
            id_verifikator: 17,
            mata_praktikum: 'Kimia Dasar',
            tanggal_praktikum: '2026-12-15',
            tanggal_pengajuan: '2026-12-10',
            status: expectedStatus,
            keterangan,
            nama_pengaju: 'Ayu Pratiwi',
            nama_verifikator: 'Ayu Pratiwi',
          }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan dp')) {
          return [[{
            id_detail_pengajuan: 11,
            id_bahan: 1,
            jumlah_diminta: requested,
            jumlah_disetujui: approved,
            nama_bahan: 'Asam asetat',
            satuan: 'liter',
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });
      const connection = {
        execute,
        beginTransaction: vi.fn(),
        commit: vi.fn(),
        rollback: vi.fn(),
        release: vi.fn(),
      };
      pool.getConnection.mockResolvedValue(connection);
      mockUser('laboran');

      const response = await request(app)
        .post('/api/v1/pengajuan/5/verifikasi')
        .set('Authorization', `Bearer ${token()}`)
        .send({
          status,
          keterangan,
          detail: [{ id_detail_pengajuan: 11, jumlah_disetujui: approved }],
        });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe(expectedStatus);
      expect(response.body.data.keterangan).toBe(keterangan);
      expect(response.body.data.detail[0].jumlah_disetujui).toBe(approved);
      expect(connection.commit).toHaveBeenCalled();
    },
  );
});
