import { randomUUID } from 'node:crypto';
import mysql from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/environment.js';
import {
  createPengembalian,
  createPenyesuaian,
} from '../src/services/stokService.js';

const fixture = {
  usernames: [],
  bahanIds: [],
  batchIds: [],
  pengajuanIds: [],
  detailPengajuanIds: [],
  penyerahanIds: [],
  detailPenyerahanIds: [],
  triggerName: null,
};

let pool;

async function cleanupFixture() {
  if (!pool) return;

  if (fixture.batchIds.length) {
    const batchPlaceholders = fixture.batchIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM mutasi_stok WHERE id_batch IN (${batchPlaceholders})`,
      fixture.batchIds,
    );
  }

  if (fixture.detailPenyerahanIds.length) {
    const detailPlaceholders = fixture.detailPenyerahanIds
      .map(() => '?')
      .join(', ');
    await pool.execute(
      `DELETE FROM pengembalian
        WHERE id_detail_penyerahan IN (${detailPlaceholders})`,
      fixture.detailPenyerahanIds,
    );
    await pool.execute(
      `DELETE FROM detail_penyerahan
        WHERE id_detail_penyerahan IN (${detailPlaceholders})`,
      fixture.detailPenyerahanIds,
    );
  }
  if (fixture.penyerahanIds.length) {
    const placeholders = fixture.penyerahanIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM penyerahan WHERE id_penyerahan IN (${placeholders})`,
      fixture.penyerahanIds,
    );
  }
  if (fixture.detailPengajuanIds.length) {
    const placeholders = fixture.detailPengajuanIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM detail_pengajuan
        WHERE id_detail_pengajuan IN (${placeholders})`,
      fixture.detailPengajuanIds,
    );
  }
  if (fixture.pengajuanIds.length) {
    const placeholders = fixture.pengajuanIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM pengajuan WHERE id_pengajuan IN (${placeholders})`,
      fixture.pengajuanIds,
    );
  }
  if (fixture.batchIds.length) {
    const placeholders = fixture.batchIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM kelola_stok WHERE id_batch IN (${placeholders})`,
      fixture.batchIds,
    );
    await pool.execute(
      `DELETE FROM batch_bahan WHERE id_batch IN (${placeholders})`,
      fixture.batchIds,
    );
  }
  if (fixture.bahanIds.length) {
    const placeholders = fixture.bahanIds.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM bahan WHERE id_bahan IN (${placeholders})`,
      fixture.bahanIds,
    );
  }
  if (fixture.usernames.length) {
    const placeholders = fixture.usernames.map(() => '?').join(', ');
    await pool.execute(
      `DELETE FROM pengguna WHERE username IN (${placeholders})`,
      fixture.usernames,
    );
  }
}

async function createLaboran() {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const username = `it_laboran_${suffix}`;
  fixture.usernames.push(username);

  const [result] = await pool.execute(
    `INSERT INTO pengguna (nama, username, password, peran)
     VALUES ('Integration Laboran', ?, 'unused-test-hash', 'laboran')`,
    [username],
  );
  return Number(result.insertId);
}

async function createBatch(idLaboran, { initialStock = 20, stock = 10 } = {}) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const [bahanResult] = await pool.execute(
    `INSERT INTO bahan
       (nama_bahan, kategori, satuan, batas_minimum, status_aktif, lokasi_simpan)
     VALUES (?, 'Bahan', 'unit', 0, TRUE, 'Rak Integrasi')`,
    [`Bahan Integrasi ${suffix}`],
  );
  const idBahan = Number(bahanResult.insertId);
  fixture.bahanIds.push(idBahan);

  const [batchResult] = await pool.execute(
    `INSERT INTO batch_bahan
       (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa,
        tanggal_masuk, tanggal_kedaluwarsa)
     VALUES (?, ?, ?, ?, ?, '2026-12-01', NULL)`,
    [`IT-${suffix}`, idBahan, idLaboran, initialStock, stock],
  );
  const idBatch = Number(batchResult.insertId);
  fixture.batchIds.push(idBatch);
  return idBatch;
}

