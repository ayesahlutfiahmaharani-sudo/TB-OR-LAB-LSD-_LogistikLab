import { pool } from '../config/database.js';

function toApiDateTime(value) {
  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value !== 'string') {
    throw new TypeError('Waktu penyerahan harus berupa Date atau string');
  }

  const normalized = value.includes(' ') ? value.replace(' ', 'T') : value;
  return new Date(normalized).toISOString();
}

function toApiNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    throw new TypeError('Nilai penyerahan harus berupa angka');
  }
  return number;
}

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toDateString(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return typeof value === 'string' ? value.slice(0, 10) : null;
}

export function allocateFefo(detail, batchRows) {
  const approved = toApiNumber(detail.jumlah_disetujui);
  let remaining = approved;
  const allocations = [];

  for (const batch of batchRows) {
    if (remaining <= 0) break;

    const stock = toApiNumber(batch.stok_sisa);
    const amount = Math.min(remaining, stock);
    if (amount <= 0) continue;

    allocations.push({
      id_batch: Number(batch.id_batch),
      kode_batch: batch.kode_batch,
      tanggal_kedaluwarsa: toDateString(batch.tanggal_kedaluwarsa),
      lokasi_simpan: batch.lokasi_simpan,
      jumlah_ambil: amount,
    });
    remaining = Number((remaining - amount).toFixed(2));
  }

  return { allocations, remaining };
}

export async function getRencanaPenyerahan(idPengajuan, executor) {
  const [headerRows] = await executor.execute(
    `SELECT id_pengajuan, status
     FROM pengajuan
     WHERE id_pengajuan = ?`,
    [idPengajuan],
  );

  if (headerRows.length === 0) {
    throw httpError(404, 'Pengajuan tidak ditemukan');
  }

  if (!['disetujui', 'disetujui_sebagian'].includes(headerRows[0].status)) {
    throw httpError(409, 'Pengajuan belum dapat diserahkan');
  }

  const [detailRows] = await executor.execute(
    `SELECT dp.id_detail_pengajuan, dp.id_bahan, dp.jumlah_disetujui,
            b.nama_bahan, b.satuan
     FROM detail_pengajuan dp
     JOIN bahan b ON b.id_bahan = dp.id_bahan
     WHERE dp.id_pengajuan = ?
     ORDER BY dp.id_detail_pengajuan`,
    [idPengajuan],
  );

  const items = [];
  for (const detail of detailRows) {
    const approved = detail.jumlah_disetujui === null
      ? 0
      : toApiNumber(detail.jumlah_disetujui);
    const [batchRows] = await executor.execute(
      `SELECT bb.id_batch, bb.kode_batch, bb.stok_sisa,
              DATE_FORMAT(bb.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
              b.lokasi_simpan
       FROM batch_bahan bb
       JOIN bahan b ON b.id_bahan = bb.id_bahan
       WHERE bb.id_bahan = ?
         AND bb.stok_sisa > 0
         AND (bb.tanggal_kedaluwarsa IS NULL OR bb.tanggal_kedaluwarsa >= CURDATE())
       ORDER BY
         CASE WHEN bb.tanggal_kedaluwarsa IS NULL THEN 1 ELSE 0 END,
         bb.tanggal_kedaluwarsa ASC,
         bb.id_batch ASC`,
      [detail.id_bahan],
    );

    const { allocations, remaining } = allocateFefo(detail, batchRows);
    if (remaining > 0) {
      throw httpError(409, 'Stok tidak mencukupi untuk penyerahan');
    }

    items.push({
      id_detail_pengajuan: Number(detail.id_detail_pengajuan),
      bahan: {
        id_bahan: Number(detail.id_bahan),
        nama_bahan: detail.nama_bahan,
        satuan: detail.satuan,
      },
      jumlah_disetujui: approved,
      alokasi: approved > 0 ? allocations : [],
    });
  }

  return {
    id_pengajuan: Number(headerRows[0].id_pengajuan),
    item: items,
  };
}

