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

export function toApiBatchKedaluwarsa(row) {
  const tanggalKedaluwarsa =
    row.tanggal_kedaluwarsa instanceof Date
      ? row.tanggal_kedaluwarsa.toISOString().slice(0, 10)
      : row.tanggal_kedaluwarsa ?? null;

  const result = {
    id_batch: Number(row.id_batch),
    kode_batch: row.kode_batch,
    id_bahan: Number(row.id_bahan),
    nama_bahan: row.nama_bahan,
    stok_sisa: Number(row.stok_sisa),
    tanggal_kedaluwarsa: tanggalKedaluwarsa,
    hari_tersisa:
      row.hari_tersisa === null || row.hari_tersisa === undefined
        ? null
        : Number(row.hari_tersisa),
  };

  if (row.satuan !== undefined) {
    result.satuan = row.satuan;
  }
  if (row.tanggal_masuk !== undefined) {
    result.tanggal_masuk =
      row.tanggal_masuk instanceof Date
        ? row.tanggal_masuk.toISOString().slice(0, 10)
        : row.tanggal_masuk;
  }

  return result;
}

export async function getExpiryWarnings() {
  const [rows] = await pool.execute(
    `SELECT bb.id_batch, bb.kode_batch, bb.id_bahan, b.nama_bahan, b.satuan,
            bb.stok_sisa,
            DATE_FORMAT(bb.tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk,
            DATE_FORMAT(bb.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
            DATEDIFF(bb.tanggal_kedaluwarsa, CURDATE()) AS hari_tersisa,
            CASE
              WHEN bb.tanggal_kedaluwarsa IS NULL THEN 'aman'
              WHEN bb.tanggal_kedaluwarsa < CURDATE() THEN 'sudah_kedaluwarsa'
              WHEN bb.tanggal_kedaluwarsa <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 'mendekati'
              ELSE 'aman'
            END AS status_kedaluwarsa
       FROM batch_bahan bb
       JOIN bahan b ON b.id_bahan = bb.id_bahan
      WHERE bb.stok_sisa > 0
      ORDER BY
        CASE WHEN bb.tanggal_kedaluwarsa IS NULL THEN 1 ELSE 0 END,
        bb.tanggal_kedaluwarsa ASC,
        bb.id_batch ASC`,
  );

  const data = {
    sudah_kedaluwarsa: [],
    mendekati: [],
    aman: [],
  };

  const today = new Date().toISOString().slice(0, 10);

  for (const row of rows) {
    let status = row.status_kedaluwarsa;
    if (!status) {
      if (!row.tanggal_kedaluwarsa) {
        status = 'aman';
      } else if (row.tanggal_kedaluwarsa < today) {
        status = 'sudah_kedaluwarsa';
      } else {
        const expiry = new Date(`${row.tanggal_kedaluwarsa}T00:00:00Z`);
        const current = new Date(`${today}T00:00:00Z`);
        const remainingDays = Math.ceil(
          (expiry.getTime() - current.getTime()) / (24 * 60 * 60 * 1000),
        );
        status = remainingDays <= 30 ? 'mendekati' : 'aman';
      }
    }

    data[status].push(toApiBatchKedaluwarsa(row));
  }

  return data;
}
