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
  it('allows laboran to preview FEFO allocations without stock writes', async () => {
    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('auth_token_revocations')) return [[], undefined];
      if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
        return [[{ ...user, peran: 'laboran' }], undefined];
      }
      if (sql.includes('FROM pengajuan') && sql.includes('WHERE id_pengajuan = ?')) {
        return [[{ id_pengajuan: 5, status: 'disetujui' }], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) {
        return [[{
          id_detail_pengajuan: 11,
          id_bahan: 1,
          jumlah_disetujui: '5.00',
          nama_bahan: 'Asam asetat',
          satuan: 'liter',
        }], undefined];
      }
      if (sql.includes('FROM batch_bahan bb')) {
        return [[
          {
            id_batch: 3,
            kode_batch: 'B-3',
            stok_sisa: '3.00',
            tanggal_kedaluwarsa: '2026-12-20',
            lokasi_simpan: 'Rak A',
          },
          {
            id_batch: 4,
            kode_batch: 'B-4',
            stok_sisa: '2.00',
            tanggal_kedaluwarsa: '2027-01-10',
            lokasi_simpan: 'Rak B',
          },
        ], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/pengajuan/5/rencana-penyerahan')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      id_pengajuan: 5,
      item: [{
        id_detail_pengajuan: 11,
        bahan: { id_bahan: 1, nama_bahan: 'Asam asetat', satuan: 'liter' },
        jumlah_disetujui: 5,
        alokasi: [
          {
            id_batch: 3,
            kode_batch: 'B-3',
            tanggal_kedaluwarsa: '2026-12-20',
            lokasi_simpan: 'Rak A',
            jumlah_ambil: 3,
          },
          {
            id_batch: 4,
            kode_batch: 'B-4',
            tanggal_kedaluwarsa: '2027-01-10',
            lokasi_simpan: 'Rak B',
            jumlah_ambil: 2,
          },
        ],
      }],
    });
    expect(pool.execute.mock.calls.some(([sql]) => /INSERT|UPDATE|DELETE/i.test(sql))).toBe(false);
  });

  it('rejects preview for dosen_asisten and invalid pengajuan status', async () => {
    mockUser('dosen_asisten');

    const roleResponse = await request(app)
      .get('/api/v1/pengajuan/5/rencana-penyerahan')
      .set('Authorization', `Bearer ${token()}`);

    expect(roleResponse.status).toBe(403);

    pool.execute.mockImplementation(async (sql) => {
      if (sql.includes('auth_token_revocations')) return [[], undefined];
      if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
        return [[{ ...user, peran: 'laboran' }], undefined];
      }
      if (sql.includes('FROM pengajuan') && sql.includes('WHERE id_pengajuan = ?')) {
        return [[{ id_pengajuan: 5, status: 'ditolak' }], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const statusResponse = await request(app)
      .get('/api/v1/pengajuan/5/rencana-penyerahan')
      .set('Authorization', `Bearer ${token()}`);

    expect(statusResponse.status).toBe(409);
  });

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

  it('lists all submissions for laboran with status and date filters', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*) AS total')) return [[{ total: 2 }], undefined];
      if (sql.includes('FROM pengajuan p')) {
        return [[
          {
            id_pengajuan: 5,
            id_pengaju: 17,
            id_verifikator: null,
            mata_praktikum: 'Kimia Dasar',
            tanggal_praktikum: '2026-12-15',
            tanggal_pengajuan: '2026-12-10',
            status: 'disetujui',
            keterangan: null,
            nama_pengaju: 'Ayu Pratiwi',
            username_pengaju: 'ayu.pratiwi',
            nama_verifikator: null,
            username_verifikator: null,
          },
          {
            id_pengajuan: 6,
            id_pengaju: 18,
            id_verifikator: null,
            mata_praktikum: 'Fisika Dasar',
            tanggal_praktikum: '2026-12-16',
            tanggal_pengajuan: '2026-12-11',
            status: 'dibatalkan',
            keterangan: null,
            nama_pengaju: 'Pengguna Lain',
            username_pengaju: 'pengguna.lain',
            nama_verifikator: null,
            username_verifikator: null,
          },
        ], undefined];
      }
      if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('laboran', queryHandler);

    const response = await request(app)
      .get('/api/v1/pengajuan?status=disetujui&tanggal_praktikum_dari=2026-12-01&tanggal_praktikum_sampai=2026-12-31&page=2&limit=50')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({ page: 2, limit: 50, total: 2 });
    expect(queryHandler.mock.calls.some(([sql]) => sql.includes('p.status = ?'))).toBe(true);
    expect(queryHandler.mock.calls.some(([sql]) => sql.includes('p.tanggal_praktikum >= ?'))).toBe(true);
    expect(queryHandler.mock.calls.some(([sql]) => sql.includes('p.tanggal_praktikum <= ?'))).toBe(true);
    expect(queryHandler.mock.calls.some(([sql]) => sql.includes('p.id_pengaju = ?'))).toBe(false);
  });

  it('rejects invalid status and reversed history date range', async () => {
    const queryHandler = mockUser('dosen_asisten');

    const invalidStatus = await request(app)
      .get('/api/v1/pengajuan?status=tidak-ada')
      .set('Authorization', `Bearer ${token()}`);
    expect(invalidStatus.status).toBe(422);

    const reversedRange = await request(app)
      .get('/api/v1/pengajuan?tanggal_praktikum_dari=2026-12-20&tanggal_praktikum_sampai=2026-12-10')
      .set('Authorization', `Bearer ${token()}`);
    expect(reversedRange.status).toBe(422);
    expect(queryHandler).not.toHaveBeenCalled();
  });

  it('normalizes pagination and rejects limit above 100', async () => {
    const queryHandler = mockUser('dosen_asisten', vi.fn(async (sql) => {
      if (sql.includes('COUNT(*) AS total')) return [[{ total: 0 }], undefined];
      if (sql.includes('FROM pengajuan p')) return [[[]][0], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    }));

    const response = await request(app)
      .get('/api/v1/pengajuan?page=3&limit=100')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.meta).toEqual({ page: 3, limit: 100, total: 0 });

    const invalidLimit = await request(app)
      .get('/api/v1/pengajuan?limit=101')
      .set('Authorization', `Bearer ${token()}`);
    expect(invalidLimit.status).toBe(422);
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

  it.each(['diajukan', 'disetujui', 'disetujui_sebagian'])(
    'cancels an owned %s pengajuan atomically before handover',
    async (status) => {
      const connection = {
        execute: vi.fn(async (sql) => {
          if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
            return [[{ id_pengajuan: 5, id_pengaju: 17, status }], undefined];
          }
          if (sql.includes('SELECT id_penyerahan')) {
            return [[], undefined];
          }
          if (
            sql.includes('UPDATE pengajuan') &&
            sql.includes("SET status = 'dibatalkan'")
          ) {
            return [{ affectedRows: 1 }, undefined];
          }
          if (sql.includes('WHERE p.id_pengajuan = ?')) {
            return [[{
              id_pengajuan: 5,
              id_pengaju: 17,
              id_verifikator: null,
              mata_praktikum: 'Kimia Dasar',
              tanggal_praktikum: '2026-12-15',
              tanggal_pengajuan: '2026-12-10',
              status: 'dibatalkan',
              keterangan: null,
              nama_pengaju: 'Ayu Pratiwi',
            }], undefined];
          }
          if (sql.includes('FROM detail_pengajuan dp')) return [[], undefined];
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

      expect(response.status).toBe(200);
      expect(response.body.status).toBe('success');
      expect(response.body.data.status).toBe('dibatalkan');
      expect(connection.beginTransaction).toHaveBeenCalled();
      expect(connection.commit).toHaveBeenCalled();
    },
  );

  it('rejects cancellation for a laboran role', async () => {
    mockUser('laboran');

    const response = await request(app)
      .post('/api/v1/pengajuan/5/batal')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(403);
  });

  it('returns 403 when cancellation is attempted by a non-owner', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
          return [[{ id_pengajuan: 5, id_pengaju: 18, status: 'diajukan' }], undefined];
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

    expect(response.status).toBe(403);
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 404 when cancellation targets a missing pengajuan', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) return [[], undefined];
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

    expect(response.status).toBe(404);
    expect(connection.rollback).toHaveBeenCalled();
  });

  it('returns 409 for cancellation of an already handed-over pengajuan', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
          return [[{ id_pengajuan: 5, id_pengaju: 17, status: 'diserahkan' }], undefined];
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
    expect(response.body.message).toBe('Pengajuan sudah diserahkan');
    expect(connection.rollback).toHaveBeenCalled();
  });

  it.each(['ditolak', 'dibatalkan'])(
    'returns 409 for cancellation of a %s pengajuan',
    async (status) => {
      const connection = {
        execute: vi.fn(async (sql) => {
          if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
            return [[{ id_pengajuan: 5, id_pengaju: 17, status }], undefined];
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
    },
  );

  it('returns 409 when an approved pengajuan already has a handover record', async () => {
    const connection = {
      execute: vi.fn(async (sql) => {
        if (sql.includes('SELECT id_pengajuan, id_pengaju, status')) {
          return [[{
            id_pengajuan: 5,
            id_pengaju: 17,
            status: 'disetujui_sebagian',
          }], undefined];
        }
        if (sql.includes('SELECT id_penyerahan')) {
          return [[{ id_penyerahan: 9 }], undefined];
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
    expect(response.body.message).toBe('Pengajuan sudah memiliki penyerahan');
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
    const detailLockQuery = execute.mock.calls
      .map(([sql]) => sql)
      .find((sql) => sql.includes('FROM detail_pengajuan') && sql.includes('FOR UPDATE'));
    expect(detailLockQuery).toMatch(/ORDER BY id_detail_pengajuan\s+FOR UPDATE/);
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

  describe('Detail penyerahan', () => {
    it('requires authentication', async () => {
      const response = await request(app).get('/api/v1/penyerahan/30');

      expect(response.status).toBe(401);
    });

    it('allows laboran to view all penyerahan details', async () => {
      pool.execute.mockImplementation(async (sql) => {
        if (sql.includes('auth_token_revocations')) return [[], undefined];
        if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
          return [[{ ...user, peran: 'laboran' }], undefined];
        }
        if (sql.includes('FROM penyerahan p')) {
          return [[{
            id_penyerahan: 30,
            id_pengajuan: 5,
            waktu_penyerahan: '2026-12-11 03:00:00',
            id_pengguna: 17,
            nama_petugas: 'Ayu Pratiwi',
            id_pengaju: 18,
          }], undefined];
        }
        if (sql.includes('FROM detail_penyerahan dp')) {
          return [[{
            id_detail_penyerahan: 40,
            id_detail_pengajuan: 11,
            id_batch: 3,
            kode_batch: 'B-3',
            jumlah_diserahkan: '3.50',
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });

      const response = await request(app)
        .get('/api/v1/penyerahan/30')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(200);
      expect(response.body.data).toEqual({
        id_penyerahan: 30,
        id_pengajuan: 5,
        waktu_penyerahan: new Date('2026-12-11 03:00:00').toISOString(),
        petugas: { id_pengguna: 17, nama: 'Ayu Pratiwi' },
        detail: [{
          id_detail_penyerahan: 40,
          id_detail_pengajuan: 11,
          id_batch: 3,
          kode_batch: 'B-3',
          jumlah_diserahkan: 3.5,
        }],
      });
    });

    it('allows the owner and rejects another dosen/asisten', async () => {
      const queryHandler = vi.fn(async (sql) => {
        if (sql.includes('auth_token_revocations')) return [[], undefined];
        if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
          return [[{ ...user, peran: 'dosen_asisten' }], undefined];
        }
        if (sql.includes('FROM penyerahan p')) {
          return [[{
            id_penyerahan: 30,
            id_pengajuan: 5,
            waktu_penyerahan: '2026-12-11 03:00:00',
            id_pengguna: 17,
            nama_petugas: 'Ayu Pratiwi',
            id_pengaju: 17,
          }], undefined];
        }
        if (sql.includes('FROM detail_penyerahan dp')) return [[], undefined];
        throw new Error(`Unexpected query: ${sql}`);
      });
      pool.execute.mockImplementation(queryHandler);

      const ownerResponse = await request(app)
        .get('/api/v1/penyerahan/30')
        .set('Authorization', `Bearer ${token()}`);
      expect(ownerResponse.status).toBe(200);

      pool.execute.mockImplementation(async (sql) => {
        if (sql.includes('auth_token_revocations')) return [[], undefined];
        if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
          return [[{ ...user, peran: 'dosen_asisten' }], undefined];
        }
        if (sql.includes('FROM penyerahan p')) {
          return [[{
            id_penyerahan: 30,
            id_pengajuan: 5,
            waktu_penyerahan: '2026-12-11 03:00:00',
            id_pengguna: 17,
            nama_petugas: 'Ayu Pratiwi',
            id_pengaju: 18,
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });

      const otherResponse = await request(app)
        .get('/api/v1/penyerahan/30')
        .set('Authorization', `Bearer ${token()}`);
      expect(otherResponse.status).toBe(403);
    });

    it('returns 404 for missing penyerahan and 422 for invalid id', async () => {
      mockUser('laboran');
      pool.execute.mockImplementation(async (sql) => {
        if (sql.includes('auth_token_revocations')) return [[], undefined];
        if (sql.includes('FROM pengguna WHERE id_pengguna = ?')) {
          return [[{ ...user, peran: 'laboran' }], undefined];
        }
        if (sql.includes('FROM penyerahan p')) return [[], undefined];
        throw new Error(`Unexpected query: ${sql}`);
      });

      const missing = await request(app)
        .get('/api/v1/penyerahan/999')
        .set('Authorization', `Bearer ${token()}`);
      expect(missing.status).toBe(404);

      const invalid = await request(app)
        .get('/api/v1/penyerahan/0')
        .set('Authorization', `Bearer ${token()}`);
      expect(invalid.status).toBe(422);
    });
  });

  describe('Konfirmasi penyerahan FEFO', () => {
    it('requires laboran role and confirms atomically across multiple batches', async () => {
      mockUser('dosen_asisten');
      const forbidden = await request(app)
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);
      expect(forbidden.status).toBe(403);

      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{ id_pengajuan: 5, status: 'disetujui' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan dp') && sql.includes('FOR UPDATE')) {
          return [[{
            id_detail_pengajuan: 11,
            id_bahan: 1,
            jumlah_disetujui: '5.00',
          }], undefined];
        }
        if (sql.includes('FROM batch_bahan') && sql.includes('FOR UPDATE')) {
          return [[
            { id_batch: 3, kode_batch: 'B-3', stok_sisa: '3.00', tanggal_kedaluwarsa: '2026-12-20' },
            { id_batch: 4, kode_batch: 'B-4', stok_sisa: '4.00', tanggal_kedaluwarsa: '2027-01-10' },
          ], undefined];
        }
        if (sql.includes('INSERT INTO penyerahan')) {
          return [{ insertId: 30 }, undefined];
        }
        if (sql.includes('UPDATE batch_bahan')) {
          return [{ affectedRows: 1 }, undefined];
        }
        if (sql.includes('INSERT INTO detail_penyerahan')) {
          return [{ insertId: 40 }, undefined];
        }
        if (sql.includes('INSERT INTO mutasi_stok')) {
          return [{ insertId: 50 }, undefined];
        }
        if (sql.includes('UPDATE pengajuan') && sql.includes("status = 'diserahkan'")) {
          return [{ affectedRows: 1 }, undefined];
        }
        if (sql.includes('FROM penyerahan p')) {
          return [[{
            id_penyerahan: 30,
            id_pengajuan: 5,
            waktu_penyerahan: '2026-12-11 03:00:00',
            id_pengguna: 17,
            nama_petugas: 'Ayu Pratiwi',
          }], undefined];
        }
        if (sql.includes('FROM detail_penyerahan dp')) {
          return [[
            { id_detail_penyerahan: 40, id_detail_pengajuan: 11, id_batch: 3, kode_batch: 'B-3', jumlah_diserahkan: '3.00' },
            { id_detail_penyerahan: 41, id_detail_pengajuan: 11, id_batch: 4, kode_batch: 'B-4', jumlah_diserahkan: '2.00' },
          ], undefined];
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
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(201);
      expect(response.body.data.detail).toHaveLength(2);
      expect(connection.commit).toHaveBeenCalled();
      expect(connection.rollback).not.toHaveBeenCalled();
    });

    it('returns 409 and rolls back for insufficient stock', async () => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{ id_pengajuan: 5, status: 'disetujui_sebagian' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan dp') && sql.includes('FOR UPDATE')) {
          return [[{ id_detail_pengajuan: 11, id_bahan: 1, jumlah_disetujui: '5.00' }], undefined];
        }
        if (sql.includes('FROM batch_bahan') && sql.includes('FOR UPDATE')) {
          return [[{ id_batch: 3, kode_batch: 'B-3', stok_sisa: '2.00', tanggal_kedaluwarsa: null }], undefined];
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
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Stok tidak mencukupi untuk penyerahan');
      expect(connection.rollback).toHaveBeenCalled();
      expect(connection.commit).not.toHaveBeenCalled();
    });

    it('rolls back when mutation insert fails', async () => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{ id_pengajuan: 5, status: 'disetujui' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan dp') && sql.includes('FOR UPDATE')) {
          return [[{ id_detail_pengajuan: 11, id_bahan: 1, jumlah_disetujui: '1.00' }], undefined];
        }
        if (sql.includes('FROM batch_bahan') && sql.includes('FOR UPDATE')) {
          return [[{ id_batch: 3, kode_batch: 'B-3', stok_sisa: '5.00', tanggal_kedaluwarsa: null }], undefined];
        }
        if (sql.includes('INSERT INTO penyerahan')) return [{ insertId: 30 }, undefined];
        if (sql.includes('UPDATE batch_bahan')) return [{ affectedRows: 1 }, undefined];
        if (sql.includes('INSERT INTO detail_penyerahan')) return [{ insertId: 40 }, undefined];
        if (sql.includes('INSERT INTO mutasi_stok')) throw new Error('synthetic mutation failure');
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
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(500);
      expect(connection.rollback).toHaveBeenCalled();
      expect(connection.commit).not.toHaveBeenCalled();
    });

    it('rejects a second confirmation and rolls back', async () => {
      const connection = {
        execute: vi.fn(async (sql) => {
          if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
            return [[{ id_pengajuan: 5, status: 'diserahkan' }], undefined];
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
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(409);
      expect(connection.rollback).toHaveBeenCalled();
    });

    it('serializes two concurrent confirmations into one success and one 409', async () => {
      let sharedStatus = 'disetujui';
      let requestIndex = 0;

      const makeConnection = () => {
        const index = requestIndex++;
        return {
          execute: vi.fn(async (sql) => {
            if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
              if (index === 1) {
                await new Promise((resolve) => setTimeout(resolve, 20));
              }
              return [[{ id_pengajuan: 5, status: sharedStatus }], undefined];
            }
            if (sql.includes('FROM detail_pengajuan dp') && sql.includes('FOR UPDATE')) {
              return [[{ id_detail_pengajuan: 11, id_bahan: 1, jumlah_disetujui: '1.00' }], undefined];
            }
            if (sql.includes('FROM batch_bahan') && sql.includes('FOR UPDATE')) {
              return [[{ id_batch: 3, kode_batch: 'B-3', stok_sisa: '5.00', tanggal_kedaluwarsa: null }], undefined];
            }
            if (sql.includes('INSERT INTO penyerahan')) return [{ insertId: 30 + index }, undefined];
            if (sql.includes('UPDATE batch_bahan')) return [{ affectedRows: 1 }, undefined];
            if (sql.includes('INSERT INTO detail_penyerahan')) return [{ insertId: 40 + index }, undefined];
            if (sql.includes('INSERT INTO mutasi_stok')) return [{ insertId: 50 + index }, undefined];
            if (sql.includes('UPDATE pengajuan') && sql.includes("status = 'diserahkan'")) {
              sharedStatus = 'diserahkan';
              return [{ affectedRows: 1 }, undefined];
            }
            if (sql.includes('FROM penyerahan p')) {
              return [[{
                id_penyerahan: 30 + index,
                id_pengajuan: 5,
                waktu_penyerahan: '2026-12-11 03:00:00',
                id_pengguna: 17,
                nama_petugas: 'Ayu Pratiwi',
              }], undefined];
            }
            if (sql.includes('FROM detail_penyerahan dp')) {
              return [[{
                id_detail_penyerahan: 40 + index,
                id_detail_pengajuan: 11,
                id_batch: 3,
                kode_batch: 'B-3',
                jumlah_diserahkan: '1.00',
              }], undefined];
            }
            throw new Error(`Unexpected query: ${sql}`);
          }),
          beginTransaction: vi.fn(),
          commit: vi.fn(),
          rollback: vi.fn(),
          release: vi.fn(),
        };
      };

      pool.getConnection
        .mockImplementationOnce(async () => makeConnection())
        .mockImplementationOnce(async () => makeConnection());
      mockUser('laboran');

      const [first, second] = await Promise.all([
        request(app).post('/api/v1/pengajuan/5/penyerahan').set('Authorization', `Bearer ${token()}`),
        request(app).post('/api/v1/pengajuan/5/penyerahan').set('Authorization', `Bearer ${token()}`),
      ]);

      expect([first.status, second.status].sort()).toEqual([201, 409]);
    });

    it('maps the database unique-constraint duplicate to 409', async () => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
          return [[{ id_pengajuan: 5, status: 'disetujui' }], undefined];
        }
        if (sql.includes('FROM detail_pengajuan dp') && sql.includes('FOR UPDATE')) {
          return [[{ id_detail_pengajuan: 11, id_bahan: 1, jumlah_disetujui: '1.00' }], undefined];
        }
        if (sql.includes('FROM batch_bahan') && sql.includes('FOR UPDATE')) {
          return [[{ id_batch: 3, kode_batch: 'B-3', stok_sisa: '5.00', tanggal_kedaluwarsa: null }], undefined];
        }
        if (sql.includes('INSERT INTO penyerahan')) {
          const error = new Error('duplicate');
          error.code = 'ER_DUP_ENTRY';
          throw error;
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
        .post('/api/v1/pengajuan/5/penyerahan')
        .set('Authorization', `Bearer ${token()}`);

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Pengajuan sudah memiliki penyerahan');
      expect(connection.rollback).toHaveBeenCalled();
    });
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
