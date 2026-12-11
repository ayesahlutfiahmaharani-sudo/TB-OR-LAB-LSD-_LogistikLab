import { pool } from '../config/database.js';

export function toApiStokMenipis(row) {
  return {
    id_bahan: Number(row.id_bahan),
    nama_bahan: row.nama_bahan,
    satuan: row.satuan,
    stok_tersedia: Number(row.stok_tersedia),
    batas_minimum: Number(row.batas_minimum),
  };
}

export async function getLowStockWarnings() {
  const [rows] = await pool.execute(
    `SELECT b.id_bahan, b.nama_bahan, b.satuan,
            b.batas_minimum,
            COALESCE(SUM(bb.stok_sisa), 0) AS stok_tersedia
       FROM bahan b
       LEFT JOIN batch_bahan bb
         ON bb.id_bahan = b.id_bahan
        AND (bb.tanggal_kedaluwarsa IS NULL
          OR bb.tanggal_kedaluwarsa >= CURDATE())
      WHERE b.status_aktif = TRUE
      GROUP BY b.id_bahan, b.nama_bahan, b.satuan, b.batas_minimum
     HAVING stok_tersedia <= b.batas_minimum
      ORDER BY b.nama_bahan ASC, b.id_bahan ASC`,
  );

  return rows.map(toApiStokMenipis);
}
