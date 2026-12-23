import { pool } from '../config/database.js';

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toDateString(value) {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return typeof value === 'string' ? value.slice(0, 10) : value;
}

function mapOptionalDecimal(value) {
  return value === null || value === undefined ? null : Number(value);
}

export function mapDetailPengajuan(row) {
  return {
    id_detail_pengajuan: row.id_detail_pengajuan,
    bahan: {
      id_bahan: row.id_bahan,
      nama_bahan: row.nama_bahan,
      satuan: row.satuan,
    },
    jumlah_diminta: mapOptionalDecimal(row.jumlah_diminta),
    jumlah_disetujui: mapOptionalDecimal(row.jumlah_disetujui),
  };
}

export function mapPengajuan(row, detail = []) {
  const pengaju = row.pengaju
    ? {
        id_pengguna: Number(row.pengaju.id_pengguna),
        nama: row.pengaju.nama,
      }
    : {
        id_pengguna: Number(row.id_pengaju),
        nama: row.nama_pengaju,
      };
  const verifikator = row.verifikator
    ? {
        id_pengguna: Number(row.verifikator.id_pengguna),
        nama: row.verifikator.nama,
      }
    : row.id_verifikator
      ? {
          id_pengguna: Number(row.id_verifikator),
          nama: row.nama_verifikator,
        }
      : null;

  return {
    id_pengajuan: Number(row.id_pengajuan),
    mata_praktikum: row.mata_praktikum,
    tanggal_praktikum: toDateString(row.tanggal_praktikum),
    tanggal_pengajuan: toDateString(row.tanggal_pengajuan),
    status: row.status,
    keterangan: row.keterangan ?? null,
    pengaju,
    verifikator,
    detail: detail.map(mapDetailPengajuan),
  };
}