async function createDeliveredDetail(idLaboran, idBatch, quantity = 5) {
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const ownerUsername = `it_owner_${suffix}`;
  fixture.usernames.push(ownerUsername);
  const [ownerResult] = await pool.execute(
    `INSERT INTO pengguna (nama, username, password, peran)
     VALUES ('Integration Owner', ?, 'unused-test-hash', 'dosen_asisten')`,
    [ownerUsername],
  );

  const [requestResult] = await pool.execute(
    `INSERT INTO pengajuan
       (id_pengaju, id_verifikator, mata_praktikum, tanggal_praktikum,
        tanggal_pengajuan, status)
     VALUES (?, ?, 'Integrasi pengembalian', '2027-01-15', '2026-12-11',
             'diserahkan')`,
    [ownerResult.insertId, idLaboran],
  );
  const idPengajuan = Number(requestResult.insertId);
  fixture.pengajuanIds.push(idPengajuan);

  const [requestDetailResult] = await pool.execute(
    `INSERT INTO detail_pengajuan
       (id_pengajuan, id_bahan, jumlah_diminta, jumlah_disetujui)
     SELECT ?, id_bahan, ?, ? FROM batch_bahan WHERE id_batch = ?`,
    [idPengajuan, quantity, quantity, idBatch],
  );
  const idDetailPengajuan = Number(requestDetailResult.insertId);
  fixture.detailPengajuanIds.push(idDetailPengajuan);

  const [handoverResult] = await pool.execute(
    `INSERT INTO penyerahan (id_pengajuan, id_pengguna)
     VALUES (?, ?)`,
    [idPengajuan, idLaboran],
  );
  const idPenyerahan = Number(handoverResult.insertId);
  fixture.penyerahanIds.push(idPenyerahan);

  const [handoverDetailResult] = await pool.execute(
    `INSERT INTO detail_penyerahan
       (id_penyerahan, id_detail_pengajuan, id_batch, jumlah_diserahkan)
     VALUES (?, ?, ?, ?)`,
    [idPenyerahan, idDetailPengajuan, idBatch, quantity],
  );
  const idDetailPenyerahan = Number(handoverDetailResult.insertId);
  fixture.detailPenyerahanIds.push(idDetailPenyerahan);
  return idDetailPenyerahan;
}

async function getBatchStock(idBatch) {
  const [rows] = await pool.execute(
    'SELECT stok_sisa FROM batch_bahan WHERE id_batch = ?',
    [idBatch],
  );
  return Number(rows[0].stok_sisa);
}

async function getMutationRows(column, id) {
  const allowedColumns = ['id_kelola', 'id_pengembalian'];
  if (!allowedColumns.includes(column)) {
    throw new Error(`Unsupported mutation reference: ${column}`);
  }
  const [rows] = await pool.execute(
    `SELECT jenis_mutasi, sumber, jumlah
       FROM mutasi_stok
      WHERE ${column} = ?
      ORDER BY id_mutasi`,
    [id],
  );
  return rows.map((row) => ({
    jenis_mutasi: row.jenis_mutasi,
    sumber: row.sumber,
    jumlah: Number(row.jumlah),
  }));
}

beforeAll(async () => {
  if (!env.DB_NAME.toLowerCase().endsWith('_test')) {
    throw new Error(
      'MySQL integration tests require an isolated database whose name ends with "_test".',
    );
  }
  pool = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    waitForConnections: true,
    connectionLimit: 10,
  });
  await pool.execute('SELECT 1');
  const [columns] = await pool.query("SHOW COLUMNS FROM mutasi_stok LIKE 'sumber'");
  if (!columns[0]?.Type.includes("'penyesuaian'")) {
    throw new Error(
      'Database belum menjalankan migration 003_mutasi_source_openapi_alignment.sql; ' +
        'jalankan migration pada database test sebelum uji integrasi stok.',
    );
  }
});

afterAll(async () => {
  if (!pool) return;
  try {
    if (fixture.triggerName) {
      await pool.query(`DROP TRIGGER IF EXISTS ${fixture.triggerName}`);
      fixture.triggerName = null;
    }
    await cleanupFixture();
  } finally {
    await pool.end();
  }
});

