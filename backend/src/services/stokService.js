import { pool } from '../config/database.js';

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toIsoDateTime(value) {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toISOString();
  }
  return value;
}

function mapPenyesuaian(row) {
  return {
    id_kelola: Number(row.id_kelola),
    id_batch: Number(row.id_batch),
    kode_batch: row.kode_batch,
    jenis: row.jenis,
    jumlah: Number(row.jumlah),
    alasan: row.alasan,
    waktu_kelola: toIsoDateTime(row.waktu_kelola),
    stok_sisa_baru: Number(row.stok_sisa_baru),
    pengguna: {
      id_pengguna: Number(row.id_pengguna),
      nama: row.nama_pengguna,
      username: row.username_pengguna,
    },
  };
}

function buildAdjustmentFilters(filters) {
  const conditions = [];
  const values = [];

  if (filters.id_batch !== undefined) {
    conditions.push('ks.id_batch = ?');
    values.push(filters.id_batch);
  }
  if (filters.jenis !== undefined) {
    conditions.push('ms.jenis_mutasi = ?');
    values.push(filters.jenis === 'tambah' ? 'masuk' : 'keluar');
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

const adjustmentSelect = `
  SELECT ks.id_kelola, ks.id_batch, bb.kode_batch,
         ms.jenis_mutasi AS jenis, ks.jumlah, ks.alasan,
         ks.waktu_kelola, bb.stok_sisa AS stok_sisa_baru,
         pu.id_pengguna, pu.nama AS nama_pengguna, pu.username AS username_pengguna
  FROM kelola_stok ks
  JOIN batch_bahan bb ON bb.id_batch = ks.id_batch
  JOIN pengguna pu ON pu.id_pengguna = ks.id_pengguna
  LEFT JOIN mutasi_stok ms ON ms.id_kelola = ks.id_kelola`;

export async function listPenyesuaian(filters) {
  const { clause, values } = buildAdjustmentFilters(filters);
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
       FROM kelola_stok ks
       JOIN mutasi_stok ms ON ms.id_kelola = ks.id_kelola
       ${clause}`,
    values,
  );
  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `${adjustmentSelect}
     ${clause}
     ORDER BY ks.waktu_kelola DESC, ks.id_kelola DESC
     LIMIT ? OFFSET ?`,
    [...values, filters.limit, offset],
  );

  return {
    data: rows.map(mapPenyesuaian),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

async function getAdjustmentWithExecutor(executor, idKelola) {
  const [rows] = await executor.execute(
    `${adjustmentSelect} WHERE ks.id_kelola = ?`,
    [idKelola],
  );
  if (rows.length === 0) {
    throw httpError(404, 'Penyesuaian tidak ditemukan');
  }
  return mapPenyesuaian(rows[0]);
}

export async function createPenyesuaian(input, idPengguna) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [batches] = await connection.execute(
      'SELECT id_batch, kode_batch, stok_sisa FROM batch_bahan WHERE id_batch = ? FOR UPDATE',
      [input.id_batch],
    );
    if (batches.length === 0) {
      throw httpError(404, 'Batch tidak ditemukan');
    }

    const batch = batches[0];
    const currentStock = Number(batch.stok_sisa);
    const amount = Number(input.jumlah);
    const newStock =
      input.jenis === 'tambah' ? currentStock + amount : currentStock - amount;

    if (newStock < 0) {
      throw httpError(422, 'Penyesuaian pengurangan menghasilkan stok negatif');
    }

    const [kelolaResult] = await connection.execute(
      `INSERT INTO kelola_stok (id_batch, id_pengguna, jumlah, alasan)
       VALUES (?, ?, ?, ?)`,
      [input.id_batch, idPengguna, amount, input.alasan],
    );

    await connection.execute(
      'UPDATE batch_bahan SET stok_sisa = ? WHERE id_batch = ?',
      [newStock, input.id_batch],
    );

    await connection.execute(
      `INSERT INTO mutasi_stok
         (id_batch, id_pengguna, id_kelola, jenis_mutasi, sumber, jumlah)
       VALUES (?, ?, ?, ?, 'penyesuaian', ?)`,
      [
        input.id_batch,
        idPengguna,
        kelolaResult.insertId,
        input.jenis === 'tambah' ? 'masuk' : 'keluar',
        amount,
      ],
    );

    const data = await getAdjustmentWithExecutor(connection, kelolaResult.insertId);
    await connection.commit();
    transactionStarted = false;
    return data;
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

function mapPengembalian(row) {
  return {
    id_pengembalian: Number(row.id_pengembalian),
    id_detail_penyerahan: Number(row.id_detail_penyerahan),
    id_batch: Number(row.id_batch),
    kode_batch: row.kode_batch,
    jumlah_sisa: Number(row.jumlah_sisa),
    waktu_pengembalian: toIsoDateTime(row.waktu_pengembalian),
  };
}

const returnSelect = `
  SELECT p.id_pengembalian, p.id_detail_penyerahan,
         dp.id_batch, bb.kode_batch, p.jumlah_sisa, p.waktu_pengembalian
  FROM pengembalian p
  JOIN detail_penyerahan dp
    ON dp.id_detail_penyerahan = p.id_detail_penyerahan
  JOIN batch_bahan bb ON bb.id_batch = dp.id_batch`;

export async function listPengembalian(filters) {
  const [countRows] = await pool.execute(
    'SELECT COUNT(*) AS total FROM pengembalian',
  );
  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `${returnSelect}
     ORDER BY p.waktu_pengembalian DESC, p.id_pengembalian DESC
     LIMIT ? OFFSET ?`,
    [filters.limit, offset],
  );

  return {
    data: rows.map(mapPengembalian),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

export async function createPengembalian(input, idPengguna) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const created = [];

    for (const item of input.items) {
      const [details] = await connection.execute(
        `SELECT dp.id_detail_penyerahan, dp.id_batch, bb.kode_batch,
                dp.jumlah_diserahkan, bb.stok_sisa
           FROM detail_penyerahan dp
           JOIN batch_bahan bb ON bb.id_batch = dp.id_batch
          WHERE dp.id_detail_penyerahan = ?
          FOR UPDATE`,
        [item.id_detail_penyerahan],
      );
      if (details.length === 0) {
        throw httpError(404, 'Detail penyerahan tidak ditemukan');
      }

      const detail = details[0];
      const [returnedRows] = await connection.execute(
        `SELECT COALESCE(SUM(p.jumlah_sisa), 0) AS returned
           FROM pengembalian p
          WHERE p.id_detail_penyerahan = ?`,
        [item.id_detail_penyerahan],
      );

      const alreadyReturned = Number(returnedRows[0]?.returned || 0);
      const amount = Number(item.jumlah_sisa);
      if (alreadyReturned + amount > Number(detail.jumlah_diserahkan)) {
        throw httpError(
          422,
          'Total pengembalian melebihi jumlah yang diserahkan',
        );
      }

      const [returnResult] = await connection.execute(
        `INSERT INTO pengembalian
           (id_detail_penyerahan, id_pengguna, jumlah_sisa)
         VALUES (?, ?, ?)`,
        [item.id_detail_penyerahan, idPengguna, amount],
      );

      const newStock = Number(detail.stok_sisa) + amount;
      await connection.execute(
        'UPDATE batch_bahan SET stok_sisa = ? WHERE id_batch = ?',
        [newStock, detail.id_batch],
      );

      await connection.execute(
        `INSERT INTO mutasi_stok
           (id_batch, id_pengguna, id_pengembalian,
            jenis_mutasi, sumber, jumlah)
         VALUES (?, ?, ?, 'masuk', 'pengembalian', ?)`,
        [
          detail.id_batch,
          idPengguna,
          returnResult.insertId,
          amount,
        ],
      );

      const [returnRows] = await connection.execute(
        `${returnSelect}
         WHERE p.id_pengembalian = ?`,
        [returnResult.insertId],
      );
      if (returnRows.length > 0) {
        created.push(mapPengembalian(returnRows[0]));
      }
    }

    await connection.commit();
    transactionStarted = false;
    return created;
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
