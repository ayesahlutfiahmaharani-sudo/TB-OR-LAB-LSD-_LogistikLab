import { pool } from '../config/database.js';

export function toApiDecimal(value) {
  return Number(value);
}

export function toApiPenggunaRingkas(user) {
  if (!user) {
    return null;
  }

  return {
    id_pengguna: Number(user.id_pengguna),
    nama: user.nama,
    username: user.username,
  };
}

export function toApiMutasi(row) {
  const pengguna = row.pengguna || (row.id_pengguna
    ? {
        id_pengguna: row.id_pengguna,
        nama: row.nama_pengguna,
        username: row.username_pengguna,
      }
    : null);

  return {
    id_mutasi: Number(row.id_mutasi),
    id_batch: Number(row.id_batch),
    kode_batch: row.kode_batch,
    nama_bahan: row.nama_bahan,
    jenis_mutasi: row.jenis_mutasi,
    sumber: row.sumber,
    jumlah: toApiDecimal(row.jumlah),
    waktu_mutasi: row.waktu_mutasi instanceof Date
      ? row.waktu_mutasi.toISOString()
      : typeof row.waktu_mutasi === 'string'
        ? (row.waktu_mutasi.includes(' ') ? row.waktu_mutasi.replace(' ', 'T') : row.waktu_mutasi)
        : row.waktu_mutasi,
    pengguna: toApiPenggunaRingkas(pengguna),
  };
}

export function buildSemesterPeriod(tahunAjaran, semester) {
  const [firstYearText, secondYearText] = tahunAjaran.split('/');
  const firstYear = Number(firstYearText);
  const secondYear = Number(secondYearText);

  if (secondYear !== firstYear + 1) {
    const error = new Error('tahun_ajaran tidak berurutan');
    error.statusCode = 400;
    throw error;
  }

  if (semester === 'ganjil') {
    return {
      tahun_ajaran: tahunAjaran,
      semester,
      tanggal_mulai: `${firstYear}-08-01`,
      tanggal_selesai: `${secondYear}-01-31`,
    };
  }

  return {
    tahun_ajaran: tahunAjaran,
    semester,
    tanggal_mulai: `${secondYear}-02-01`,
    tanggal_selesai: `${secondYear}-07-31`,
  };
}

export function toApiLaporanMutasi(periode, items) {
  return {
    periode,
    item: items,
  };
}

function toApiReportItem(row) {
  const stokAwal = Number(row.stok_awal || 0);
  const totalMasuk = Number(row.total_masuk || 0);
  const totalKeluar = Number(row.total_keluar || 0);

  return {
    id_bahan: Number(row.id_bahan),
    nama_bahan: row.nama_bahan,
    satuan: row.satuan,
    stok_awal: stokAwal,
    total_masuk: totalMasuk,
    total_keluar: totalKeluar,
    stok_akhir: Number((stokAwal + totalMasuk - totalKeluar).toFixed(2)),
    rincian_masuk: {
      batch_baru: Number(row.masuk_batch_baru || 0),
      pengembalian: Number(row.masuk_pengembalian || 0),
      penyesuaian: Number(row.masuk_penyesuaian || 0),
    },
    rincian_keluar: {
      penyerahan: Number(row.keluar_penyerahan || 0),
      penyesuaian: Number(row.keluar_penyesuaian || 0),
    },
  };
}