export async function confirmPenyerahan(idPengajuan, idPengguna) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [pengajuanRows] = await connection.execute(
      `SELECT id_pengajuan, status
       FROM pengajuan
       WHERE id_pengajuan = ?
       FOR UPDATE`,
      [idPengajuan],
    );
    if (pengajuanRows.length === 0) {
      throw httpError(404, 'Pengajuan tidak ditemukan');
    }
    if (!['disetujui', 'disetujui_sebagian'].includes(pengajuanRows[0].status)) {
      throw httpError(409, 'Pengajuan belum dapat diserahkan');
    }

    const [detailRows] = await connection.execute(
      `SELECT dp.id_detail_pengajuan, dp.id_bahan, dp.jumlah_disetujui
       FROM detail_pengajuan dp
       WHERE dp.id_pengajuan = ?
      ORDER BY dp.id_detail_pengajuan ASC
      FOR UPDATE`,
      [idPengajuan],
    );

    const allocations = [];
    for (const detail of detailRows) {
      const approved = detail.jumlah_disetujui === null
        ? 0
        : toApiNumber(detail.jumlah_disetujui);

      if (approved === 0) continue;

      const [batchRows] = await connection.execute(
        `SELECT id_batch, kode_batch, stok_sisa, tanggal_kedaluwarsa
         FROM batch_bahan
         WHERE id_bahan = ?
           AND stok_sisa > 0
           AND (tanggal_kedaluwarsa IS NULL OR tanggal_kedaluwarsa >= CURDATE())
         ORDER BY
           CASE WHEN tanggal_kedaluwarsa IS NULL THEN 1 ELSE 0 END,
           tanggal_kedaluwarsa ASC,
           id_batch ASC
         FOR UPDATE`,
        [detail.id_bahan],
      );

      let remaining = approved;
      for (const batch of batchRows) {
        if (remaining <= 0) break;

        const stock = toApiNumber(batch.stok_sisa);
        const amount = Math.min(remaining, stock);
        if (amount <= 0) continue;

        allocations.push({
          id_detail_pengajuan: Number(detail.id_detail_pengajuan),
          id_batch: Number(batch.id_batch),
          jumlah_diserahkan: amount,
        });
        remaining = Number((remaining - amount).toFixed(2));
      }

      if (remaining > 0) {
        throw httpError(409, 'Stok tidak mencukupi untuk penyerahan');
      }
    }

    if (allocations.length === 0) {
      throw httpError(409, 'Tidak ada item yang dapat diserahkan');
    }

    let penyerahanResult;
    try {
      [penyerahanResult] = await connection.execute(
        `INSERT INTO penyerahan (id_pengajuan, id_pengguna)
         VALUES (?, ?)`,
        [idPengajuan, idPengguna],
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw httpError(409, 'Pengajuan sudah memiliki penyerahan');
      }
      throw error;
    }
    const idPenyerahan = Number(penyerahanResult.insertId);

    for (const allocation of allocations) {
      const [stockUpdate] = await connection.execute(
        `UPDATE batch_bahan
         SET stok_sisa = stok_sisa - ?
         WHERE id_batch = ? AND stok_sisa >= ?`,
        [
          allocation.jumlah_diserahkan,
          allocation.id_batch,
          allocation.jumlah_diserahkan,
        ],
      );
      if (Number(stockUpdate?.affectedRows) !== 1) {
        throw httpError(409, 'Stok batch berubah, penyerahan ditolak');
      }

      const [detailResult] = await connection.execute(
        `INSERT INTO detail_penyerahan
           (id_penyerahan, id_detail_pengajuan, id_batch, jumlah_diserahkan)
         VALUES (?, ?, ?, ?)`,
        [
          idPenyerahan,
          allocation.id_detail_pengajuan,
          allocation.id_batch,
          allocation.jumlah_diserahkan,
        ],
      );
      const idDetailPenyerahan = Number(detailResult.insertId);

      await connection.execute(
        `INSERT INTO mutasi_stok
           (id_batch, id_pengguna, id_detail_penyerahan, jenis_mutasi, sumber, jumlah)
         VALUES (?, ?, ?, 'keluar', 'penyerahan', ?)`,
        [
          allocation.id_batch,
          idPengguna,
          idDetailPenyerahan,
          allocation.jumlah_diserahkan,
        ],
      );
    }

    const [statusUpdate] = await connection.execute(
      `UPDATE pengajuan
       SET status = 'diserahkan'
       WHERE id_pengajuan = ? AND status IN ('disetujui', 'disetujui_sebagian')`,
      [idPengajuan],
    );
    if (Number(statusUpdate?.affectedRows) !== 1) {
      throw httpError(409, 'Pengajuan sudah diproses');
    }

    const [headerRows] = await connection.execute(
      `SELECT p.id_penyerahan, p.id_pengajuan, p.waktu_penyerahan,
              p.id_pengguna, u.nama AS nama_petugas
       FROM penyerahan p
       JOIN pengguna u ON u.id_pengguna = p.id_pengguna
       WHERE p.id_penyerahan = ?`,
      [idPenyerahan],
    );
    if (headerRows.length === 0) {
      throw new Error('Penyerahan gagal dibaca setelah disimpan');
    }

    const [detailPenyerahanRows] = await connection.execute(
      `SELECT dp.id_detail_penyerahan, dp.id_detail_pengajuan,
              dp.id_batch, bb.kode_batch, dp.jumlah_diserahkan
       FROM detail_penyerahan dp
       JOIN batch_bahan bb ON bb.id_batch = dp.id_batch
       WHERE dp.id_penyerahan = ?
       ORDER BY dp.id_detail_penyerahan ASC`,
      [idPenyerahan],
    );

    await connection.commit();
    transactionStarted = false;
    return mapPenyerahan(headerRows[0], detailPenyerahanRows);
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    if (error.code === 'ER_LOCK_DEADLOCK' || error.code === 'ER_LOCK_WAIT_TIMEOUT') {
      throw httpError(409, 'Pengajuan sedang diproses');
    }
    throw error;
  } finally {
    connection.release();
  }
}

