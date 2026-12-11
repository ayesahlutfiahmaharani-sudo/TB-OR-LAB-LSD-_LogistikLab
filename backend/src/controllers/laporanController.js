import { z } from 'zod';
import {
  getMutationLog,
  getSemesterReport,
} from '../services/laporanService.js';
import {
  exportLaporanPdf,
  exportLaporanXlsx,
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
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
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

export async function listMutations(req, res) {
  const filters = mutationQuerySchema.parse(req.query);
  const result = await getMutationLog(filters);

  res.status(200).json({
    status: 'success',
    ...result,
  });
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

  const exported =
    filters.format === 'pdf'
      ? await exportLaporanPdf(report)
      : await exportLaporanXlsx(report);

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