export async function getMutationLog(filters) {
  if (
    filters.tanggal_dari &&
    filters.tanggal_sampai &&
    filters.tanggal_dari > filters.tanggal_sampai
  ) {
    const error = new Error('tanggal_dari tidak boleh lebih besar dari tanggal_sampai');
    error.statusCode = 400;
    throw error;
  }

  const conditions = [];
  const values = [];

  if (filters.id_bahan !== undefined) {
    conditions.push('b.id_bahan = ?');
    values.push(filters.id_bahan);
  }
  if (filters.id_batch !== undefined) {
    conditions.push('ms.id_batch = ?');
    values.push(filters.id_batch);
  }
  if (filters.jenis_mutasi !== undefined) {
    conditions.push('ms.jenis_mutasi = ?');
    values.push(filters.jenis_mutasi);
  }
  if (filters.sumber !== undefined) {
    conditions.push('ms.sumber = ?');
    values.push(filters.sumber);
  }
  if (filters.tanggal_dari !== undefined) {
    conditions.push('DATE(ms.waktu_mutasi) >= ?');
    values.push(filters.tanggal_dari);
  }
  if (filters.tanggal_sampai !== undefined) {
    conditions.push('DATE(ms.waktu_mutasi) <= ?');
    values.push(filters.tanggal_sampai);
  }

  const clause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countValues = [...values];
  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
       FROM mutasi_stok ms
       JOIN batch_bahan bb ON bb.id_batch = ms.id_batch
       JOIN bahan b ON b.id_bahan = bb.id_bahan
       ${clause}`,
    countValues,
  );

  const offset = (filters.page - 1) * filters.limit;
  const [rows] = await pool.execute(
    `SELECT ms.id_mutasi, ms.id_batch, bb.kode_batch, b.nama_bahan,
            ms.jenis_mutasi, ms.sumber, ms.jumlah,
            ms.waktu_mutasi,
            p.id_pengguna, p.nama AS nama_pengguna,
            p.username AS username_pengguna
       FROM mutasi_stok ms
       JOIN batch_bahan bb ON bb.id_batch = ms.id_batch
       JOIN bahan b ON b.id_bahan = bb.id_bahan
       JOIN pengguna p ON p.id_pengguna = ms.id_pengguna
       ${clause}
       ORDER BY ms.waktu_mutasi DESC, ms.id_mutasi DESC
       LIMIT ? OFFSET ?`,
    [...values, filters.limit, offset],
  );

  return {
    data: rows.map(toApiMutasi),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total: Number(countRows[0].total),
    },
  };
}

export async function getSemesterReport(filters) {
  const periode = buildSemesterPeriod(
    filters.tahun_ajaran,
    filters.semester,
  );

  const [materialRows] = await pool.execute(
    `SELECT id_bahan, nama_bahan, satuan
       FROM bahan
       ORDER BY nama_bahan ASC, id_bahan ASC`,
  );

  const [openingRows] = await pool.execute(
    `SELECT b.id_bahan,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'masuk'
                              THEN ms.jumlah ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'keluar'
                                  THEN ms.jumlah ELSE 0 END), 0)
              AS stok_awal
       FROM bahan b
       LEFT JOIN batch_bahan bb ON bb.id_bahan = b.id_bahan
       LEFT JOIN mutasi_stok ms
         ON ms.id_batch = bb.id_batch
        AND ms.waktu_mutasi < ?
       GROUP BY b.id_bahan`,
    [`${periode.tanggal_mulai} 00:00:00`],
  );

  const [periodRows] = await pool.execute(
    `SELECT b.id_bahan,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'masuk'
                              THEN ms.jumlah ELSE 0 END), 0) AS total_masuk,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'keluar'
                              THEN ms.jumlah ELSE 0 END), 0) AS total_keluar,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'masuk' AND ms.sumber = 'batch_baru'
                              THEN ms.jumlah ELSE 0 END), 0) AS masuk_batch_baru,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'masuk' AND ms.sumber = 'pengembalian'
                              THEN ms.jumlah ELSE 0 END), 0) AS masuk_pengembalian,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'masuk' AND ms.sumber = 'penyesuaian'
                              THEN ms.jumlah ELSE 0 END), 0) AS masuk_penyesuaian,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'keluar' AND ms.sumber = 'penyerahan'
                              THEN ms.jumlah ELSE 0 END), 0) AS keluar_penyerahan,
            COALESCE(SUM(CASE WHEN ms.jenis_mutasi = 'keluar' AND ms.sumber = 'penyesuaian'
                              THEN ms.jumlah ELSE 0 END), 0) AS keluar_penyesuaian
       FROM bahan b
       LEFT JOIN batch_bahan bb ON bb.id_bahan = b.id_bahan
       LEFT JOIN mutasi_stok ms
         ON ms.id_batch = bb.id_batch
        AND ms.waktu_mutasi >= ?
        AND ms.waktu_mutasi < ?
       GROUP BY b.id_bahan`,
    [
      `${periode.tanggal_mulai} 00:00:00`,
      `${periode.tanggal_selesai} 23:59:59.999`,
    ],
  );

  const openingByMaterial = new Map(
    openingRows.map((row) => [Number(row.id_bahan), row]),
  );
  const periodByMaterial = new Map(
    periodRows.map((row) => [Number(row.id_bahan), row]),
  );

  const items = materialRows.map((material) => {
    const idBahan = Number(material.id_bahan);
    const opening = openingByMaterial.get(idBahan) || {};
    const period = periodByMaterial.get(idBahan) || {};

    return toApiReportItem({
      ...material,
      stok_awal: opening.stok_awal,
      total_masuk: period.total_masuk,
      total_keluar: period.total_keluar,
      masuk_batch_baru: period.masuk_batch_baru,
      masuk_pengembalian: period.masuk_pengembalian,
      masuk_penyesuaian: period.masuk_penyesuaian,
      keluar_penyerahan: period.keluar_penyerahan,
      keluar_penyesuaian: period.keluar_penyesuaian,
    });
  });

  return toApiLaporanMutasi(periode, items);
}