export function mapDetailPenyerahan(row) {
  return {
    id_detail_penyerahan: Number(row.id_detail_penyerahan),
    id_detail_pengajuan: Number(row.id_detail_pengajuan),
    id_batch: Number(row.id_batch),
    kode_batch: row.kode_batch,
    jumlah_diserahkan: toApiNumber(row.jumlah_diserahkan),
  };
}

export function mapPenyerahan(row, detailRows = []) {
  return {
    id_penyerahan: Number(row.id_penyerahan),
    id_pengajuan: Number(row.id_pengajuan),
    waktu_penyerahan: toApiDateTime(row.waktu_penyerahan),
    petugas: {
      id_pengguna: Number(row.id_pengguna),
      nama: row.nama_petugas,
    },
    detail: detailRows.map(mapDetailPenyerahan),
  };
}

export async function getDetailPenyerahan(idPenyerahan, user) {
  const [headerRows] = await pool.execute(
    `SELECT p.id_penyerahan, p.id_pengajuan, p.waktu_penyerahan,
            p.id_pengguna, u.nama AS nama_petugas,
            pj.id_pengaju
     FROM penyerahan p
     JOIN pengguna u ON u.id_pengguna = p.id_pengguna
     JOIN pengajuan pj ON pj.id_pengajuan = p.id_pengajuan
     WHERE p.id_penyerahan = ?`,
    [idPenyerahan],
  );

  if (headerRows.length === 0) {
    throw httpError(404, 'Penyerahan tidak ditemukan');
  }

  if (
    user.peran === 'dosen_asisten' &&
    Number(headerRows[0].id_pengaju) !== Number(user.id_pengguna)
  ) {
    throw httpError(403, 'Anda tidak berhak melihat penyerahan ini');
  }

  const [detailRows] = await pool.execute(
    `SELECT dp.id_detail_penyerahan, dp.id_detail_pengajuan,
            dp.id_batch, bb.kode_batch, dp.jumlah_diserahkan
     FROM detail_penyerahan dp
     JOIN batch_bahan bb ON bb.id_batch = dp.id_batch
     WHERE dp.id_penyerahan = ?
     ORDER BY dp.id_detail_penyerahan ASC`,
    [idPenyerahan],
  );

  return mapPenyerahan(headerRows[0], detailRows);
}
