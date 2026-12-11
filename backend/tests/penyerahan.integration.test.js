import mysql from 'mysql2/promise';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { env } from '../src/config/environment.js';
import { confirmPenyerahan } from '../src/services/penyerahanService.js';

const fixture = {
  usernames: [],
  bahanIds: [],
  pengajuanIds: [],
  batchIds: [],
  triggerName: null,
};

let pool;
let ownerId;
let laboranId;

function placeholders(values) {
  return values.map(() => '?').join(', ');
}

async function cleanupFixture() {
  if (!pool) return;

  if (fixture.pengajuanIds.length) {
    const requestPlaceholders = placeholders(fixture.pengajuanIds);
    await pool.execute(
      `DELETE ms FROM mutasi_stok ms
       JOIN detail_penyerahan dp
         ON dp.id_detail_penyerahan = ms.id_detail_penyerahan
       JOIN penyerahan p ON p.id_penyerahan = dp.id_penyerahan
       WHERE p.id_pengajuan IN (${requestPlaceholders})`,
      fixture.pengajuanIds,
    );
  }

  if (fixture.pengajuanIds.length) {
    const requestPlaceholders = placeholders(fixture.pengajuanIds);
    await pool.execute(
      `DELETE dp FROM detail_penyerahan dp
       JOIN penyerahan p ON p.id_penyerahan = dp.id_penyerahan
       WHERE p.id_pengajuan IN (${requestPlaceholders})`,
      fixture.pengajuanIds,
    );
    await pool.execute(
      `DELETE FROM penyerahan WHERE id_pengajuan IN (${requestPlaceholders})`,
      fixture.pengajuanIds,
    );
    await pool.execute(
      `DELETE FROM detail_pengajuan WHERE id_pengajuan IN (${requestPlaceholders})`,
      fixture.pengajuanIds,
    );
    await pool.execute(
      `DELETE FROM pengajuan WHERE id_pengajuan IN (${requestPlaceholders})`,
      fixture.pengajuanIds,
    );
  }
  if (fixture.batchIds.length) {
    const batchPlaceholders = placeholders(fixture.batchIds);
    await pool.execute(
      `DELETE FROM batch_bahan WHERE id_batch IN (${batchPlaceholders})`,
      fixture.batchIds,
    );
  }
  if (fixture.bahanIds.length) {
    const materialPlaceholders = placeholders(fixture.bahanIds);
    await pool.execute(
      `DELETE FROM bahan WHERE id_bahan IN (${materialPlaceholders})`,
      fixture.bahanIds,
    );
  }
  if (fixture.usernames.length) {
    const userPlaceholders = placeholders(fixture.usernames);
    await pool.execute(
      `DELETE FROM pengguna WHERE username IN (${userPlaceholders})`,
      fixture.usernames,
    );
  }
}

