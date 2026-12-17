/**
 * Router peran Kepala Lab (kepala_lab) terintegrasi penuh dengan Backend API (/api/v1).
 * Seluruh endpoint monitoring, riwayat mutasi, peringatan kedaluwarsa, dan ekspor PDF/Excel
 * diambil langsung dari Backend API tanpa logika duplikat di frontend.
 */

const express = require('express');
const router = express.Router();
const api = require('../services/apiClient');
const {
  mapLowStockItem,
  mapMaterial,
  parseSemesterLabel,
} = require('../services/mappers');
const {
  SUMBER_META,
  enrichMutations,
  fetchAllPages,
  formatQty,
  mapBatchMonitoring,
  mapExpiryWarningBatch,
  mapPenyesuaianItem,
} = require('../services/kepalaLabData');
const { requireRole, handleRouteError } = require('../middleware/auth');

const AVAILABLE_SEMESTERS = [
  'Ganjil 2026/2027',
  'Genap 2025/2026',
  'Ganjil 2025/2026',
];

router.use(requireRole('kepala_lab'));

router.get('/', (req, res) => res.redirect('/kepala-lab/peringatan-stok'));

/** Membantu membangun peta bahan dan batch untuk enrichment tampilan */
function buildLookupMaps(bahanList = [], batchList = []) {
  const bahanById = new Map();
  bahanList.forEach((b) => {
    if (b && b.id_bahan !== undefined) {
      bahanById.set(Number(b.id_bahan), b);
    }
  });

  const batchById = new Map();
  batchList.forEach((bt) => {
    if (bt && bt.id_batch !== undefined) {
      batchById.set(Number(bt.id_batch), bt);
    }
  });

  return { bahanById, batchById };
}

/** Membantu membaca metadata paginasi dari respons Backend API (`meta: { page, limit, total }`) */
function buildPagination(resp, fallbackPage = 1, fallbackLimit = 25, fallbackCount = 0) {
  const meta = (resp && resp.meta) || {};
  const page = Math.max(1, Number(meta.page) || fallbackPage);
  const limit = Math.max(1, Number(meta.limit) || fallbackLimit);
  const total =
    meta.total !== undefined && meta.total !== null ? Number(meta.total) : fallbackCount;
  const total_pages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, total_pages };
}

/** Normalisasi dan validasi parameter filter riwayat mutasi */
function parseMutationQuery(query = {}) {
  const idBahanNum = Number(query.id_bahan) > 0 ? Number(query.id_bahan) : null;
  const jenisMutasi = ['masuk', 'keluar'].includes(query.jenis_mutasi) ? query.jenis_mutasi : '';
  const sumber = ['batch_baru', 'penyerahan', 'pengembalian', 'penyesuaian'].includes(query.sumber)
    ? query.sumber
    : '';
  let tanggalDari = /^\d{4}-\d{2}-\d{2}$/.test(String(query.tanggal_dari || ''))
    ? String(query.tanggal_dari)
    : '';
  let tanggalSampai = /^\d{4}-\d{2}-\d{2}$/.test(String(query.tanggal_sampai || ''))
    ? String(query.tanggal_sampai)
    : '';
  const q = String(query.q || '').trim();
  const page = Math.max(1, Number(query.page) || 1);

  let dateRangeWarning = null;
  if (tanggalDari && tanggalSampai && tanggalDari > tanggalSampai) {
    dateRangeWarning = 'Tanggal mulai tidak boleh melebihi tanggal akhir. Filter tanggal diabaikan.';
    tanggalDari = '';
    tanggalSampai = '';
  }

  return {
    idBahanNum,
    jenisMutasi,
    sumber,
    tanggalDari,
    tanggalSampai,
    q,
    page,
    dateRangeWarning,
    apiFilter: {
      id_bahan: idBahanNum || undefined,
      jenis_mutasi: jenisMutasi || undefined,
      sumber: sumber || undefined,
      tanggal_dari: tanggalDari || undefined,
      tanggal_sampai: tanggalSampai || undefined,
      q: q || undefined,
    },
    uiFilters: {
      id_bahan: idBahanNum ? String(idBahanNum) : '',
      jenis_mutasi: jenisMutasi,
      sumber,
      tanggal_dari: tanggalDari,
      tanggal_sampai: tanggalSampai,
      q,
    },
  };
}

