import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { getSemesterReport } from '../src/services/laporanService.js';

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
  return jwt.sign({ jti: 'laporan-test-token' }, jwtSecret, {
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

describe('GET /mutasi', () => {
  it('lists paginated mutations with filters for kepala_lab', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 1 }], undefined];
      if (sql.includes('FROM mutasi_stok ms')) {
        return [[{
          id_mutasi: 9,
          id_batch: 3,
          kode_batch: 'BTH-20261211-001',
          nama_bahan: 'Masker',
          jenis_mutasi: 'keluar',
          sumber: 'penyerahan',
          jumlah: '5.00',
          waktu_mutasi: new Date('2026-12-11T10:00:00.000Z'),
          id_pengguna: 17,
          nama_pengguna: 'Ayu Pratiwi',
          username_pengguna: 'ayu.pratiwi',
        }], undefined];
      }

      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('kepala_lab', queryHandler);

    const response = await request(app)
      .get('/api/v1/mutasi?id_bahan=2&id_batch=3&jenis_mutasi=keluar&sumber=penyerahan&tanggal_dari=2026-12-01&tanggal_sampai=2026-12-11&page=2&limit=50')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [{
        id_mutasi: 9,
        id_batch: 3,
        kode_batch: 'BTH-20261211-001',
        nama_bahan: 'Masker',
        jenis_mutasi: 'keluar',
        sumber: 'penyerahan',
        jumlah: 5,
        waktu_mutasi: '2026-12-11T10:00:00.000Z',
        pengguna: {
          id_pengguna: 17,
          nama: 'Ayu Pratiwi',
          username: 'ayu.pratiwi',
        },
      }],
      meta: { page: 2, limit: 50, total: 1 },
    });

    expect(queryHandler).toHaveBeenCalledTimes(2);
    expect(queryHandler.mock.calls[0][0]).toContain('b.id_bahan = ?');
    expect(queryHandler.mock.calls[0][0]).toContain('ms.id_batch = ?');
    expect(queryHandler.mock.calls[0][0]).toContain('ms.jenis_mutasi = ?');
    expect(queryHandler.mock.calls[0][0]).toContain('ms.sumber = ?');
    expect(queryHandler.mock.calls[0][0]).toContain('DATE(ms.waktu_mutasi) >= ?');
    expect(queryHandler.mock.calls[0][0]).toContain('DATE(ms.waktu_mutasi) <= ?');
  });

  it('includes relational fields satuan, alasan, mata_praktikum, and pengaju when present', async () => {
    mockUser('kepala_lab', async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 1 }], undefined];
      if (sql.includes('FROM mutasi_stok ms')) {
        return [[{
          id_mutasi: 12,
          id_batch: 4,
          kode_batch: 'ETN-20260610-01',
          nama_bahan: 'Etanol 96%',
          satuan: 'liter',
          jenis_mutasi: 'keluar',
          sumber: 'penyerahan',
          jumlah: '2.00',
          waktu_mutasi: new Date('2026-10-14T07:30:00.000Z'),
          id_pengguna: 3,
          nama_pengguna: 'Hendra Wijaya, S.Si.',
          username_pengguna: 'hendra.wijaya',
          alasan: null,
          mata_praktikum: 'Kimia Dasar',
          id_pengaju: 1,
          nama_pengaju: 'Dr. Rina Kartika, M.Si.',
          username_pengaju: 'rina.kartika',
        }], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/mutasi?q=Kimia')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body.data[0]).toMatchObject({
      id_mutasi: 12,
      satuan: 'liter',
      alasan: null,
      mata_praktikum: 'Kimia Dasar',
      pengaju: {
        id_pengguna: 1,
        nama: 'Dr. Rina Kartika, M.Si.',
        username: 'rina.kartika',
      },
    });
  });

  it('allows laboran to list mutations', async () => {
    mockUser('laboran', async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }], undefined];
      if (sql.includes('FROM mutasi_stok ms')) return [[[]][0], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/mutasi')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: [],
      meta: { page: 1, limit: 20, total: 0 },
    });
  });

  it('rejects dosen_asisten', async () => {
    mockUser('dosen_asisten');

    const response = await request(app)
      .get('/api/v1/mutasi')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(403);
  });

  it('rejects invalid filter values', async () => {
    const queryHandler = mockUser('kepala_lab');

    const response = await request(app)
      .get('/api/v1/mutasi?jenis_mutasi=rusak')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'Validasi gagal',
      errors: [{ field: 'jenis_mutasi' }],
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });

  it('rejects reversed mutation date range', async () => {
    const queryHandler = mockUser('kepala_lab');

    const response = await request(app)
      .get('/api/v1/mutasi?tanggal_dari=2026-12-12&tanggal_sampai=2026-12-11')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'tanggal_dari tidak boleh lebih besar dari tanggal_sampai',
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });

  it('rejects requests without a token', async () => {
    const response = await request(app).get('/api/v1/mutasi');

    expect(response.status).toBe(401);
  });
});

