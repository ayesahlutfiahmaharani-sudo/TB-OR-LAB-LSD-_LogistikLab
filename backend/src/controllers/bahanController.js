import { z } from 'zod';
import {
  createBahan,
  getBahan,
  listBahan,
  updateBahan,
  updateBahanStatus,
} from '../services/bahanService.js';

const materialInputSchema = z
  .object({
    nama_bahan: z.string().max(100),
    kategori: z.enum(['bahan', 'alat']),
    satuan: z.string().max(20),
    batas_minimum: z.number().min(0),
    lokasi_simpan: z.string().max(100),
  })
  .strict();

const listQuerySchema = z
  .object({
    search: z.string().optional(),
    kategori: z.enum(['bahan', 'alat']).optional(),
    status_aktif: z
      .enum(['true', 'false'])
      .transform((value) => value === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const idSchema = z.coerce.number().int().positive();
const statusSchema = z
  .object({ status_aktif: z.boolean() })
  .strict();

export async function list(req, res) {
  const filters = listQuerySchema.parse(req.query);
  const result = await listBahan(filters);

  res.status(200).json({
    status: 'success',
    ...result,
  });
}

export async function detail(req, res) {
  const idBahan = idSchema.parse(req.params.id_bahan);
  const data = await getBahan(idBahan);

  res.status(200).json({ status: 'success', data });
}

export async function create(req, res) {
  const input = materialInputSchema.parse(req.body);
  const data = await createBahan(input);

  res.status(201).json({ status: 'success', data });
}

export async function update(req, res) {
  const idBahan = idSchema.parse(req.params.id_bahan);
  const input = materialInputSchema.parse(req.body);
  const data = await updateBahan(idBahan, input);

  res.status(200).json({ status: 'success', data });
}

export async function updateStatus(req, res) {
  const idBahan = idSchema.parse(req.params.id_bahan);
  const { status_aktif: statusAktif } = statusSchema.parse(req.body);
  const data = await updateBahanStatus(idBahan, statusAktif);

  res.status(200).json({ status: 'success', data });
}
