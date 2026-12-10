import { randomUUID } from 'node:crypto';
import { pool } from '../config/database.js';

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toApiBatch(batch) {
  return {
    id_batch: Number(batch.id_batch),
    kode_batch: batch.kode_batch,
    id_bahan: Number(batch.id_bahan),
    nama_bahan: batch.nama_bahan,
    satuan: batch.satuan,
    jumlah_awal: Number(batch.jumlah_awal),
    stok_sisa: Number(batch.stok_sisa),
    tanggal_masuk: batch.tanggal_masuk,
    tanggal_kedaluwarsa: batch.tanggal_kedaluwarsa,
    status_kedaluwarsa: batch.status_kedaluwarsa,
    id_pengguna: Number(batch.id_pengguna),
  };
}

function buildFilters(filters) {
  const conditions = [];
  const values = [];

  if (filters.id_bahan !== undefined) {
    conditions.push('bb.id_bahan = ?');
    values.push(filters.id_bahan);
  }
  if (filters.masih_ada_stok !== undefined) {
    conditions.push(filters.masih_ada_stok ? 'bb.stok_sisa > 0' : 'bb.stok_sisa = 0');
  }
  if (filters.status_kedaluwarsa === 'sudah_kedaluwarsa') {
    conditions.push('bb.tanggal_kedaluwarsa < CURDATE()');
  } else if (filters.status_kedaluwarsa === 'mendekati') {
    conditions.push(
      'bb.tanggal_kedaluwarsa >= CURDATE() AND bb.tanggal_kedaluwarsa <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)',
    );
  } else if (filters.status_kedaluwarsa === 'aman') {
    conditions.push(
      'bb.tanggal_kedaluwarsa > DATE_ADD(CURDATE(), INTERVAL 30 DAY)',
    );
  } else if (filters.status_kedaluwarsa === 'tanpa_kedaluwarsa') {
    conditions.push('bb.tanggal_kedaluwarsa IS NULL');
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

const batchSelect = `
  SELECT bb.id_batch, bb.kode_batch, bb.id_bahan, b.nama_bahan, b.satuan,
         bb.jumlah_awal, bb.stok_sisa,
         DATE_FORMAT(bb.tanggal_masuk, '%Y-%m-%d') AS tanggal_masuk,
         DATE_FORMAT(bb.tanggal_kedaluwarsa, '%Y-%m-%d') AS tanggal_kedaluwarsa,
         CASE
           WHEN bb.tanggal_kedaluwarsa IS NULL THEN 'tanpa_kedaluwarsa'
           WHEN bb.tanggal_kedaluwarsa < CURDATE() THEN 'sudah_kedaluwarsa'
           WHEN bb.tanggal_kedaluwarsa <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 'mendekati'
           ELSE 'aman'
         END AS status_kedaluwarsa,
         bb.id_pengguna
  FROM batch_bahan bb
  JOIN bahan b ON b.id_bahan = bb.id_bahan`;

export async function listBatch(filters) {
  const { clause, values } = buildFilters(filters);
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM batch_bahan bb ${clause}`,
    values,
  );
  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `${batchSelect}
     ${clause}
     ORDER BY bb.tanggal_masuk DESC, bb.id_batch DESC
     LIMIT ? OFFSET ?`,
    [...values, filters.limit, offset],
  );

  return {
    data: rows.map(toApiBatch),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

async function getBatchWithExecutor(idBatch, executor) {
  const [rows] = await executor.execute(
    `${batchSelect}
     WHERE bb.id_batch = ?`,
    [idBatch],
  );
  if (rows.length === 0) {
    throw httpError(404, 'Data tidak ditemukan');
  }

  return toApiBatch(rows[0]);
}

export async function getBatch(idBatch) {
  return getBatchWithExecutor(idBatch, pool);
}

function makeBatchCode() {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const suffix = randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase();
  return `BTH-${date}-${suffix}`;
}

export async function createBatch(input, idPengguna) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [materials] = await connection.execute(
      'SELECT id_bahan FROM bahan WHERE id_bahan = ? FOR UPDATE',
      [input.id_bahan],
    );
    if (materials.length === 0) {
      throw httpError(404, 'Data tidak ditemukan');
    }

    const kodeBatch = makeBatchCode();
    const [batchResult] = await connection.execute(
      `INSERT INTO batch_bahan
         (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa,
          tanggal_masuk, tanggal_kedaluwarsa)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        kodeBatch,
        input.id_bahan,
        idPengguna,
        input.jumlah_awal,
        input.jumlah_awal,
        input.tanggal_masuk,
        input.tanggal_kedaluwarsa ?? null,
      ],
    );
    await connection.execute(
      `INSERT INTO mutasi_stok
         (id_batch, id_pengguna, jenis_mutasi, sumber, jumlah)
       VALUES (?, ?, 'masuk', 'stok_masuk', ?)`,
      [batchResult.insertId, idPengguna, input.jumlah_awal],
    );
    const batch = await getBatchWithExecutor(batchResult.insertId, connection);

    await connection.commit();
    transactionStarted = false;
    return batch;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}