function buildListFilters(filters, user) {
  const conditions = [];
  const values = [];

  if (user.peran === 'dosen_asisten') {
    conditions.push('p.id_pengaju = ?');
    values.push(user.id_pengguna);
  }
  if (filters.status) {
    conditions.push('p.status = ?');
    values.push(filters.status);
  }
  if (filters.tanggal_praktikum_dari) {
    conditions.push('p.tanggal_praktikum >= ?');
    values.push(filters.tanggal_praktikum_dari);
  }
  if (filters.tanggal_praktikum_sampai) {
    conditions.push('p.tanggal_praktikum <= ?');
    values.push(filters.tanggal_praktikum_sampai);
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

const pengajuanHeaderSelect = `
  SELECT p.id_pengajuan, p.id_pengaju, p.id_verifikator,
         p.mata_praktikum, p.tanggal_praktikum, p.tanggal_pengajuan,
         p.status, p.keterangan,
         pu.nama AS nama_pengaju, pu.username AS username_pengaju,
         pv.nama AS nama_verifikator, pv.username AS username_verifikator
  FROM pengajuan p
  JOIN pengguna pu ON pu.id_pengguna = p.id_pengaju
  LEFT JOIN pengguna pv ON pv.id_pengguna = p.id_verifikator`;

async function getDetailRows(executor, idPengajuan) {
  const [rows] = await executor.execute(
    `SELECT dp.id_detail_pengajuan, dp.id_bahan, dp.jumlah_diminta,
            dp.jumlah_disetujui, b.nama_bahan, b.satuan
     FROM detail_pengajuan dp
     JOIN bahan b ON b.id_bahan = dp.id_bahan
     WHERE dp.id_pengajuan = ?
     ORDER BY dp.id_detail_pengajuan`,
    [idPengajuan],
  );
  return rows;
}

async function getPengajuanWithExecutor(idPengajuan, executor) {
  const [rows] = await executor.execute(
    `${pengajuanHeaderSelect} WHERE p.id_pengajuan = ?`,
    [idPengajuan],
  );
  if (rows.length === 0) {
    throw httpError(404, 'Pengajuan tidak ditemukan');
  }

  const detail = await getDetailRows(executor, idPengajuan);
  return mapPengajuan(rows[0], detail);
}

export async function listPengajuan(filters, user) {
  const { clause, values } = buildListFilters(filters, user);
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM pengajuan p ${clause}`,
    values,
  );
  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `${pengajuanHeaderSelect} ${clause}
     ORDER BY p.tanggal_pengajuan DESC, p.id_pengajuan DESC
     LIMIT ? OFFSET ?`,
    [...values, filters.limit, offset],
  );

  const data = [];
  for (const row of rows) {
    const detail = await getDetailRows(pool, row.id_pengajuan);
    data.push(mapPengajuan(row, detail));
  }

  return {
    data,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

export async function getPengajuan(idPengajuan, user) {
  const data = await getPengajuanWithExecutor(idPengajuan, pool);
  if (user.peran === 'dosen_asisten' && data.pengaju.id_pengguna !== user.id_pengguna) {
    throw httpError(403, 'Anda tidak berhak melihat pengajuan ini');
  }
  return data;
}

function toIsoDate(value = new Date()) {
  return value.toISOString().slice(0, 10);
}

export async function createPengajuan(input, idPengaju) {
  const today = toIsoDate();
  const practical = new Date(`${input.tanggal_praktikum}T00:00:00Z`);
  const todayDate = new Date(`${today}T00:00:00Z`);
  const minimumDate = new Date(todayDate);
  minimumDate.setUTCDate(minimumDate.getUTCDate() + 3);

  if (practical < minimumDate) {
    throw httpError(
      422,
      'Tanggal praktikum harus paling lambat H-3 dari tanggal pengajuan',
    );
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    for (const item of input.detail) {
      const [materials] = await connection.execute(
        'SELECT id_bahan, status_aktif FROM bahan WHERE id_bahan = ? FOR UPDATE',
        [item.id_bahan],
      );
      if (materials.length === 0) {
        throw httpError(404, 'Bahan tidak ditemukan');
      }
      if (!Boolean(materials[0].status_aktif)) {
        throw httpError(422, 'Bahan harus aktif');
      }
    }

    const [header] = await connection.execute(
      `INSERT INTO pengajuan
         (id_pengaju, mata_praktikum, tanggal_praktikum, tanggal_pengajuan, status)
       VALUES (?, ?, ?, ?, 'diajukan')`,
      [idPengaju, input.mata_praktikum, input.tanggal_praktikum, today],
    );

    for (const item of input.detail) {
      await connection.execute(
        `INSERT INTO detail_pengajuan
           (id_pengajuan, id_bahan, jumlah_diminta)
         VALUES (?, ?, ?)`,
        [header.insertId, item.id_bahan, item.jumlah_diminta],
      );
    }

    const data = await getPengajuanWithExecutor(header.insertId, connection);
    await connection.commit();
    transactionStarted = false;
    return data;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function cancelPengajuan(idPengajuan, user) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [rows] = await connection.execute(
      'SELECT id_pengajuan, id_pengaju, status FROM pengajuan WHERE id_pengajuan = ? FOR UPDATE',
      [idPengajuan],
    );
    if (rows.length === 0) {
      throw httpError(404, 'Pengajuan tidak ditemukan');
    }

    const pengajuan = rows[0];
    if (Number(pengajuan.id_pengaju) !== user.id_pengguna) {
      throw httpError(403, 'Anda tidak berhak membatalkan pengajuan ini');
    }
    if (pengajuan.status === 'diserahkan') {
      throw httpError(409, 'Pengajuan sudah diserahkan');
    }
    if (!['diajukan', 'disetujui', 'disetujui_sebagian'].includes(pengajuan.status)) {
      throw httpError(409, 'Pengajuan tidak dapat dibatalkan');
    }

    const [penyerahanRows] = await connection.execute(
      `SELECT id_penyerahan
       FROM penyerahan
       WHERE id_pengajuan = ?
       LIMIT 1
       FOR UPDATE`,
      [idPengajuan],
    );
    if (penyerahanRows.length > 0) {
      throw httpError(409, 'Pengajuan sudah memiliki penyerahan');
    }

    const [updateResult] = await connection.execute(
      `UPDATE pengajuan
       SET status = 'dibatalkan'
       WHERE id_pengajuan = ?
         AND status IN ('diajukan', 'disetujui', 'disetujui_sebagian')`,
      [idPengajuan],
    );
    if (Number(updateResult.affectedRows || 0) !== 1) {
      throw httpError(409, 'Pengajuan tidak dapat dibatalkan');
    }
    const data = await getPengajuanWithExecutor(idPengajuan, connection);
    await connection.commit();
    transactionStarted = false;
    return data;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function verifyPengajuan(idPengajuan, input, user) {
  if (user.peran !== 'laboran') {
    throw httpError(403, 'Anda tidak berhak memverifikasi pengajuan');
  }

  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [pengajuanRows] = await connection.execute(
      'SELECT id_pengajuan, status FROM pengajuan WHERE id_pengajuan = ? FOR UPDATE',
      [idPengajuan],
    );
    if (pengajuanRows.length === 0) {
      throw httpError(404, 'Pengajuan tidak ditemukan');
    }
    if (pengajuanRows[0].status !== 'diajukan') {
      throw httpError(409, 'Pengajuan sudah diproses');
    }

    const [detailRows] = await connection.execute(
      `SELECT id_detail_pengajuan, id_bahan, jumlah_diminta, jumlah_disetujui
       FROM detail_pengajuan
       WHERE id_pengajuan = ?
       ORDER BY id_detail_pengajuan
       FOR UPDATE`,
      [idPengajuan],
    );

    const detailById = new Map(
      detailRows.map((row) => [Number(row.id_detail_pengajuan), row]),
    );
    if (
      input.detail.length !== detailRows.length ||
      input.detail.some((item) => !detailById.has(item.id_detail_pengajuan))
    ) {
      throw httpError(
        422,
        'Detail verifikasi harus mencakup seluruh detail pengajuan secara tepat',
      );
    }

    let hasPartialItem = false;
    let hasApprovedItem = false;

    for (const item of input.detail) {
      const detail = detailById.get(item.id_detail_pengajuan);
      const requested = Number(detail.jumlah_diminta);
      const approved = Number(item.jumlah_disetujui);

      if (approved > requested) {
        throw httpError(
          422,
          'Jumlah disetujui tidak boleh melebihi jumlah diminta',
        );
      }

      if (approved > 0) {
        hasApprovedItem = true;
      }
      if (approved < requested) {
        hasPartialItem = true;
      }
      const [batchRows] = await connection.execute(
        `SELECT stok_sisa
         FROM batch_bahan
         WHERE id_bahan = ?
           AND stok_sisa > 0
           AND (tanggal_kedaluwarsa IS NULL OR tanggal_kedaluwarsa >= CURDATE())
         FOR UPDATE`,
        [detail.id_bahan],
      );
      const availableStock = batchRows.reduce(
        (total, batch) => total + Number(batch.stok_sisa),
        0,
      );
      if (approved > availableStock) {
        throw httpError(
          409,
          'Jumlah disetujui melebihi stok tersedia',
        );
      }
    }

    const allApproved =
      input.detail.every((item) => {
        const detail = detailById.get(item.id_detail_pengajuan);
        return Number(item.jumlah_disetujui) === Number(detail.jumlah_diminta);
      });
    const allRejected =
      input.detail.every((item) => Number(item.jumlah_disetujui) === 0);

    if (input.status === 'disetujui' && (!allApproved || hasPartialItem)) {
      throw httpError(
        422,
        'Status disetujui hanya berlaku jika semua jumlah disetujui sama dengan jumlah diminta',
      );
    }
    if (input.status === 'disetujui_sebagian' && (!hasPartialItem || allRejected)) {
      throw httpError(
        422,
        'Status disetujui_sebagian membutuhkan minimal satu item kurang dari jumlah diminta',
      );
    }
    if (input.status === 'ditolak' && (!allRejected || hasApprovedItem)) {
      throw httpError(
        422,
        'Status ditolak membutuhkan seluruh jumlah disetujui bernilai nol',
      );
    }
    if (
      (input.status === 'disetujui_sebagian' || input.status === 'ditolak') &&
      !input.keterangan
    ) {
      throw httpError(422, 'Keterangan wajib untuk status tersebut');
    }

    for (const item of input.detail) {
      const [detailUpdate] = await connection.execute(
        `UPDATE detail_pengajuan
         SET jumlah_disetujui = ?
         WHERE id_detail_pengajuan = ? AND id_pengajuan = ?`,
        [
          item.jumlah_disetujui,
          item.id_detail_pengajuan,
          idPengajuan,
        ],
      );
      if (Number(detailUpdate?.affectedRows) !== 1) {
        throw httpError(409, 'Detail pengajuan tidak dapat diperbarui');
      }
    }

    const [headerUpdate] = await connection.execute(
      `UPDATE pengajuan
       SET id_verifikator = ?, status = ?, keterangan = ?
       WHERE id_pengajuan = ? AND status = 'diajukan'`,
      [
        user.id_pengguna,
        input.status,
        input.keterangan ?? null,
        idPengajuan,
      ],
    );
    if (Number(headerUpdate?.affectedRows) !== 1) {
      throw httpError(409, 'Pengajuan sudah diproses');
    }

    const data = await getPengajuanWithExecutor(idPengajuan, connection);
    await connection.commit();
    transactionStarted = false;
    return data;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}
