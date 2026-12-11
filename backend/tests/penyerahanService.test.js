import { describe, expect, it, vi } from 'vitest';
import {
  allocateFefo,
  getRencanaPenyerahan,
  mapPenyerahan,
} from '../src/services/penyerahanService.js';

describe('penyerahan response mapping', () => {
  it('maps database identifiers, decimals, timestamp, petugas, and details to OpenAPI shape', () => {
    const data = mapPenyerahan(
      {
        id_penyerahan: '4',
        id_pengajuan: '12',
        waktu_penyerahan: new Date('2026-12-11T03:00:00.000Z'),
        id_pengguna: '7',
        nama_petugas: 'Laboran',
      },
      [
        {
          id_detail_penyerahan: '9',
          id_detail_pengajuan: '16',
          id_batch: '3',
          kode_batch: 'BTH-20261211-ABCD1234',
          jumlah_diserahkan: '2.50',
        },
      ],
    );

    expect(data).toEqual({
      id_penyerahan: 4,
      id_pengajuan: 12,
      waktu_penyerahan: '2026-12-11T03:00:00.000Z',
      petugas: { id_pengguna: 7, nama: 'Laboran' },
      detail: [
        {
          id_detail_penyerahan: 9,
          id_detail_pengajuan: 16,
          id_batch: 3,
          kode_batch: 'BTH-20261211-ABCD1234',
          jumlah_diserahkan: 2.5,
        },
      ],
    });
  });

  describe('FEFO penyerahan preview', () => {
    it('allocates across dated and undated batches in deterministic FEFO order', () => {
      const result = allocateFefo(
        { jumlah_disetujui: 8 },
        [
          {
            id_batch: 9,
            kode_batch: 'B-9',
            tanggal_kedaluwarsa: '2026-12-15',
            lokasi_simpan: 'Rak B',
            stok_sisa: '4',
          },
          {
            id_batch: 7,
            kode_batch: 'B-7',
            tanggal_kedaluwarsa: '2026-12-20',
            lokasi_simpan: 'Rak A',
            stok_sisa: '3',
          },
          {
            id_batch: 11,
            kode_batch: 'B-11',
            tanggal_kedaluwarsa: null,
            lokasi_simpan: 'Rak C',
            stok_sisa: '5',
          },
        ],
      );

      expect(result.remaining).toBe(0);
      expect(result.allocations).toEqual([
        {
          id_batch: 9,
          kode_batch: 'B-9',
          tanggal_kedaluwarsa: '2026-12-15',
          lokasi_simpan: 'Rak B',
          jumlah_ambil: 4,
        },
        {
          id_batch: 7,
          kode_batch: 'B-7',
          tanggal_kedaluwarsa: '2026-12-20',
          lokasi_simpan: 'Rak A',
          jumlah_ambil: 3,
        },
        {
          id_batch: 11,
          kode_batch: 'B-11',
          tanggal_kedaluwarsa: null,
          lokasi_simpan: 'Rak C',
          jumlah_ambil: 1,
        },
      ]);
    });

    it('rejects insufficient stock and performs no write queries', async () => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan')) {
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
          return [[{
            id_batch: 3,
            kode_batch: 'B-3',
            stok_sisa: '2.00',
            tanggal_kedaluwarsa: '2026-12-20',
            lokasi_simpan: 'Rak A',
          }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });

      await expect(getRencanaPenyerahan(5, { execute })).rejects.toMatchObject({
        statusCode: 409,
        message: 'Stok tidak mencukupi untuk penyerahan',
      });
      expect(execute.mock.calls.some(([sql]) => /INSERT|UPDATE|DELETE/i.test(sql))).toBe(false);
    });

    it('rejects invalid pengajuan status', async () => {
      const execute = vi.fn(async (sql) => {
        if (sql.includes('FROM pengajuan')) {
          return [[{ id_pengajuan: 5, status: 'diserahkan' }], undefined];
        }
        throw new Error(`Unexpected query: ${sql}`);
      });

      await expect(getRencanaPenyerahan(5, { execute })).rejects.toMatchObject({
        statusCode: 409,
      });
    });
  });

  it('normalizes MySQL datetime strings to ISO 8601', () => {
    const data = mapPenyerahan({
      id_penyerahan: 4,
      id_pengajuan: 12,
      waktu_penyerahan: '2026-12-11 03:00:00',
      id_pengguna: 7,
      nama_petugas: 'Laboran',
    });

    expect(data.waktu_penyerahan).toBe(
      new Date('2026-12-11T03:00:00').toISOString(),
    );
  });
});
