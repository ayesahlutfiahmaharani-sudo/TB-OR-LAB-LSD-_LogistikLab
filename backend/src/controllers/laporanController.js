import { z } from 'zod';
import {
  getMutationListForExport,
  getMutationLog,
  getSemesterReport,
} from '../services/laporanService.js';
import {
  getExpiryWarnings,
  getLowStockWarnings,
} from '../services/peringatanService.js';
import { listPenyesuaian } from '../services/stokService.js';
import {
  exportLaporanPdf,
  exportLaporanXlsx,
  exportMutasiHistoryPdf,
} from '../utils/laporanExport.js';

export const mutationQuerySchema = z
  .object({
    id_bahan: z.coerce.number().int().positive().optional(),
    id_batch: z.coerce.number().int().positive().optional(),
    jenis_mutasi: z.enum(['masuk', 'keluar']).optional(),
    sumber: z
      .enum(['batch_baru', 'penyerahan', 'pengembalian', 'penyesuaian'])
      .optional(),
    tanggal_dari: z.iso.date().optional(),
    tanggal_sampai: z.iso.date().optional(),
    q: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const mutationExportQuerySchema = z
  .object({
    id_bahan: z.coerce.number().int().positive().optional(),
    id_batch: z.coerce.number().int().positive().optional(),
    jenis_mutasi: z.enum(['masuk', 'keluar']).optional(),
    sumber: z
      .enum(['batch_baru', 'penyerahan', 'pengembalian', 'penyesuaian'])
      .optional(),
    tanggal_dari: z.iso.date().optional(),
    tanggal_sampai: z.iso.date().optional(),
    q: z.string().trim().max(100).optional(),
  })
  .strict();

export const semesterReportQuerySchema = z
  .object({
    tahun_ajaran: z
      .string()
      .regex(/^\d{4}\/\d{4}$/, 'tahun_ajaran harus berbentuk YYYY/YYYY'),
    semester: z.enum(['ganjil', 'genap']),
  })
  .strict();

export const laporanExportQuerySchema = z
  .object({
    tahun_ajaran: z
      .string()
      .regex(/^\d{4}\/\d{4}$/, 'tahun_ajaran harus berbentuk YYYY/YYYY'),
    semester: z.enum(['ganjil', 'genap']),
    format: z.enum(['pdf', 'xlsx']),
  })
  .strict();

const SUMBER_LABELS = {
  batch_baru: 'Batch Baru',
  penyerahan: 'Penyerahan Praktikum',
  pengembalian: 'Pengembalian',
  penyesuaian: 'Penyesuaian Stok',
};

function formatIsoDateLabel(isoDate) {
  const parts = String(isoDate || '').slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export async function listMutations(req, res) {
  const filters = mutationQuerySchema.parse(req.query);
  const result = await getMutationLog(filters);

  res.status(200).json({
    status: 'success',
    ...result,
  });
}

export async function exportMutations(req, res) {
  const filters = mutationExportQuerySchema.parse(req.query);
  const [mutations, adjResult] = await Promise.all([
    getMutationListForExport(filters),
    listPenyesuaian({ page: 1, limit: 100 }),
  ]);

  const batchIdsInMutations = new Set(mutations.map((m) => Number(m.id_batch)));
  const qLower = filters.q ? filters.q.toLowerCase() : '';
  const adjustments = (adjResult.data || []).filter((a) => {
    if (filters.sumber && filters.sumber !== 'penyesuaian') return false;
    if (filters.id_batch && Number(a.id_batch) !== filters.id_batch) return false;
    if (filters.id_bahan && !batchIdsInMutations.has(Number(a.id_batch))) return false;
    if (filters.jenis_mutasi && a.jenis !== filters.jenis_mutasi) return false;
    const datePart = a.waktu_kelola ? String(a.waktu_kelola).slice(0, 10) : '';
    if (filters.tanggal_dari && datePart && datePart < filters.tanggal_dari) return false;
    if (filters.tanggal_sampai && datePart && datePart > filters.tanggal_sampai) return false;
    if (qLower) {
      const hay = `${a.kode_batch || ''} ${a.alasan || ''} ${a.pengguna?.nama || ''}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });

  const jenisText =
    filters.jenis_mutasi === 'masuk'
      ? 'Masuk'
      : filters.jenis_mutasi === 'keluar'
        ? 'Keluar'
        : 'Semua Jenis';
  const sumberText = filters.sumber
    ? SUMBER_LABELS[filters.sumber] || filters.sumber
    : 'Semua Sumber';
  const periodeText =
    filters.tanggal_dari || filters.tanggal_sampai
      ? `${filters.tanggal_dari ? formatIsoDateLabel(filters.tanggal_dari) : 'Awal'} s.d. ${
          filters.tanggal_sampai ? formatIsoDateLabel(filters.tanggal_sampai) : 'Sekarang'
        }`
      : 'Semua Tanggal';

  const matchedBahanName =
    filters.id_bahan && mutations[0] ? mutations[0].nama_bahan : null;

  const exported = await exportMutasiHistoryPdf({
    mutations,
    adjustments,
    filtersSummary: {
      bahan: matchedBahanName || (filters.id_bahan ? `ID Bahan #${filters.id_bahan}` : 'Semua Bahan'),
      jenisSumber: `${jenisText} • ${sumberText}`,
      periode: periodeText,
    },
    user: req.user,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${exported.filename}"`,
  );
  res.status(200).send(exported.buffer);
}

export async function semesterReport(req, res) {
  const filters = semesterReportQuerySchema.parse(req.query);
  const data = await getSemesterReport(filters);

  res.status(200).json({ status: 'success', data });
}

export async function semesterReportExport(req, res) {
  const filters = laporanExportQuerySchema.parse(req.query);
  const report = await getSemesterReport({
    tahun_ajaran: filters.tahun_ajaran,
    semester: filters.semester,
  });

  let exported;
  if (filters.format === 'pdf') {
    const [mutations, lowStockItems, expiryWarnings] = await Promise.all([
      getMutationListForExport({
        tanggal_dari: report.periode.tanggal_mulai,
        tanggal_sampai: report.periode.tanggal_selesai,
      }),
      getLowStockWarnings(),
      getExpiryWarnings(),
    ]);

    exported = await exportLaporanPdf(report, {
      mutations,
      lowStockItems,
      expiryWarnings,
      user: req.user,
    });
  } else {
    exported = await exportLaporanXlsx(report);
  }

  res.setHeader(
    'Content-Type',
    filters.format === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${exported.filename}"`,
  );
  res.status(200).send(exported.buffer);
}
