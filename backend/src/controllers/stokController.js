import { z } from 'zod';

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
  .strict();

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