async function createFixture({ approvedQuantity, batchStocks }) {
  const suffix = `${Date.now().toString().slice(-6)}${Math.random().toString(16).slice(2, 5)}`;
  const ownerUsername = `owner_${suffix}`;
  const laboranUsername = `laboran_${suffix}`;
  fixture.usernames.push(ownerUsername, laboranUsername);

  const [ownerResult] = await pool.execute(
    `INSERT INTO pengguna (nama, username, password, peran)
     VALUES (?, ?, ?, 'dosen_asisten')`,
    ['Integration Owner', ownerUsername, 'unused-test-hash'],
  );
  ownerId = Number(ownerResult.insertId);

  const [laboranResult] = await pool.execute(
    `INSERT INTO pengguna (nama, username, password, peran)
     VALUES (?, ?, ?, 'laboran')`,
    ['Integration Laboran', laboranUsername, 'unused-test-hash'],
  );
  laboranId = Number(laboranResult.insertId);

  const [bahanResult] = await pool.execute(
    `INSERT INTO bahan
       (nama_bahan, kategori, satuan, batas_minimum, status_aktif, lokasi_simpan)
     VALUES (?, 'Bahan', 'liter', 0, TRUE, 'Rak Integrasi')`,
    [`Bahan Integrasi ${suffix}`],
  );
  const bahanId = Number(bahanResult.insertId);
  fixture.bahanIds.push(bahanId);

  const batchIds = [];
  for (const batch of batchStocks) {
    const [batchResult] = await pool.execute(
      `INSERT INTO batch_bahan
         (kode_batch, id_bahan, id_pengguna, jumlah_awal, stok_sisa, tanggal_masuk, tanggal_kedaluwarsa)
       VALUES (?, ?, ?, ?, ?, '2026-12-01', ?)`,
      [
        `INT-${suffix}-${batch.name}`.slice(0, 30),
        bahanId,
        laboranId,
        batch.stock,
        batch.stock,
        batch.expiry,
      ],
    );
    batchIds.push(Number(batchResult.insertId));
  }
  fixture.batchIds.push(...batchIds);

  const [pengajuanResult] = await pool.execute(
    `INSERT INTO pengajuan
       (id_pengaju, id_verifikator, mata_praktikum, tanggal_praktikum, tanggal_pengajuan, status)
     VALUES (?, ?, 'Integrasi FEFO', '2027-01-15', '2026-12-11', 'disetujui')`,
    [ownerId, laboranId],
  );
  const pengajuanId = Number(pengajuanResult.insertId);
  fixture.pengajuanIds.push(pengajuanId);

  const [detailResult] = await pool.execute(
    `INSERT INTO detail_pengajuan
       (id_pengajuan, id_bahan, jumlah_diminta, jumlah_disetujui)
     VALUES (?, ?, ?, ?)`,
    [pengajuanId, bahanId, approvedQuantity, approvedQuantity],
  );

  return {
    pengajuanId,
    detailId: Number(detailResult.insertId),
    bahanId,
    batchIds,
  };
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
});

afterAll(async () => {
  if (!pool) return;
  try {
    await cleanupFixture();
  } finally {
    await pool.end();
  }
});