describe('MySQL stock adjustment integration', () => {
  it('updates stock and records matching adjustment and mutation rows', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran);

    const addition = await createPenyesuaian(
      {
        id_batch: idBatch,
        jenis: 'tambah',
        jumlah: 2,
        alasan: 'Koreksi stok masuk',
      },
      idLaboran,
    );
    const reduction = await createPenyesuaian(
      {
        id_batch: idBatch,
        jenis: 'kurang',
        jumlah: 3,
        alasan: 'Bahan rusak',
      },
      idLaboran,
    );

    expect(await getBatchStock(idBatch)).toBe(9);
    expect(await getMutationRows('id_kelola', addition.id_kelola)).toEqual([
      { jenis_mutasi: 'masuk', sumber: 'penyesuaian', jumlah: 2 },
    ]);
    expect(await getMutationRows('id_kelola', reduction.id_kelola)).toEqual([
      { jenis_mutasi: 'keluar', sumber: 'penyesuaian', jumlah: 3 },
    ]);
  });

  it('serializes concurrent reductions and prevents negative stock', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran, {
      initialStock: 20,
      stock: 5,
    });
    const input = {
      id_batch: idBatch,
      jenis: 'kurang',
      jumlah: 4,
      alasan: 'Koreksi stok rusak',
    };

    const results = await Promise.allSettled([
      createPenyesuaian(input, idLaboran),
      createPenyesuaian(input, idLaboran),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.statusCode).toBe(422);
    expect(await getBatchStock(idBatch)).toBe(1);
    expect(
      await pool.execute(
        'SELECT id_kelola FROM kelola_stok WHERE id_batch = ?',
        [idBatch],
      ).then(([rows]) => rows),
    ).toHaveLength(1);
    expect(
      await pool.execute(
        `SELECT id_mutasi FROM mutasi_stok
          WHERE id_batch = ? AND sumber = 'penyesuaian'`,
        [idBatch],
      ).then(([rows]) => rows),
    ).toHaveLength(1);
  });

  it('rolls back stock and adjustment rows when mutation insertion fails', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran);
    fixture.triggerName = `reject_adjustment_${idBatch}`;
    await pool.query(
      `CREATE TRIGGER ${fixture.triggerName}
       BEFORE INSERT ON mutasi_stok
       FOR EACH ROW
       BEGIN
         IF NEW.id_batch = ${idBatch} AND NEW.sumber = 'penyesuaian' THEN
           SIGNAL SQLSTATE '45000'
             SET MESSAGE_TEXT = 'synthetic adjustment mutation failure';
         END IF;
       END`,
    );

    try {
      await expect(
        createPenyesuaian(
          {
            id_batch: idBatch,
            jenis: 'tambah',
            jumlah: 2,
            alasan: 'Koreksi stok masuk',
          },
          idLaboran,
        ),
      ).rejects.toBeTruthy();
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS ${fixture.triggerName}`);
      fixture.triggerName = null;
    }

    expect(await getBatchStock(idBatch)).toBe(10);
    const [adjustments] = await pool.execute(
      'SELECT id_kelola FROM kelola_stok WHERE id_batch = ?',
      [idBatch],
    );
    const [mutations] = await pool.execute(
      `SELECT id_mutasi FROM mutasi_stok
        WHERE id_batch = ? AND sumber = 'penyesuaian'`,
      [idBatch],
    );
    expect(adjustments).toHaveLength(0);
    expect(mutations).toHaveLength(0);
  });
});

describe('MySQL return integration', () => {
  it('returns stock to its original batch and records an incoming mutation', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran, {
      initialStock: 20,
      stock: 15,
    });
    const idDetailPenyerahan = await createDeliveredDetail(
      idLaboran,
      idBatch,
    );

    const [returned] = await createPengembalian(
      {
        items: [{ id_detail_penyerahan: idDetailPenyerahan, jumlah_sisa: 2 }],
      },
      idLaboran,
    );

    expect(await getBatchStock(idBatch)).toBe(17);
    expect(returned.id_batch).toBe(idBatch);
    expect(returned.jumlah_sisa).toBe(2);
    expect(await getMutationRows('id_pengembalian', returned.id_pengembalian)).toEqual([
      { jenis_mutasi: 'masuk', sumber: 'pengembalian', jumlah: 2 },
    ]);
  });

  it('serializes concurrent returns and enforces the delivered quantity limit', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran, {
      initialStock: 20,
      stock: 15,
    });
    const idDetailPenyerahan = await createDeliveredDetail(
      idLaboran,
      idBatch,
    );
    const input = {
      items: [{ id_detail_penyerahan: idDetailPenyerahan, jumlah_sisa: 3 }],
    };

    const results = await Promise.allSettled([
      createPengembalian(input, idLaboran),
      createPengembalian(input, idLaboran),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason.statusCode).toBe(422);
    expect(await getBatchStock(idBatch)).toBe(18);

    const [returns] = await pool.execute(
      'SELECT id_pengembalian FROM pengembalian WHERE id_detail_penyerahan = ?',
      [idDetailPenyerahan],
    );
    const [mutations] = await pool.execute(
      `SELECT id_mutasi FROM mutasi_stok
        WHERE id_batch = ? AND sumber = 'pengembalian'`,
      [idBatch],
    );
    expect(returns).toHaveLength(1);
    expect(mutations).toHaveLength(1);
  });

  it('rolls back the return and stock increase when mutation insertion fails', async () => {
    const idLaboran = await createLaboran();
    const idBatch = await createBatch(idLaboran, {
      initialStock: 20,
      stock: 15,
    });
    const idDetailPenyerahan = await createDeliveredDetail(
      idLaboran,
      idBatch,
    );
    fixture.triggerName = `reject_return_${idBatch}`;
    await pool.query(
      `CREATE TRIGGER ${fixture.triggerName}
       BEFORE INSERT ON mutasi_stok
       FOR EACH ROW
       BEGIN
         IF NEW.id_batch = ${idBatch} AND NEW.sumber = 'pengembalian' THEN
           SIGNAL SQLSTATE '45000'
             SET MESSAGE_TEXT = 'synthetic return mutation failure';
         END IF;
       END`,
    );

    try {
      await expect(
        createPengembalian(
          {
            items: [
              { id_detail_penyerahan: idDetailPenyerahan, jumlah_sisa: 2 },
            ],
          },
          idLaboran,
        ),
      ).rejects.toBeTruthy();
    } finally {
      await pool.query(`DROP TRIGGER IF EXISTS ${fixture.triggerName}`);
      fixture.triggerName = null;
    }

    expect(await getBatchStock(idBatch)).toBe(15);
    const [returns] = await pool.execute(
      'SELECT id_pengembalian FROM pengembalian WHERE id_detail_penyerahan = ?',
      [idDetailPenyerahan],
    );
    const [mutations] = await pool.execute(
      `SELECT id_mutasi FROM mutasi_stok
        WHERE id_batch = ? AND sumber = 'pengembalian'`,
      [idBatch],
    );
    expect(returns).toHaveLength(0);
    expect(mutations).toHaveLength(0);
  });
});
