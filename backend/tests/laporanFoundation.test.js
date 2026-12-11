import { describe, expect, it } from 'vitest';
import {
  buildSemesterPeriod,
  toApiLaporanMutasi,
  toApiMutasi,
} from '../src/services/laporanService.js';
import {
  mutationQuerySchema,
  semesterReportQuerySchema,
} from '../src/controllers/laporanController.js';
import { toApiStokMenipis } from '../src/services/peringatanService.js';

describe('laporan and peringatan foundation', () => {
  it('builds ganjil and genap semester periods', () => {
    expect(buildSemesterPeriod('2026/2027', 'ganjil')).toEqual({
      tahun_ajaran: '2026/2027',
      semester: 'ganjil',
      tanggal_mulai: '2026-08-01',
      tanggal_selesai: '2027-01-31',
    });
    expect(buildSemesterPeriod('2026/2027', 'genap')).toEqual({
      tahun_ajaran: '2026/2027',
      semester: 'genap',
      tanggal_mulai: '2027-02-01',
      tanggal_selesai: '2027-07-31',
    });
  });

  it('rejects a non-sequential academic year', () => {
    expect(() =>
      buildSemesterPeriod('2026/2028', 'ganjil'),
    ).toThrowError('tahun_ajaran tidak berurutan');
  });

  it('parses mutation and semester report query contracts', () => {
    expect(
      mutationQuerySchema.parse({
        id_bahan: '12',
        jenis_mutasi: 'keluar',
        sumber: 'penyerahan',
        page: '2',
        limit: '50',
      }),
    ).toEqual({
      id_bahan: 12,
      jenis_mutasi: 'keluar',
      sumber: 'penyerahan',
      page: 2,
      limit: 50,
    });

    expect(
      semesterReportQuerySchema.parse({
        tahun_ajaran: '2026/2027',
        semester: 'ganjil',
      }),
    ).toEqual({
      tahun_ajaran: '2026/2027',
      semester: 'ganjil',
    });
  });

  it('maps mutation, report, and low-stock values to numeric API shapes', () => {
    expect(
      toApiMutasi({
        id_mutasi: '1',
        id_batch: '2',
        kode_batch: 'BTH-001',
        nama_bahan: 'Masker',
        jenis_mutasi: 'keluar',
        sumber: 'penyerahan',
        jumlah: '3.50',
        waktu_mutasi: '2026-12-11T10:00:00.000Z',
        pengguna: {
          id_pengguna: '4',
          nama: 'Laboran',
          username: 'laboran',
        },
      }),
    ).toMatchObject({
      id_mutasi: 1,
      id_batch: 2,
      jumlah: 3.5,
      pengguna: {
        id_pengguna: 4,
        nama: 'Laboran',
        username: 'laboran',
      },
    });

    expect(
      toApiStokMenipis({
        id_bahan: '5',
        nama_bahan: 'Kapas',
        satuan: 'pcs',
        stok_tersedia: '4.00',
        batas_minimum: '10.00',
      }),
    ).toEqual({
      id_bahan: 5,
      nama_bahan: 'Kapas',
      satuan: 'pcs',
      stok_tersedia: 4,
      batas_minimum: 10,
    });

    expect(
      toApiLaporanMutasi(
        {
          tahun_ajaran: '2026/2027',
          semester: 'ganjil',
          tanggal_mulai: '2026-08-01',
          tanggal_selesai: '2027-01-31',
        },
        [],
      ),
    ).toEqual({
      periode: {
        tahun_ajaran: '2026/2027',
        semester: 'ganjil',
        tanggal_mulai: '2026-08-01',
        tanggal_selesai: '2027-01-31',
      },
      item: [],
    });
  });
});