describe('GET /laporan/mutasi', () => {
  it('returns a semester report for kepala_lab', async () => {
    const queryHandler = vi.fn(async (sql) => {
      if (sql.includes('SELECT id_bahan, nama_bahan, satuan')) {
        return [[{
          id_bahan: 1,
          nama_bahan: 'Masker',
          satuan: 'pcs',
        }], undefined];
      }
      if (sql.includes('AS stok_awal')) {
        return [[{ id_bahan: 1, stok_awal: '20.00' }], undefined];
      }
      if (sql.includes('AS total_masuk')) {
        return [[{
          id_bahan: 1,
          total_masuk: '15.00',
          total_keluar: '8.00',
          masuk_batch_baru: '10.00',
          masuk_pengembalian: '3.00',
          masuk_penyesuaian: '2.00',
          keluar_penyerahan: '7.00',
          keluar_penyesuaian: '1.00',
        }], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
    mockUser('kepala_lab', queryHandler);

    const response = await request(app)
      .get('/api/v1/laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      status: 'success',
      data: {
        periode: {
          tahun_ajaran: '2026/2027',
          semester: 'ganjil',
          tanggal_mulai: '2026-08-01',
          tanggal_selesai: '2027-01-31',
        },
        item: [{
          id_bahan: 1,
          nama_bahan: 'Masker',
          satuan: 'pcs',
          stok_awal: 20,
          total_masuk: 15,
          total_keluar: 8,
          stok_akhir: 27,
          rincian_masuk: {
            batch_baru: 10,
            pengembalian: 3,
            penyesuaian: 2,
          },
          rincian_keluar: {
            penyerahan: 7,
            penyesuaian: 1,
          },
        }],
      },
    });
    expect(queryHandler).toHaveBeenCalledTimes(3);
  });

  it('returns 400 for a non-sequential academic year', async () => {
    const queryHandler = mockUser('kepala_lab');

    const response = await request(app)
      .get('/api/v1/laporan/mutasi?tahun_ajaran=2026/2028&semester=genap')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'tahun_ajaran tidak berurutan',
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });

  it('returns 422 for an invalid semester or academic-year format', async () => {
    const queryHandler = mockUser('kepala_lab');

    const response = await request(app)
      .get('/api/v1/laporan/mutasi?tahun_ajaran=2026-2027&semester=genap')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({
      status: 'error',
      message: 'Validasi gagal',
      errors: [{ field: 'tahun_ajaran' }],
    });
    expect(queryHandler).not.toHaveBeenCalled();
  });

  it('rejects laboran and dosen_asisten', async () => {
    mockUser('laboran');

    const laboranResponse = await request(app)
      .get('/api/v1/laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil')
      .set('Authorization', `Bearer ${token()}`);

    expect(laboranResponse.status).toBe(403);

    mockUser('dosen_asisten');
    const dosenResponse = await request(app)
      .get('/api/v1/laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil')
      .set('Authorization', `Bearer ${token()}`);

    expect(dosenResponse.status).toBe(403);
  });

  it('rejects requests without a token', async () => {
    const response = await request(app).get(
      '/api/v1/laporan/mutasi?tahun_ajaran=2026/2027&semester=ganjil',
    );

    expect(response.status).toBe(401);
  });
});

describe('GET /laporan/mutasi/export', () => {
  function mockReportQueries() {
    return vi.fn(async (sql) => {
      if (sql.includes('SELECT id_bahan, nama_bahan, satuan')) {
        return [[{ id_bahan: 1, nama_bahan: 'Masker', satuan: 'pcs' }], undefined];
      }
      if (sql.includes('AS stok_awal')) {
        return [[{ id_bahan: 1, stok_awal: '20.00' }], undefined];
      }
      if (sql.includes('AS total_masuk')) {
        return [[{
          id_bahan: 1,
          total_masuk: '15.00',
          total_keluar: '8.00',
          masuk_batch_baru: '10.00',
          masuk_pengembalian: '3.00',
          masuk_penyesuaian: '2.00',
          keluar_penyerahan: '7.00',
          keluar_penyesuaian: '1.00',
        }], undefined];
      }
      if (sql.includes('FROM mutasi_stok ms')) {
        return [[], undefined];
      }
      if (sql.includes('HAVING stok_tersedia <= b.batas_minimum')) {
        return [[], undefined];
      }
      if (sql.includes('FROM batch_bahan bb')) {
        return [[], undefined];
      }
      throw new Error(`Unexpected query: ${sql}`);
    });
  }

  it('exports XLSX for kepala_lab', async () => {
    mockUser('kepala_lab', mockReportQueries());

    const response = await request(app)
      .get('/api/v1/laporan/mutasi/export?tahun_ajaran=2026/2027&semester=ganjil&format=xlsx')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toContain('laporan-mutasi-2026-2027-ganjil.xlsx');
    expect(
      Buffer.isBuffer(response.body) ||
      response.body instanceof Uint8Array ||
      typeof response.text === 'string',
    ).toBe(true);
  });

  it('exports PDF for kepala_lab', async () => {
    mockUser('kepala_lab', mockReportQueries());

    const response = await request(app)
      .get('/api/v1/laporan/mutasi/export?tahun_ajaran=2026/2027&semester=ganjil&format=pdf')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('laporan-mutasi-2026-2027-ganjil.pdf');
    expect(response.body.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('rejects invalid format and unauthorized roles', async () => {
    const queryHandler = mockUser('kepala_lab');

    const invalid = await request(app)
      .get('/api/v1/laporan/mutasi/export?tahun_ajaran=2026/2027&semester=ganjil&format=csv')
      .set('Authorization', `Bearer ${token()}`);

    expect(invalid.status).toBe(422);
    expect(queryHandler).not.toHaveBeenCalled();

    mockUser('laboran');
    const forbidden = await request(app)
      .get('/api/v1/laporan/mutasi/export?tahun_ajaran=2026/2027&semester=ganjil&format=xlsx')
      .set('Authorization', `Bearer ${token()}`);

    expect(forbidden.status).toBe(403);
  });

  it('rejects requests without a token', async () => {
    const response = await request(app).get(
      '/api/v1/laporan/mutasi/export?tahun_ajaran=2026/2027&semester=ganjil&format=xlsx',
    );

    expect(response.status).toBe(401);
  });
});

describe('GET /mutasi/export', () => {
  it('exports mutation history PDF for kepala_lab and rejects dosen_asisten', async () => {
    mockUser('kepala_lab', async (sql) => {
      if (sql.includes('COUNT(*)')) return [[{ total: 0 }], undefined];
      if (sql.includes('FROM mutasi_stok ms')) return [[], undefined];
      if (sql.includes('FROM kelola_stok ks')) return [[], undefined];
      throw new Error(`Unexpected query: ${sql}`);
    });

    const response = await request(app)
      .get('/api/v1/mutasi/export')
      .set('Authorization', `Bearer ${token()}`);

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.body.subarray(0, 4).toString()).toBe('%PDF');

    mockUser('dosen_asisten');
    const forbidden = await request(app)
      .get('/api/v1/mutasi/export')
      .set('Authorization', `Bearer ${token()}`);

    expect(forbidden.status).toBe(403);
  });
});

describe('Laporan read-only behavior', () => {
  it('uses only SELECT queries and does not change stock or mutations', async () => {
    pool.execute.mockImplementation(async (sql) => {
      expect(sql.trim().toUpperCase()).toMatch(/^SELECT/);
      expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|REPLACE)\b/i);

      if (sql.includes('SELECT id_bahan, nama_bahan, satuan')) {
        return [[{
          id_bahan: 1,
          nama_bahan: 'Masker',
          satuan: 'pcs',
        }], undefined];
      }
      if (sql.includes('AS stok_awal')) {
        return [[{ id_bahan: 1, stok_awal: '20.00' }], undefined];
      }
      if (sql.includes('AS total_masuk')) {
        return [[{
          id_bahan: 1,
          total_masuk: '15.00',
          total_keluar: '8.00',
          masuk_batch_baru: '10.00',
          masuk_pengembalian: '3.00',
          masuk_penyesuaian: '2.00',
          keluar_penyerahan: '7.00',
          keluar_penyesuaian: '1.00',
        }], undefined];
      }
      return [[], undefined];
    });

    const report = await getSemesterReport({
      tahun_ajaran: '2026/2027',
      semester: 'ganjil',
    });

    expect(report.item[0].stok_akhir).toBe(27);
    expect(pool.execute).toHaveBeenCalledTimes(3);
  });
});
