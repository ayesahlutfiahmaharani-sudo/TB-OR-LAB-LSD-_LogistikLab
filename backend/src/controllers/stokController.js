import { z } from 'zod';
import {
  createPenyesuaian,
  listPenyesuaian,
  createPengembalian,
  listPengembalian,
} from '../services/stokService.js';

export const pengembalianListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const pengembalianInputSchema = z
  .object({
    items: z
      .array(
        z
          .object({
            id_detail_penyerahan: z.number().int().positive(),
            jumlah_sisa: z.number().finite().positive(),
          })
          .strict(),
      )
      .min(1, 'Detail pengembalian minimal satu item'),
  })
  .strict()
  .refine(
    ({ items }) =>
      new Set(items.map((item) => item.id_detail_penyerahan)).size ===
      items.length,
    {
      message: 'id_detail_penyerahan tidak boleh ganda',
      path: ['items'],
    },
  );

export const penyesuaianListQuerySchema = z
  .object({
    id_batch: z.coerce.number().int().positive().optional(),
    jenis: z.enum(['tambah', 'kurang']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const penyesuaianInputSchema = z
  .object({
    id_batch: z.number().int().positive(),
    jenis: z.enum(['tambah', 'kurang']),
    jumlah: z.number().finite().positive(),
    alasan: z.string().trim().min(3).max(100),
  })
  .strict();

export async function listPenyesuaianController(req, res) {
  const filters = penyesuaianListQuerySchema.parse(req.query);
  const result = await listPenyesuaian(filters);
  res.status(200).json({ status: 'success', ...result });
}

export async function createPenyesuaianController(req, res) {
  const input = penyesuaianInputSchema.parse(req.body);
  const data = await createPenyesuaian(input, req.user.id_pengguna);
  res.status(201).json({ status: 'success', data });
}

export async function listPengembalianController(req, res) {
  const filters = pengembalianListQuerySchema.parse(req.query);
  const result = await listPengembalian(filters);
  res.status(200).json({ status: 'success', ...result });
}

export async function createPengembalianController(req, res) {
  const input = pengembalianInputSchema.parse(req.body);
  const data = await createPengembalian(input, req.user.id_pengguna);
  res.status(201).json({ status: 'success', data });
}
