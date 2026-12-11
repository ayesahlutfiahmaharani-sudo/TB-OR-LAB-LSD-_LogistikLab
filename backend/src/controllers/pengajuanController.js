import { z } from 'zod';
import {
  cancelPengajuan,
  createPengajuan,
  getPengajuan,
  listPengajuan,
  verifyPengajuan,
} from '../services/pengajuanService.js';
import {
  confirmPenyerahan,
  getRencanaPenyerahan,
} from '../services/penyerahanService.js';
import { pool } from '../config/database.js';

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus berformat YYYY-MM-DD')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));

    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Tanggal tidak valid');

export const pengajuanInputSchema = z
  .object({
    mata_praktikum: z
      .string()
      .trim()
      .min(1, 'Mata praktikum wajib diisi')
      .max(100),
    tanggal_praktikum: dateSchema,
    detail: z
      .array(
        z
          .object({
            id_bahan: z.number().int().positive(),
            jumlah_diminta: z.number().finite().positive(),
          })
          .strict(),
      )
      .min(1, 'Detail pengajuan minimal satu item'),
  })
  .strict()
  .refine(
    ({ detail }) =>
      new Set(detail.map((item) => item.id_bahan)).size === detail.length,
    {
      message: 'id_bahan tidak boleh ganda',
      path: ['detail'],
    },
  );

export const pengajuanListQuerySchema = z
  .object({
    status: z
      .enum([
        'diajukan',
        'disetujui',
        'disetujui_sebagian',
        'ditolak',
        'diserahkan',
        'dibatalkan',
      ])
      .optional(),
    tanggal_praktikum_dari: dateSchema.optional(),
    tanggal_praktikum_sampai: dateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine(
    ({ tanggal_praktikum_dari: from, tanggal_praktikum_sampai: to }) =>
      !from || !to || from <= to,
    {
      message: 'Rentang tanggal tidak valid',
      path: ['tanggal_praktikum_sampai'],
    },
  );

export const verifikasiInputSchema = z
  .object({
    status: z.enum(['disetujui', 'disetujui_sebagian', 'ditolak']),
    keterangan: z.string().trim().min(1).max(1000).nullable().optional(),
    detail: z
      .array(
        z
          .object({
            id_detail_pengajuan: z.number().int().positive(),
            jumlah_disetujui: z.number().finite().min(0),
          })
          .strict(),
      )
      .min(1, 'Detail verifikasi minimal satu item'),
  })
  .strict()
  .refine(
    ({ detail }) =>
      new Set(detail.map((item) => item.id_detail_pengajuan)).size ===
      detail.length,
    {
      message: 'id_detail_pengajuan tidak boleh ganda',
      path: ['detail'],
    },
  )
  .superRefine((input, ctx) => {
    if (
      input.status === 'disetujui_sebagian' ||
      input.status === 'ditolak'
    ) {
      if (!input.keterangan) {
        ctx.addIssue({
          code: 'custom',
          message: 'Keterangan wajib untuk status tersebut',
          path: ['keterangan'],
        });
      }
    }
  });

const idSchema = z.coerce.number().int().positive();

export async function list(req, res) {
  const filters = pengajuanListQuerySchema.parse(req.query);
  const result = await listPengajuan(filters, req.user);

  res.status(200).json({
    status: 'success',
    ...result,
  });
}

export async function detail(req, res) {
  const idPengajuan = idSchema.parse(req.params.id_pengajuan);
  const data = await getPengajuan(idPengajuan, req.user);

  res.status(200).json({ status: 'success', data });
}

export async function create(req, res) {
  const input = pengajuanInputSchema.parse(req.body);
  const data = await createPengajuan(input, req.user.id_pengguna);

  res.status(201).json({ status: 'success', data });
}

export async function cancel(req, res) {
  const idPengajuan = idSchema.parse(req.params.id_pengajuan);
  const data = await cancelPengajuan(idPengajuan, req.user);

  res.status(200).json({ status: 'success', data });
}

export async function verify(req, res) {
  const idPengajuan = idSchema.parse(req.params.id_pengajuan);
  const input = verifikasiInputSchema.parse(req.body);
  const data = await verifyPengajuan(idPengajuan, input, req.user);

  res.status(200).json({ status: 'success', data });
}

export async function rencanaPenyerahan(req, res) {
  const idPengajuan = idSchema.parse(req.params.id_pengajuan);
  const data = await getRencanaPenyerahan(idPengajuan, pool);

  res.status(200).json({ status: 'success', data });
}

export async function konfirmasiPenyerahan(req, res) {
  const idPengajuan = idSchema.parse(req.params.id_pengajuan);
  const data = await confirmPenyerahan(idPengajuan, req.user.id_pengguna);

  res.status(201).json({ status: 'success', data });
}

