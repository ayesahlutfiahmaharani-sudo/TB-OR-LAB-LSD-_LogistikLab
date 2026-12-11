import { describe, expect, it } from 'vitest';
import {
  laporanExportQuerySchema,
} from '../src/controllers/laporanController.js';
import {
  pengembalianInputSchema,
  pengembalianListQuerySchema,
  penyesuaianInputSchema,
  penyesuaianListQuerySchema,
} from '../src/controllers/stokController.js';

describe('Should/Could contract schemas', () => {
  it('validates penyesuaian payload', () => {
    expect(
      penyesuaianInputSchema.parse({
        id_batch: 3,
        jenis: 'kurang',
        jumlah: 2,
        alasan: 'Bahan pecah',
      }),
    ).toEqual({
      id_batch: 3,
      jenis: 'kurang',
      jumlah: 2,
      alasan: 'Bahan pecah',
    });

    expect(() =>
      penyesuaianInputSchema.parse({
        id_batch: 3,
        jenis: 'kurang',
        jumlah: 0,
        alasan: 'x',
      }),
    ).toThrow();
  });

  it('validates penyesuaian filters and pagination limits', () => {
    expect(
      penyesuaianListQuerySchema.parse({
        id_batch: '3',
        jenis: 'tambah',
        page: '2',
        limit: '50',
      }),
    ).toEqual({
      id_batch: 3,
      jenis: 'tambah',
      page: 2,
      limit: 50,
    });
  });

  it('validates pengembalian payload and pagination', () => {
    expect(
      pengembalianInputSchema.parse({
        items: [{ id_detail_penyerahan: 7, jumlah_sisa: 2.5 }],
      }),
    ).toEqual({
      items: [{ id_detail_penyerahan: 7, jumlah_sisa: 2.5 }],
    });
    expect(
      pengembalianListQuerySchema.parse({ page: '1', limit: '100' }),
    ).toEqual({ page: 1, limit: 100 });
  });

  it('validates laporan export parameters', () => {
    expect(
      laporanExportQuerySchema.parse({
        tahun_ajaran: '2026/2027',
        semester: 'ganjil',
        format: 'xlsx',
      }),
    ).toEqual({
      tahun_ajaran: '2026/2027',
      semester: 'ganjil',
      format: 'xlsx',
    });

    expect(() =>
      laporanExportQuerySchema.parse({
        tahun_ajaran: '2026/2027',
        semester: 'ganjil',
        format: 'csv',
      }),
    ).toThrow();
  });
});