describe('MySQL penyerahan integration', () => {
  it('returns one success and one 409 with two concurrent confirmations', async () => {
    const fixtureData = await createFixture({
      approvedQuantity: 3,
      batchStocks: [
        { name: 'SAFE', stock: 3, expiry: '2027-12-31' },
      ],
    });

    const results = await Promise.allSettled([
      confirmPenyerahan(fixtureData.pengajuanId, laboranId),
      confirmPenyerahan(fixtureData.pengajuanId, laboranId),
    ]);

    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const conflicts = results.filter(
      (result) =>
        result.status === 'rejected' &&
        result.reason?.statusCode === 409,
    );

    expect(fulfilled).toHaveLength(1);
    expect(conflicts).toHaveLength(1);

    const [pengajuanRows] = await pool.execute(
      'SELECT status FROM pengajuan WHERE id_pengajuan = ?',
      [fixtureData.pengajuanId],
    );
    const [penyerahanRows] = await pool.execute(
      'SELECT id_penyerahan FROM penyerahan WHERE id_pengajuan = ?',
      [fixtureData.pengajuanId],
    );
    const [mutationRows] = await pool.execute(
      `SELECT ms.id_mutasi, ms.jenis_mutasi, ms.sumber, ms.jumlah
       FROM mutasi_stok ms
       JOIN detail_penyerahan dp ON dp.id_detail_penyerahan = ms.id_detail_penyerahan
       JOIN penyerahan p ON p.id_penyerahan = dp.id_penyerahan
       WHERE p.id_pengajuan = ?`,
      [fixtureData.pengajuanId],
    );

    expect(pengajuanRows[0].status).toBe('diserahkan');
    expect(penyerahanRows).toHaveLength(1);
    expect(mutationRows).toHaveLength(1);
  });

  it('uses FEFO across expired, earliest, and undated batches', async () => {
    const fixtureData = await createFixture({
      approvedQuantity: 7,
      batchStocks: [
        { name: 'EXPIRED', stock: 10, expiry: '2020-01-01' },
        { name: 'EARLY', stock: 3, expiry: '2027-01-31' },
        { name: 'UNDATED', stock: 10, expiry: null },
      ],
    });

    const handover = await confirmPenyerahan(fixtureData.pengajuanId, laboranId);
    expect(handover.detail.map((item) => item.jumlah_diserahkan)).toEqual([3, 4]);
    expect(handover.detail.map((item) => item.id_batch)).toEqual([
      fixtureData.batchIds[1],
      fixtureData.batchIds[2],
    ]);

    const [stockRows] = await pool.execute(
      `SELECT id_batch, stok_sisa
       FROM batch_bahan
       WHERE id_batch IN (?, ?, ?)
       ORDER BY id_batch`,
      fixtureData.batchIds,
    );
    const stockById = new Map(stockRows.map((row) => [Number(row.id_batch), Number(row.stok_sisa)]));

    expect(stockById.get(fixtureData.batchIds[0])).toBe(10);
    expect(stockById.get(fixtureData.batchIds[1])).toBe(0);
    expect(stockById.get(fixtureData.batchIds[2])).toBe(6);

    const [mutationRows] = await pool.execute(
      `SELECT SUM(ms.jumlah) AS total_mutasi
       FROM mutasi_stok ms
       JOIN detail_penyerahan dp ON dp.id_detail_penyerahan = ms.id_detail_penyerahan
       JOIN penyerahan p ON p.id_penyerahan = dp.id_penyerahan
       WHERE p.id_pengajuan = ? AND ms.jenis_mutasi = 'keluar'`,
      [fixtureData.pengajuanId],
    );
    expect(Number(mutationRows[0].total_mutasi)).toBe(7);
  });

  it('rolls back all writes when a detail insert is rejected', async () => {
    const fixtureData = await createFixture({
      approvedQuantity: 2,
      batchStocks: [
        { name: 'ROLLBACK', stock: 5, expiry: '2027-12-31' },
      ],
    });

    fixture.triggerName = `reject_detail_${fixtureData.pengajuanId}`;
    await pool.query(
      `CREATE TRIGGER ${fixture.triggerName}
       BEFORE INSERT ON detail_penyerahan
       FOR EACH ROW
       SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'synthetic detail insert failure'`,
    );

    await expect(
      confirmPenyerahan(fixtureData.pengajuanId, laboranId),
    ).rejects.toBeTruthy();

    await pool.query(`DROP TRIGGER IF EXISTS ${fixture.triggerName}`);
    fixture.triggerName = null;

    const [pengajuanRows] = await pool.execute(
      'SELECT status FROM pengajuan WHERE id_pengajuan = ?',
      [fixtureData.pengajuanId],
    );
    const [penyerahanRows] = await pool.execute(
      'SELECT id_penyerahan FROM penyerahan WHERE id_pengajuan = ?',
      [fixtureData.pengajuanId],
    );
    const [batchRows] = await pool.execute(
      'SELECT stok_sisa FROM batch_bahan WHERE id_batch = ?',
      [fixtureData.batchIds[0]],
    );
    const [mutationRows] = await pool.execute(
      `SELECT id_mutasi FROM mutasi_stok ms
       WHERE ms.id_detail_penyerahan IS NOT NULL
         AND ms.id_detail_penyerahan IN (
           SELECT id_detail_penyerahan
           FROM detail_penyerahan
           WHERE id_detail_pengajuan = ?
         )`,
      [fixtureData.detailId],
    );

    expect(pengajuanRows[0].status).toBe('disetujui');
    expect(penyerahanRows).toHaveLength(0);
    expect(Number(batchRows[0].stok_sisa)).toBe(5);
    expect(mutationRows).toHaveLength(0);
  });
});
