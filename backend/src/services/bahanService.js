import { pool } from '../config/database.js';

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function toApiMaterial(material) {
  return {
    id_bahan: Number(material.id_bahan),
    nama_bahan: material.nama_bahan,
    kategori: material.kategori.toLowerCase(),
    satuan: material.satuan,
    batas_minimum: Number(material.batas_minimum),
    status_aktif: Boolean(material.status_aktif),
    lokasi_simpan: material.lokasi_simpan,
    stok_total: Number(material.stok_total),
    stok_tersedia: Number(material.stok_tersedia),
  };
}

function toDatabaseCategory(category) {
  return category === 'bahan' ? 'Bahan' : 'Alat';
}

function buildFilters(filters) {
  const conditions = [];
  const values = [];

  if (filters.search) {
    conditions.push('b.nama_bahan LIKE ?');
    values.push(`%${filters.search}%`);
  }
  if (filters.kategori) {
    conditions.push('LOWER(b.kategori) = ?');
    values.push(filters.kategori);
  }
  if (filters.status_aktif !== undefined) {
    conditions.push('b.status_aktif = ?');
    values.push(filters.status_aktif);
  }

  return {
    clause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
  };
}

const materialSelect = `
  SELECT b.id_bahan, b.nama_bahan, b.kategori, b.satuan, b.batas_minimum,
         b.status_aktif, b.lokasi_simpan,
         COALESCE(SUM(bb.stok_sisa), 0) AS stok_total,
         COALESCE(SUM(
           CASE
             WHEN bb.tanggal_kedaluwarsa IS NULL
               OR bb.tanggal_kedaluwarsa >= CURDATE()
             THEN bb.stok_sisa
             ELSE 0
           END
         ), 0) AS stok_tersedia
  FROM bahan b
  LEFT JOIN batch_bahan bb ON bb.id_bahan = b.id_bahan`;

export async function listBahan(filters) {
  const { clause, values } = buildFilters(filters);
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total FROM bahan b ${clause}`,
    values,
  );
  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `${materialSelect}
     ${clause}
     GROUP BY b.id_bahan
     ORDER BY b.nama_bahan, b.id_bahan
     LIMIT ? OFFSET ?`,
    [...values, filters.limit, offset],
  );

  return {
    data: rows.map(toApiMaterial),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

export async function getBahan(idBahan) {
  return getBahanWithExecutor(idBahan, pool);
}

export async function createBahan(input) {
  let result;

  try {
    [result] = await pool.execute(
      `INSERT INTO bahan
         (nama_bahan, kategori, satuan, batas_minimum, lokasi_simpan)
       VALUES (?, ?, ?, ?, ?)`,
      [
        input.nama_bahan,
        toDatabaseCategory(input.kategori),
        input.satuan,
        input.batas_minimum,
        input.lokasi_simpan,
      ],
    );
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'Nama bahan sudah digunakan');
    }
    throw error;
  }

  return getBahan(result.insertId);
}

export async function updateBahan(idBahan, input) {
  const connection = await pool.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const [existingRows] = await connection.execute(
      'SELECT id_bahan, satuan FROM bahan WHERE id_bahan = ? FOR UPDATE',
      [idBahan],
    );
    if (existingRows.length === 0) {
      throw httpError(404, 'Data tidak ditemukan');
    }

    if (existingRows[0].satuan !== input.satuan) {
      const [batchRows] = await connection.execute(
        'SELECT COUNT(*) AS total FROM batch_bahan WHERE id_bahan = ?',
        [idBahan],
      );
      if (Number(batchRows[0].total) > 0) {
        throw httpError(422, 'Satuan tidak dapat diubah setelah bahan memiliki batch');
      }
    }

    await connection.execute(
      `UPDATE bahan
       SET nama_bahan = ?, kategori = ?, satuan = ?, batas_minimum = ?, lokasi_simpan = ?
       WHERE id_bahan = ?`,
      [
        input.nama_bahan,
        toDatabaseCategory(input.kategori),
        input.satuan,
        input.batas_minimum,
        input.lokasi_simpan,
        idBahan,
      ],
    );
    const material = await getBahanWithExecutor(idBahan, connection);

    await connection.commit();
    transactionStarted = false;
    return material;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    if (error.code === 'ER_DUP_ENTRY') {
      throw httpError(409, 'Nama bahan sudah digunakan');
    }
    throw error;
  } finally {
    connection.release();
  }
}

async function getBahanWithExecutor(idBahan, executor) {
  const [rows] = await executor.execute(
    `${materialSelect}
     WHERE b.id_bahan = ?
     GROUP BY b.id_bahan`,
    [idBahan],
  );

  if (rows.length === 0) {
    throw httpError(404, 'Data tidak ditemukan');
  }

  return toApiMaterial(rows[0]);
}

export async function updateBahanStatus(idBahan, statusAktif) {
  const [existingRows] = await pool.execute(
    'SELECT id_bahan FROM bahan WHERE id_bahan = ?',
    [idBahan],
  );
  if (existingRows.length === 0) {
    throw httpError(404, 'Data tidak ditemukan');
  }

  await pool.execute(
    'UPDATE bahan SET status_aktif = ? WHERE id_bahan = ?',
    [statusAktif, idBahan],
  );

  return getBahan(idBahan);
}
