import { z } from 'zod';
import { getDetailPenyerahan } from '../services/penyerahanService.js';

const idSchema = z.coerce.number().int().positive();

export async function detail(req, res) {
  const idPenyerahan = idSchema.parse(req.params.id_penyerahan);
  const data = await getDetailPenyerahan(idPenyerahan, req.user);

  res.status(200).json({ status: 'success', data });
}