/** 1. Peringatan Stok Menipis (+ Peringatan Kedaluwarsa & Mutasi Terbaru langsung dari Backend API) */
router.get('/peringatan-stok', async (req, res) => {
  try {
    const token = req.session.token;
    const [lowResp, expiryResp, bahanRaw, mutasiResp] = await Promise.all([
      api.getPeringatanStokMenipis(token),
      api.getPeringatanKedaluwarsa(token),
      fetchAllPages((p) => api.getBahan(token, { page: p, limit: 100 })),
      api.getMutasi(token, { page: 1, limit: 8 }),
    ]);

    const { bahanById } = buildLookupMaps(bahanRaw, []);

    const lowStockItems = (Array.isArray(lowResp.data) ? lowResp.data : []).map((it) => {
      const mapped = mapLowStockItem(it);
      const master = bahanById.get(Number(mapped.id));
      return {
        ...mapped,
        lokasi: (master && master.lokasi_simpan) || '-',
        kategori: master && master.kategori === 'alat' ? 'Alat' : 'Bahan',
      };
    });

    const expiryData = (expiryResp && expiryResp.data) || {};
    const expiredBatches = (expiryData.sudah_kedaluwarsa || []).map((b) =>
      mapExpiryWarningBatch(b, 'sudah_kedaluwarsa', bahanById)
    );
    const nearExpiryBatches = (expiryData.mendekati || []).map((b) =>
      mapExpiryWarningBatch(b, 'mendekati', bahanById)
    );
    const expiryAlertBatches = [...expiredBatches, ...nearExpiryBatches];

    const mutasiRaw = Array.isArray(mutasiResp && mutasiResp.data) ? mutasiResp.data : [];
    const recentMutations = enrichMutations(mutasiRaw, [], bahanRaw, []);

    const activeBahanCount = bahanRaw.filter((b) => Boolean(b.status_aktif)).length;

    return res.render('kepala-lab/peringatan-stok', {
      layout: 'layouts/dashboard',
      title: 'Peringatan Stok Menipis',
      activePage: 'peringatan-stok',
      notifDefaultOpen: false,
      lowStockItems,
      expiryAlertBatches,
      recentMutations,
      kpi: {
        activeBahanCount,
        lowStockCount: lowStockItems.length,
        nearExpiryCount: nearExpiryBatches.length,
        expiredCount: expiredBatches.length,
      },
      formatQty,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/login');
  }
});

/** 2. Monitoring Stok Bahan & Batch (Read-Only) */
router.get('/stok-batch', async (req, res) => {
  try {
    const token = req.session.token;
    const q = String(req.query.q || '').trim();
    const kategori = ['bahan', 'alat'].includes(req.query.kategori) ? req.query.kategori : '';
    const statusKedaluwarsa = [
      'sudah_kedaluwarsa',
      'mendekati',
      'aman',
      'tanpa_kedaluwarsa',
    ].includes(req.query.status_kedaluwarsa)
      ? req.query.status_kedaluwarsa
      : '';
    const idBahanNum = Number(req.query.id_bahan) > 0 ? Number(req.query.id_bahan) : null;

    const [bahanRaw, batchRaw] = await Promise.all([
      fetchAllPages((p) => api.getBahan(token, { page: p, limit: 100 })),
      fetchAllPages((p) =>
        api.getBatches(token, {
          id_bahan: idBahanNum || undefined,
          status_kedaluwarsa: statusKedaluwarsa || undefined,
          page: p,
          limit: 100,
        })
      ),
    ]);

    const { bahanById } = buildLookupMaps(bahanRaw, batchRaw);
    const allMaterials = bahanRaw.map(mapMaterial);
    const qLower = q.toLowerCase();

    const materials = allMaterials.filter((m) => {
      if (idBahanNum && Number(m.id) !== idBahanNum) return false;
      if (kategori && m.kategoriSlug !== kategori) return false;
      if (qLower) {
        const hay = `${m.nama} ${m.lokasi} ${m.satuan}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    const allBatches = batchRaw.map((b) => mapBatchMonitoring(b, bahanById));
    const batches = allBatches.filter((bt) => {
      if (kategori && String(bt.kategori).toLowerCase() !== kategori) return false;
      if (qLower) {
        const hay = `${bt.kodeBatch} ${bt.namaBahan} ${bt.lokasi}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    const activeMaterialsCount = allMaterials.filter((m) => m.aktif).length;
    const activeBatchesCount = allBatches.filter((b) => b.stokSisa > 0).length;
    const nearExpiryCount = allBatches.filter(
      (b) => b.stokSisa > 0 && b.statusApi === 'mendekati'
    ).length;
    const expiredCount = allBatches.filter(
      (b) => b.stokSisa > 0 && b.statusApi === 'sudah_kedaluwarsa'
    ).length;

    return res.render('kepala-lab/stok-batch', {
      layout: 'layouts/dashboard',
      title: 'Monitoring Stok & Batch',
      activePage: 'stok-batch',
      materialOptions: allMaterials,
      materials,
      batches,
      filters: {
        q,
        kategori,
        status_kedaluwarsa: statusKedaluwarsa,
        id_bahan: idBahanNum ? String(idBahanNum) : '',
      },
      kpi: {
        activeMaterialsCount,
        activeBatchesCount,
        nearExpiryCount,
        expiredCount,
      },
      formatQty,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/kepala-lab/peringatan-stok');
  }
});

/** 3. Riwayat Mutasi & Penyesuaian Stok (Audit Log terhubung langsung ke Backend /api/v1/mutasi) */
router.get('/riwayat-mutasi', async (req, res) => {
  try {
    const token = req.session.token;
    const parsed = parseMutationQuery(req.query);
    const perPage = 25;

    if (parsed.dateRangeWarning && !res.locals.flash) {
      res.locals.flash = { type: 'error', message: parsed.dateRangeWarning, dismissible: true };
    }

    const [mutasiResp, penyesuaianRaw, bahanRaw, batchRaw] = await Promise.all([
      api.getMutasi(token, { ...parsed.apiFilter, page: parsed.page, limit: perPage }),
      fetchAllPages((p) => api.getPenyesuaianStok(token, { page: p, limit: 100 })),
      fetchAllPages((p) => api.getBahan(token, { page: p, limit: 100 })),
      fetchAllPages((p) => api.getBatches(token, { page: p, limit: 100 })),
    ]);

    const { batchById } = buildLookupMaps(bahanRaw, batchRaw);
    const mutasiRaw = Array.isArray(mutasiResp && mutasiResp.data) ? mutasiResp.data : [];
    const pagination = buildPagination(mutasiResp, parsed.page, perPage, mutasiRaw.length);

    const mutations = enrichMutations(mutasiRaw, penyesuaianRaw, bahanRaw, batchRaw);

    // Filter rincian penyesuaian stok agar sinkron dengan filter aktif
    let adjustments = penyesuaianRaw.map((p) => mapPenyesuaianItem(p, batchById));
    adjustments = adjustments.filter((a) => {
      if (parsed.idBahanNum && Number(a.idBahan) !== parsed.idBahanNum) return false;
      if (parsed.jenisMutasi && a.jenisNorm !== parsed.jenisMutasi) return false;
      if (parsed.sumber && parsed.sumber !== 'penyesuaian') return false;
      const datePart = a.waktuKelola ? String(a.waktuKelola).slice(0, 10) : '';
      if (parsed.tanggalDari && datePart && datePart < parsed.tanggalDari) return false;
      if (parsed.tanggalSampai && datePart && datePart > parsed.tanggalSampai) return false;
      if (parsed.q) {
        const qLower = parsed.q.toLowerCase();
        const hay = `${a.namaBahan} ${a.kodeBatch} ${a.alasan} ${a.petugasNama} ${a.petugasUsername}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    const masukCount = mutations.filter((m) => m.jenisMutasi === 'masuk').length;
    const keluarCount = mutations.filter((m) => m.jenisMutasi === 'keluar').length;

    return res.render('kepala-lab/riwayat-mutasi', {
      layout: 'layouts/dashboard',
      title: 'Riwayat Mutasi & Penyesuaian Stok',
      activePage: 'riwayat-mutasi',
      bahanOptions: bahanRaw.map(mapMaterial),
      mutations,
      adjustments,
      pagination,
      filters: parsed.uiFilters,
      sumberMeta: SUMBER_META,
      kpi: {
        totalTransaksi: pagination.total,
        masukCount,
        keluarCount,
        penyesuaianCount: adjustments.length,
      },
      formatQty,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/kepala-lab/peringatan-stok');
  }
});

/** Unduh Ekspor PDF Riwayat Mutasi langsung dari Backend API (/api/v1/mutasi/export) */
router.get('/riwayat-mutasi/ekspor', async (req, res) => {
  try {
    const parsed = parseMutationQuery(req.query);
    const fileResp = await api.exportMutasi(req.session.token, parsed.apiFilter);

    const contentType = fileResp.headers.get('content-type') || 'application/pdf';
    const disposition =
      fileResp.headers.get('content-disposition') ||
      'attachment; filename="riwayat-mutasi-logistiklab.pdf"';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', disposition);
    return res.send(fileResp.buffer);
  } catch (err) {
    return handleRouteError(req, res, err, '/kepala-lab/riwayat-mutasi');
  }
});

/** 4. Laporan Mutasi per Semester (+ Rincian Sumber & Transaksi Semester dari Backend API) */
router.get('/laporan-mutasi', async (req, res) => {
  const parsed = parseSemesterLabel(req.query.semester || AVAILABLE_SEMESTERS[0]);
  try {
    const token = req.session.token;
    const resp = await api.getLaporanMutasi(token, {
      tahun_ajaran: parsed.tahun_ajaran,
      semester: parsed.semester,
    });
    const periode = (resp.data && resp.data.periode) || null;
    const items = (resp.data && resp.data.item) || [];

    const [mutasiRaw, bahanRaw] = await Promise.all([
      periode
        ? fetchAllPages((p) =>
            api.getMutasi(token, {
              tanggal_dari: periode.tanggal_mulai,
              tanggal_sampai: periode.tanggal_selesai,
              page: p,
              limit: 100,
            })
          )
        : Promise.resolve([]),
      fetchAllPages((p) => api.getBahan(token, { page: p, limit: 100 })),
    ]);

    const rows = items.map((it, idx) => ({
      no: idx + 1,
      idBahan: it.id_bahan,
      namaBahan: it.nama_bahan,
      satuan: it.satuan,
      stokAwal: Number(it.stok_awal ?? 0),
      masuk: Number(it.total_masuk ?? 0),
      keluar: Number(it.total_keluar ?? 0),
      stokAkhir: Number(it.stok_akhir ?? 0),
      rincianMasuk: it.rincian_masuk || { batch_baru: 0, pengembalian: 0, penyesuaian: 0 },
      rincianKeluar: it.rincian_keluar || { penyerahan: 0, penyesuaian: 0 },
    }));

    const semesterMutations = enrichMutations(mutasiRaw, [], bahanRaw, []);
    const totalMasukTrx = semesterMutations.filter((m) => m.jenisMutasi === 'masuk').length;
    const totalKeluarTrx = semesterMutations.filter((m) => m.jenisMutasi === 'keluar').length;
    const totalPenyesuaianTrx = semesterMutations.filter((m) => m.sumber === 'penyesuaian').length;

    return res.render('kepala-lab/laporan-mutasi', {
      layout: 'layouts/dashboard',
      title: 'Laporan Mutasi per Semester',
      activePage: 'laporan-mutasi',
      pageScript: '/js/kepala-lab.js',
      semesters: AVAILABLE_SEMESTERS,
      selectedSemester: parsed.label,
      periode,
      rows,
      semesterMutations,
      summary: {
        totalBahan: rows.length,
        totalTransaksi: semesterMutations.length,
        totalMasukTrx,
        totalKeluarTrx,
        totalPenyesuaianTrx,
      },
      formatQty,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/kepala-lab/peringatan-stok');
  }
});

/** Unduh Ekspor Laporan PDF maupun Excel (.xlsx) langsung dari Backend API (/api/v1/laporan/mutasi/export) */
router.get('/laporan-mutasi/ekspor', async (req, res) => {
  const parsed = parseSemesterLabel(req.query.semester || AVAILABLE_SEMESTERS[0]);
  const reqFormat = String(req.query.format || 'excel').toLowerCase();
  const apiFormat = reqFormat === 'pdf' ? 'pdf' : 'xlsx';
  const safeSem = `${parsed.tahun_ajaran.replace('/', '-')}-${parsed.semester}`;

  try {
    const fileResp = await api.exportLaporanMutasi(req.session.token, {
      tahun_ajaran: parsed.tahun_ajaran,
      semester: parsed.semester,
      format: apiFormat,
    });

    const contentType =
      fileResp.headers.get('content-type') ||
      (apiFormat === 'pdf'
        ? 'application/pdf'
        : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const disposition =
      fileResp.headers.get('content-disposition') ||
      `attachment; filename="laporan-mutasi-${safeSem}.${apiFormat}"`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', disposition);
    return res.send(fileResp.buffer);
  } catch (err) {
    return handleRouteError(
      req,
      res,
      err,
      `/kepala-lab/laporan-mutasi?semester=${encodeURIComponent(parsed.label)}`
    );
  }
});

module.exports = router;
