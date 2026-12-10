import { z } from 'zod';
import { createBatch, getBatch, listBatch } from '../services/batchService.js';

const listQuerySchema = z
  .object({
    id_bahan: z.coerce.number().int().positive().optional(),
    status_kedaluwarsa: z
      .enum(['sudah_kedaluwarsa', 'mendekati', 'aman', 'tanpa_kedaluwarsa'])
      .optional(),
    masih_ada_stok: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const batchInputSchema = z
  .object({
    id_bahan: z.number().int().positive(),
    jumlah_awal: z.number().positive(),
    tanggal_masuk: z.iso.date(),
    tanggal_kedaluwarsa: z.iso.date().nullable().optional(),
  })
  .strict();

const idSchema = z.coerce.number().int().positive();

export async function list(req, res) {
  const filters = listQuerySchema.parse(req.query);
  const result = await listBatch(filters);

  res.status(200).json({
    status: 'success',
    ...result,
  });
}

export async function detail(req, res) {
  const idBatch = idSchema.parse(req.params.id_batch);
  const data = await getBatch(idBatch);

  res.status(200).json({ status: 'success', data });
}

export async function create(req, res) {
  const input = batchInputSchema.parse(req.body);
  const data = await createBatch(input, req.user.id_pengguna);

  res.status(201).json({ status: 'success', data });
}
