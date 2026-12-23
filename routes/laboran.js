/**
 * Router peran Laboran terintegrasi dengan Backend API (/api/v1).
 */

const express = require('express');
const router = express.Router();
const api = require('../services/apiClient');
const {
  mapMaterial,
  mapBatch,
  mapRequest,
  uiStatusToApi,
  extractFieldErrors,
  formatDateTimeID,
} = require('../services/mappers');
const { requireRole, handleRouteError } = require('../middleware/auth');

router.use(requireRole('laboran'));

router.get('/', (req, res) => res.redirect('/laboran/bahan'));

function todayUtc() {
  return new Date().toISOString().slice(0, 10);
}

const EXPIRY_ACTION_CONFIG = {
  expired: {
    status: 'sudah_kedaluwarsa',
    reason: 'Kedaluwarsa',
  },
  near: {
    status: 'mendekati',
    reason: 'Mendekati kedaluwarsa',
  },
};

// --- 1a & 1b. Data Master Bahan ---
router.get('/bahan', async (req, res) => {
  try {
    const resp = await api.getBahan(req.session.token, { limit: 100 });
    const materials = Array.isArray(resp.data) ? resp.data.map(mapMaterial) : [];
    return res.render('laboran/master-bahan', {
      layout: 'layouts/dashboard',
      title: 'Data Master Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      materials,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/login');
  }
});

router.get('/bahan/tambah', (req, res) => {
  return res.render('laboran/master-bahan-form', {
    layout: 'layouts/dashboard',
    title: 'Tambah / Ubah Bahan',
    activePage: 'master-bahan',
    pageScript: '/js/laboran.js',
    mode: 'create',
    materialId: null,
    values: { kategori: 'Bahan', aktif: true },
    errors: {},
  });
});

router.post('/bahan', async (req, res) => {
  const token = req.session.token;
  const nama = String(req.body.nama || '').trim();
  const kategori = String(req.body.kategori || 'Bahan').trim();
  const satuan = String(req.body.satuan || '').trim();
  const batasMin = req.body.batas_min;
  const lokasi = String(req.body.lokasi || '').trim();
  const aktif = Boolean(req.body.aktif);

  const errors = {};
  if (!nama) errors.nama = 'Nama bahan wajib diisi';
  if (!satuan) errors.satuan = 'Satuan wajib diisi';
  if (batasMin === '' || Number(batasMin) < 0) errors.batas_min = 'Batas minimum wajib diisi';
  if (!lokasi) errors.lokasi = 'Lokasi simpan wajib diisi';

  if (Object.keys(errors).length > 0) {
    return res.status(422).render('laboran/master-bahan-form', {
      layout: 'layouts/dashboard',
      title: 'Tambah / Ubah Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      mode: 'create',
      materialId: null,
      values: { nama, kategori, satuan, batas_min: batasMin, lokasi, aktif },
      errors,
    });
  }

  try {
    const resp = await api.createBahan(token, {
      nama_bahan: nama,
      kategori: kategori.toLowerCase(),
      satuan,
      batas_minimum: Number(batasMin),
      lokasi_simpan: lokasi,
    });
    if (!aktif && resp.data && resp.data.id_bahan) {
      await api.toggleBahanStatus(token, resp.data.id_bahan, false);
    }

    req.session.flash = {
      type: 'success',
      message: `Bahan "${nama}" berhasil ditambahkan.`,
      dismissible: true,
    };
    return res.redirect('/laboran/bahan');
  } catch (err) {
    if (err.status === 401) return handleRouteError(req, res, err, '/login');
    const apiErrors = extractFieldErrors(err, {
      nama_bahan: 'nama',
      batas_minimum: 'batas_min',
      lokasi_simpan: 'lokasi',
    });
    if (Object.keys(apiErrors).length === 0) apiErrors.nama = err.message;
    return res.status(err.status || 422).render('laboran/master-bahan-form', {
      layout: 'layouts/dashboard',
      title: 'Tambah / Ubah Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      mode: 'create',
      materialId: null,
      values: { nama, kategori, satuan, batas_min: batasMin, lokasi, aktif },
      errors: apiErrors,
    });
  }
});

router.get('/bahan/:id/ubah', async (req, res) => {
  try {
    const resp = await api.getBahanById(req.session.token, req.params.id);
    const mat = mapMaterial(resp.data);
    return res.render('laboran/master-bahan-form', {
      layout: 'layouts/dashboard',
      title: 'Tambah / Ubah Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      mode: 'edit',
      materialId: mat.id,
      values: {
        nama: mat.nama,
        kategori: mat.kategori,
        satuan: mat.satuan,
        batas_min: mat.batasMin,
        lokasi: mat.lokasi,
        aktif: mat.aktif,
      },
      errors: {},
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

router.post('/bahan/:id/ubah', async (req, res) => {
  const token = req.session.token;
  const nama = String(req.body.nama || '').trim();
  const kategori = String(req.body.kategori || 'Bahan').trim();
  const satuan = String(req.body.satuan || '').trim();
  const batasMin = req.body.batas_min;
  const lokasi = String(req.body.lokasi || '').trim();
  const aktif = Boolean(req.body.aktif);

  const errors = {};
  if (!nama) errors.nama = 'Nama bahan wajib diisi';
  if (!satuan) errors.satuan = 'Satuan wajib diisi';
  if (batasMin === '' || Number(batasMin) < 0) errors.batas_min = 'Batas minimum wajib diisi';
  if (!lokasi) errors.lokasi = 'Lokasi simpan wajib diisi';

  if (Object.keys(errors).length > 0) {
    return res.status(422).render('laboran/master-bahan-form', {
      layout: 'layouts/dashboard',
      title: 'Tambah / Ubah Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      mode: 'edit',
      materialId: req.params.id,
      values: { nama, kategori, satuan, batas_min: batasMin, lokasi, aktif },
      errors,
    });
  }

  try {
    const updatedResp = await api.updateBahan(token, req.params.id, {
      nama_bahan: nama,
      kategori: kategori.toLowerCase(),
      satuan,
      batas_minimum: Number(batasMin),
      lokasi_simpan: lokasi,
    });
    if (updatedResp.data && Boolean(updatedResp.data.status_aktif) !== aktif) {
      await api.toggleBahanStatus(token, req.params.id, aktif);
    }

    req.session.flash = {
      type: 'success',
      message: `Perubahan bahan "${nama}" berhasil disimpan.`,
      dismissible: true,
    };
    return res.redirect('/laboran/bahan');
  } catch (err) {
    if (err.status === 401) return handleRouteError(req, res, err, '/login');
    const apiErrors = extractFieldErrors(err, {
      nama_bahan: 'nama',
      batas_minimum: 'batas_min',
      lokasi_simpan: 'lokasi',
    });
    if (Object.keys(apiErrors).length === 0) apiErrors.satuan = err.message;
    return res.status(err.status || 422).render('laboran/master-bahan-form', {
      layout: 'layouts/dashboard',
      title: 'Tambah / Ubah Bahan',
      activePage: 'master-bahan',
      pageScript: '/js/laboran.js',
      mode: 'edit',
      materialId: req.params.id,
      values: { nama, kategori, satuan, batas_min: batasMin, lokasi, aktif },
      errors: apiErrors,
    });
  }
});

router.post('/bahan/:id/toggle', async (req, res) => {
  try {
    const token = req.session.token;
    const current = await api.getBahanById(token, req.params.id);
    const nextStatus = !current.data.status_aktif;
    const updated = await api.toggleBahanStatus(token, req.params.id, nextStatus);
    req.session.flash = {
      type: 'success',
      message: `Status "${updated.data.nama_bahan}" diubah menjadi ${updated.data.status_aktif ? 'Aktif' : 'Nonaktif'}.`,
      dismissible: true,
    };
    return res.redirect('/laboran/bahan');
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

// --- 2. Stok Masuk (Batch Baru) ---
router.get('/stok-masuk', async (req, res) => {
  try {
    const token = req.session.token;
    const [matResp, batchResp] = await Promise.all([
      api.getBahan(token, { status_aktif: 'true', limit: 100 }),
      api.getBatches(token, { limit: 20 }),
    ]);
    const materials = Array.isArray(matResp.data) ? matResp.data.map(mapMaterial) : [];
    const recentBatches = Array.isArray(batchResp.data)
      ? batchResp.data.map(mapBatch).sort((a, b) => b.id - a.id).slice(0, 10)
      : [];

    return res.render('laboran/stok-masuk', {
      layout: 'layouts/dashboard',
      title: 'Stok Masuk (Batch Baru)',
      activePage: 'stok-masuk',
      pageScript: '/js/laboran.js',
      materials,
      recentBatches,
      referenceDate: todayUtc(),
      values: {},
      errors: {},
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

router.post('/stok-masuk', async (req, res) => {
  const token = req.session.token;
  const isManual = req.body.material_id === '__manual__';
  let materialId = isManual ? 0 : Number(req.body.material_id);
  const jumlahMasuk = Number(req.body.jumlah_masuk || 0);
  const tglMasuk = String(req.body.tgl_masuk || todayUtc());
  const tglKedaluwarsa = String(req.body.tgl_kedaluwarsa || '').trim() || null;

  const namaManual = String(req.body.nama_bahan_manual || '').trim();
  const kategoriManual = String(req.body.kategori_manual || 'Bahan').trim();
  const satuanManual = String(req.body.satuan_manual || '').trim();
  const batasMinManual = req.body.batas_min_manual;
  const lokasiManual = String(req.body.lokasi_manual || '').trim();

  const errors = {};
  if (!jumlahMasuk || jumlahMasuk <= 0) {
    errors.jumlah_masuk = 'Jumlah masuk harus lebih dari 0';
  }
  if (isManual) {
    if (!namaManual) errors.nama_bahan_manual = 'Nama bahan wajib diisi';
    if (!satuanManual) errors.satuan_manual = 'Satuan wajib diisi';
    if (batasMinManual === '' || batasMinManual === undefined || Number(batasMinManual) < 0) {
      errors.batas_min_manual = 'Batas minimum minimal 0';
    }
    if (!lokasiManual) errors.lokasi_manual = 'Lokasi simpan wajib diisi';
  } else if (!materialId) {
    errors.jumlah_masuk = 'Pilih bahan terlebih dahulu';
  }

  if (Object.keys(errors).length > 0) {
    try {
      const [matResp, batchResp] = await Promise.all([
        api.getBahan(token, { status_aktif: 'true', limit: 100 }),
        api.getBatches(token, { limit: 20 }),
      ]);
      return res.status(422).render('laboran/stok-masuk', {
        layout: 'layouts/dashboard',
        title: 'Stok Masuk (Batch Baru)',
        activePage: 'stok-masuk',
        pageScript: '/js/laboran.js',
        materials: matResp.data.map(mapMaterial),
        recentBatches: batchResp.data.map(mapBatch).sort((a, b) => b.id - a.id).slice(0, 10),
        referenceDate: todayUtc(),
        values: req.body,
        errors,
      });
    } catch (err) {
      return handleRouteError(req, res, err, '/laboran/stok-masuk');
    }
  }

  try {
    if (isManual) {
      const createdMat = await api.createBahan(token, {
        nama_bahan: namaManual,
        kategori: kategoriManual.toLowerCase(),
        satuan: satuanManual,
        batas_minimum: Number(batasMinManual),
        lokasi_simpan: lokasiManual,
      });
      materialId = createdMat.data.id_bahan;
    }

    const resp = await api.createBatch(token, {
      id_bahan: materialId,
      jumlah_awal: jumlahMasuk,
      tanggal_masuk: tglMasuk,
      tanggal_kedaluwarsa: tglKedaluwarsa,
    });
    const batch = mapBatch(resp.data);
    req.session.flash = {
      type: 'success',
      message: isManual
        ? `Bahan baru "${batch.namaBahan}" dan stok masuk (+${batch.jumlahAwal} ${batch.satuan}, Kode ${batch.kodeBatch}) berhasil disimpan.`
        : `Stok masuk ${batch.namaBahan} (+${batch.jumlahAwal} ${batch.satuan}, Kode ${batch.kodeBatch}) berhasil disimpan.`,
      dismissible: true,
    };
    return res.redirect('/laboran/stok-masuk');
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/stok-masuk');
  }
});

// --- 3a, 3b, 3c. Verifikasi Pengajuan ---
router.get('/verifikasi', async (req, res) => {
  try {
    const resp = await api.getPengajuan(req.session.token, { status: 'diajukan', limit: 100 });
    const requests = Array.isArray(resp.data) ? resp.data.map(mapRequest) : [];
    return res.render('laboran/verifikasi-list', {
      layout: 'layouts/dashboard',
      title: 'Verifikasi Pengajuan',
      activePage: 'verifikasi',
      requests,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

function buildStockMap(materials) {
  const map = {};
  materials.forEach((m) => {
    map[m.id] = m.stokTersedia;
  });
  return map;
}

router.get('/verifikasi/:id', async (req, res) => {
  try {
    const token = req.session.token;
    const [reqResp, matResp] = await Promise.all([
      api.getPengajuanById(token, req.params.id),
      api.getBahan(token, { limit: 100 }),
    ]);
    const requestItem = mapRequest(reqResp.data);
    const materials = Array.isArray(matResp.data) ? matResp.data.map(mapMaterial) : [];

    return res.render('laboran/verifikasi-detail', {
      layout: 'layouts/dashboard',
      title: `Verifikasi Pengajuan #${requestItem.id}`,
      activePage: 'verifikasi',
      pageScript: '/js/laboran.js',
      requestItem,
      stockByMaterial: buildStockMap(materials),
      showDetailTable: req.query.detail === '1',
      selectedStatus: requestItem.status === 'Diajukan' ? null : requestItem.status,
      keteranganValue: requestItem.keterangan || '',
      errors: {},
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/verifikasi');
  }
});

router.post('/verifikasi/:id', async (req, res) => {
  const token = req.session.token;
  const statusVerifUi = String(req.body.status_verifikasi || 'Disetujui');
  const statusApi = uiStatusToApi(statusVerifUi);
  const keterangan = String(req.body.keterangan || '').trim();
  const approvedValues = req.body.approved || {};

  let requestItem;
  let materials = [];
  try {
    const [reqResp, matResp] = await Promise.all([
      api.getPengajuanById(token, req.params.id),
      api.getBahan(token, { limit: 100 }),
    ]);
    requestItem = mapRequest(reqResp.data);
    materials = Array.isArray(matResp.data) ? matResp.data.map(mapMaterial) : [];
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/verifikasi');
  }

  if ((statusVerifUi === 'Disetujui Sebagian' || statusVerifUi === 'Ditolak') && !keterangan) {
    return res.status(422).render('laboran/verifikasi-detail', {
      layout: 'layouts/dashboard',
      title: `Verifikasi Pengajuan #${requestItem.id}`,
      activePage: 'verifikasi',
      pageScript: '/js/laboran.js',
      requestItem,
      stockByMaterial: buildStockMap(materials),
      showDetailTable: false,
      selectedStatus: statusVerifUi,
      keteranganValue: keterangan,
      errors: { keterangan: 'Keterangan wajib diisi untuk Disetujui Sebagian dan Ditolak' },
    });
  }

  const detailPayload = requestItem.items.map((it, index) => {
    const rawQty = Array.isArray(approvedValues)
      ? approvedValues[index]
      : approvedValues[it.idDetail];
    let qty = Number(rawQty ?? it.jumlahDiminta);
    if (statusApi === 'ditolak') qty = 0;
    if (statusApi === 'disetujui') qty = it.jumlahDiminta;
    return {
      id_detail_pengajuan: it.idDetail,
      jumlah_disetujui: qty,
    };
  });

  try {
    const apiPayload = {
      status: statusApi,
      keterangan: keterangan || null,
      detail: detailPayload,
    };

    await api.verifyPengajuan(token, requestItem.id, apiPayload);

    req.session.flash = {
      type: 'success',
      message: `Verifikasi pengajuan #${requestItem.id} berhasil disimpan.`,
      dismissible: true,
    };
    return res.redirect(`/laboran/verifikasi/${requestItem.id}`);
  } catch (err) {
    if (err.status === 401) return handleRouteError(req, res, err, '/login');
    return res.status(err.status || 422).render('laboran/verifikasi-detail', {
      layout: 'layouts/dashboard',
      title: `Verifikasi Pengajuan #${requestItem.id}`,
      activePage: 'verifikasi',
      pageScript: '/js/laboran.js',
      requestItem,
      stockByMaterial: buildStockMap(materials),
      showDetailTable: false,
      selectedStatus: statusVerifUi,
      keteranganValue: keterangan,
      errors: { keterangan: err.message || 'Gagal menyimpan verifikasi.' },
    });
  }
});

// --- 4a, 4b, 4c. Penyerahan Bahan (FEFO) ---
router.get('/penyerahan', async (req, res) => {
  try {
    const token = req.session.token;
    const [r1, r2, history] = await Promise.all([
      api.getPengajuan(token, { status: 'disetujui', limit: 100 }),
      api.getPengajuan(token, { status: 'disetujui_sebagian', limit: 100 }),
      loadKnownHandovers(req),
    ]);
    const ready = [...(r1.data || []), ...(r2.data || [])]
      .map(mapRequest)
      .sort((a, b) => b.id - a.id);
    const deliveredHistory = history.filter((h) => h.isDelivered);

    return res.render('laboran/penyerahan-list', {
      layout: 'layouts/dashboard',
      title: 'Penyerahan Bahan (FEFO)',
      activePage: 'penyerahan',
      requests: ready,
      history: deliveredHistory,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

router.get('/penyerahan/:id', async (req, res) => {
  try {
    const token = req.session.token;
    const reqResp = await api.getPengajuanById(token, req.params.id);
    const requestItem = mapRequest(reqResp.data);

    // Jika sudah diserahkan, muat Bukti Penyerahan berdasarkan handoverId di query/session
    if (requestItem.statusApi === 'diserahkan') {
      const handoverId =
        Number(req.query.handoverId) ||
        (req.session.lastHandoverByPengajuan && req.session.lastHandoverByPengajuan[requestItem.id]);

      if (handoverId) {
        const [hoResp, batchResp] = await Promise.all([
          api.getPenyerahanById(token, handoverId),
          api.getBatches(token, { limit: 100 }),
        ]);
        const batchById = new Map((batchResp.data || []).map((b) => [b.id_batch, b]));
        const ho = hoResp.data;
        const handover = {
          id: ho.id_penyerahan,
          pengajuanId: ho.id_pengajuan,
          mataPraktikum: requestItem.mataPraktikum,
          waktuPenyerahan: formatDateTimeID(ho.waktu_penyerahan),
          status: 'Diserahkan',
          items: (ho.detail || []).map((d) => {
            const b = batchById.get(d.id_batch) || {};
            return {
              namaBahan: b.nama_bahan || '-',
              batchId: d.id_batch,
              kodeBatch: d.kode_batch || String(d.id_batch),
              tglKedaluwarsa: b.tanggal_kedaluwarsa || null,
              jumlahDiserahkan: d.jumlah_diserahkan,
              satuan: b.satuan || '-',
            };
          }),
        };

        return res.render('laboran/penyerahan-detail', {
          layout: 'layouts/dashboard',
          title: `Bukti Penyerahan #${handover.id}`,
          activePage: 'penyerahan',
          requestItem,
          handover,
          allocation: [],
          uniqueMaterialCount: 0,
        });
      }
      req.session.flash = {
        type: 'info',
        message: `Pengajuan #${requestItem.id} sudah berstatus Diserahkan.`,
        dismissible: true,
      };
      return res.redirect('/laboran/penyerahan');
    }

    const [planResp, batchResp] = await Promise.all([
      api.getRencanaPenyerahan(token, requestItem.id),
      api.getBatches(token, { limit: 100 }),
    ]);
    const batchById = new Map((batchResp.data || []).map((b) => [b.id_batch, b]));
    const allocation = [];
    const planItems = (planResp.data && planResp.data.item) || [];

    planItems.forEach((item) => {
      (item.alokasi || []).forEach((al) => {
        const b = batchById.get(al.id_batch) || {};
        allocation.push({
          materialId: item.bahan.id_bahan,
          namaBahan: item.bahan.nama_bahan,
          jumlahDisetujui: item.jumlah_disetujui,
          batchId: al.id_batch,
          kodeBatch: al.kode_batch || String(al.id_batch),
          tglKedaluwarsa: al.tanggal_kedaluwarsa,
          stokSisaBatch: b.stok_sisa !== undefined ? b.stok_sisa : al.jumlah_ambil,
          jumlahDiserahkan: al.jumlah_ambil,
          satuan: item.bahan.satuan,
        });
      });
    });

    const uniqueMaterialCount = new Set(allocation.map((a) => a.materialId)).size;
    return res.render('laboran/penyerahan-detail', {
      layout: 'layouts/dashboard',
      title: `Penyerahan Pengajuan #${requestItem.id}`,
      activePage: 'penyerahan',
      requestItem,
      handover: null,
      allocation,
      uniqueMaterialCount,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/penyerahan');
  }
});

router.post('/penyerahan/:id', async (req, res) => {
  try {
    const token = req.session.token;
    const resp = await api.confirmPenyerahan(token, req.params.id);
    const ho = resp.data;

    req.session.lastHandoverByPengajuan = req.session.lastHandoverByPengajuan || {};
    req.session.lastHandoverByPengajuan[ho.id_pengajuan] = ho.id_penyerahan;

    req.session.recentHandoverIds = req.session.recentHandoverIds || [];
    if (!req.session.recentHandoverIds.includes(ho.id_penyerahan)) {
      req.session.recentHandoverIds.unshift(ho.id_penyerahan);
    }

    req.session.flash = {
      type: 'success',
      message: `Penyerahan pengajuan #${ho.id_pengajuan} berhasil dikonfirmasi. Stok telah dipotong.`,
      dismissible: true,
    };
    return res.redirect(`/laboran/penyerahan/${ho.id_pengajuan}?handoverId=${ho.id_penyerahan}`);
  } catch (err) {
    return handleRouteError(req, res, err, `/laboran/penyerahan/${req.params.id}`);
  }
});

// --- 5. Pengembalian Bahan ---
async function loadKnownHandovers(req) {
  const token = req.session.token;
  const [batchResp, pengajuanResp] = await Promise.all([
    api.getBatches(token, { limit: 100 }),
    api.getPengajuan(token, { status: 'diserahkan', limit: 100 }),
  ]);
  const batchById = new Map((batchResp.data || []).map((b) => [b.id_batch, b]));
  const pengajuanById = new Map((pengajuanResp.data || []).map((p) => [p.id_pengajuan, p]));

  const candidateIds = new Set(req.session.recentHandoverIds || []);
  for (let id = 1; id <= 20; id += 1) {
    candidateIds.add(id);
  }

  const handovers = [];
  let consecutiveMiss = 0;
  const sortedIds = Array.from(candidateIds).sort((a, b) => a - b);

  for (const id of sortedIds) {
    try {
      const hoResp = await api.getPenyerahanById(token, id);
      consecutiveMiss = 0;
      const ho = hoResp.data;
      const pj = pengajuanById.get(ho.id_pengajuan);
      handovers.push({
        id: ho.id_penyerahan,
        pengajuanId: ho.id_pengajuan,
        mataPraktikum: pj ? pj.mata_praktikum : `Pengajuan #${ho.id_pengajuan}`,
        waktuPenyerahan: formatDateTimeID(ho.waktu_penyerahan),
        isDelivered: Boolean(pj),
        items: (ho.detail || []).map((d) => {
          const b = batchById.get(d.id_batch) || {};
          return {
            idDetailPenyerahan: d.id_detail_penyerahan,
            batchId: d.id_batch,
            kodeBatch: d.kode_batch || String(d.id_batch),
            namaBahan: b.nama_bahan || '-',
            satuan: b.satuan || '-',
            jumlahDiserahkan: Number(d.jumlah_diserahkan ?? 0),
          };
        }),
      });
    } catch (err) {
      if (err.status === 404) {
        consecutiveMiss += 1;
        if (consecutiveMiss >= 3 && id > 5) break;
      } else {
        throw err;
      }
    }
  }

  return handovers.sort((a, b) => b.id - a.id);
}

router.get('/pengembalian', async (req, res) => {
  try {
    const handovers = await loadKnownHandovers(req);
    const selectedId = Number(req.query.penyerahanId || (handovers[0] && handovers[0].id));
    const selectedHandover = handovers.find((h) => h.id === selectedId) || handovers[0] || null;
    const returnResults = req.session.returnResults || [];
    if (req.session.returnResults) delete req.session.returnResults;

    return res.render('laboran/pengembalian', {
      layout: 'layouts/dashboard',
      title: 'Pengembalian Bahan',
      activePage: 'pengembalian',
      pageScript: '/js/laboran.js',
      handovers,
      selectedHandover,
      returnResults,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

router.post('/pengembalian', async (req, res) => {
  const token = req.session.token;
  const handoverId = Number(req.body.handover_id);
  const returnQty = req.body.return_qty || {};

  const items = Object.entries(returnQty)
    .map(([idDetail, qty]) => ({
      id_detail_penyerahan: Number(idDetail),
      jumlah_sisa: Number(qty || 0),
    }))
    .filter((it) => it.id_detail_penyerahan > 0 && it.jumlah_sisa > 0);

  if (items.length === 0) {
    req.session.flash = {
      type: 'warning',
      message: 'Masukkan minimal 1 jumlah sisa bahan yang dikembalikan (> 0).',
      dismissible: true,
    };
    return res.redirect(`/laboran/pengembalian?penyerahanId=${handoverId}`);
  }

  try {
    const resp = await api.createPengembalian(token, { items });
    const batchResp = await api.getBatches(token, { limit: 100 });
    const batchById = new Map((batchResp.data || []).map((b) => [b.id_batch, b]));

    req.session.returnResults = (resp.data || []).map((ret) => {
      const b = batchById.get(ret.id_batch) || {};
      return {
        namaBahan: b.nama_bahan || '-',
        batchId: ret.id_batch,
        kodeBatch: ret.kode_batch || String(ret.id_batch),
        stokSisaSekarang: b.stok_sisa !== undefined ? b.stok_sisa : ret.jumlah_sisa,
        satuan: b.satuan || '-',
      };
    });

    req.session.flash = {
      type: 'success',
      message: `Pengembalian bahan untuk Penyerahan #${handoverId} berhasil disimpan. Stok batch telah diperbarui.`,
      dismissible: true,
    };
    return res.redirect(`/laboran/pengembalian?penyerahanId=${handoverId}`);
  } catch (err) {
    return handleRouteError(req, res, err, `/laboran/pengembalian?penyerahanId=${handoverId}`);
  }
});

// --- 6. Penyesuaian Stok (Pengurangan) ---
router.get('/penyesuaian', async (req, res) => {
  let actionConfig = null;
  try {
    const token = req.session.token;
    const actionMode = String(req.query.mode || '').trim();
    const actionBatchId = Number(req.query.batch_id || 0);
    const actionMaterialId = Number(req.query.material_id || 0);
    const hasActionQuery = Boolean(actionMode || actionBatchId || actionMaterialId);
    actionConfig = EXPIRY_ACTION_CONFIG[actionMode];

    if (
      hasActionQuery &&
      (!actionConfig || !actionBatchId || !actionMaterialId)
    ) {
      req.session.flash = {
        type: 'error',
        message: 'Data penanganan batch tidak lengkap atau tidak valid.',
        dismissible: true,
      };
      return res.redirect('/laboran/kedaluwarsa');
    }

    const [matResp, batchResp, batchDetailResp] = await Promise.all([
      api.getBahan(
        token,
        actionConfig
          ? { limit: 100 }
          : { status_aktif: 'true', limit: 100 },
      ),
      api.getBatches(token, { masih_ada_stok: 'true', limit: 100 }),
      actionConfig
        ? api.getBatchById(token, actionBatchId)
        : Promise.resolve(null),
    ]);

    const materials = (matResp.data || []).map(mapMaterial);
    const batches = (batchResp.data || []).map(mapBatch);

    if (actionConfig) {
      const batchDetail = batchDetailResp && batchDetailResp.data;
      if (
        !batchDetail ||
        Number(batchDetail.id_bahan) !== actionMaterialId ||
        Number(batchDetail.stok_sisa) <= 0 ||
        batchDetail.status_kedaluwarsa !== actionConfig.status
      ) {
        req.session.flash = {
          type: 'error',
          message: 'Batch tidak tersedia untuk penanganan status kedaluwarsa.',
          dismissible: true,
        };
        return res.redirect('/laboran/kedaluwarsa');
      }

      if (!batches.some((batch) => batch.id === actionBatchId)) {
        batches.unshift(mapBatch(batchDetail));
      }

      if (!materials.some((material) => material.id === actionMaterialId)) {
        const materialDetailResp = await api.getBahanById(token, actionMaterialId);
        materials.unshift(mapMaterial(materialDetailResp.data));
      }
    }

    return res.render('laboran/penyesuaian', {
      layout: 'layouts/dashboard',
      title: 'Penyesuaian Stok (Pengurangan)',
      activePage: 'penyesuaian',
      pageScript: '/js/laboran.js',
      materials,
      batches,
      values: actionConfig
        ? {
            material_id: actionMaterialId,
            batch_id: actionBatchId,
            alasan: actionConfig.reason,
          }
        : {},
      errors: {},
      expiryAction: actionConfig
        ? {
            mode: actionMode,
            reason: actionConfig.reason,
          }
        : null,
    });
  } catch (err) {
    return handleRouteError(
      req,
      res,
      err,
      actionConfig ? '/laboran/kedaluwarsa' : '/laboran/bahan',
    );
  }
});

router.post('/penyesuaian', async (req, res) => {
  const token = req.session.token;
  const materialId = Number(req.body.material_id);
  const batchId = Number(req.body.batch_id);
  const jumlahKurang = Number(req.body.jumlah_kurang || 0);
  const alasan = String(req.body.alasan || '').trim();
  const expiryMode = String(req.body.expiry_mode || '').trim();
  const expiryAction = EXPIRY_ACTION_CONFIG[expiryMode] || null;

  const errors = {};
  if (!batchId) errors.jumlah_kurang = 'Pilih batch terlebih dahulu';
  if (!jumlahKurang || jumlahKurang <= 0) errors.jumlah_kurang = 'Jumlah pengurangan harus lebih dari 0';
  if (alasan.length < 3) errors.alasan = 'Alasan pengurangan minimal 3 karakter';

  if (Object.keys(errors).length > 0) {
    try {
      const [matResp, batchResp] = await Promise.all([
        api.getBahan(
          token,
          expiryAction ? { limit: 100 } : { status_aktif: 'true', limit: 100 },
        ),
        api.getBatches(token, { masih_ada_stok: 'true', limit: 100 }),
      ]);
      return res.status(422).render('laboran/penyesuaian', {
        layout: 'layouts/dashboard',
        title: 'Penyesuaian Stok (Pengurangan)',
        activePage: 'penyesuaian',
        pageScript: '/js/laboran.js',
        materials: (matResp.data || []).map(mapMaterial),
        batches: (batchResp.data || []).map(mapBatch),
        values: { material_id: materialId, batch_id: batchId, jumlah_kurang: jumlahKurang, alasan },
        errors,
        expiryAction: expiryAction
          ? { mode: expiryMode, reason: expiryAction.reason }
          : null,
      });
    } catch (err) {
      return handleRouteError(
        req,
        res,
        err,
        expiryAction ? '/laboran/kedaluwarsa' : '/laboran/penyesuaian',
      );
    }
  }

  try {
    const [batchDetail, adjResp] = await Promise.all([
      api.getBatchById(token, batchId),
      api.createPenyesuaianStok(token, {
        id_batch: batchId,
        jenis: 'kurang',
        jumlah: jumlahKurang,
        alasan,
      }),
    ]);

    const before = batchDetail.data.stok_sisa;
    const after = adjResp.data.stok_sisa_baru;
    const satuan = batchDetail.data.satuan || '';

    req.session.flash = {
      type: 'success',
      message: `Pengurangan stok berhasil disimpan: ${before} → ${after} ${satuan} (Alasan: ${alasan}).`,
      dismissible: true,
    };
    return res.redirect(
      expiryAction ? '/laboran/kedaluwarsa' : '/laboran/penyesuaian',
    );
  } catch (err) {
    return handleRouteError(
      req,
      res,
      err,
      expiryAction ? '/laboran/kedaluwarsa' : '/laboran/penyesuaian',
    );
  }
});

// --- 7. Status Kedaluwarsa ---
router.get('/kedaluwarsa', async (req, res) => {
  try {
    const token = req.session.token;
    const [expResp, matResp] = await Promise.all([
      api.getPeringatanKedaluwarsa(token),
      api.getBahan(token, { limit: 100 }),
    ]);

    const unitByMatId = new Map((matResp.data || []).map((m) => [m.id_bahan, m.satuan]));
    const data = expResp.data || {};

    const mapGroup = (arr, statusLabel) =>
      (arr || []).map((b) => ({
        id: b.id_batch,
        materialId: b.id_bahan,
        kodeBatch: b.kode_batch || String(b.id_batch),
        namaBahan: b.nama_bahan,
        stokSisa: b.stok_sisa,
        satuan: unitByMatId.get(b.id_bahan) || '',
        tglKedaluwarsa: b.tanggal_kedaluwarsa,
        sisaHari: b.hari_tersisa,
        status: statusLabel,
      }));

    return res.render('laboran/kedaluwarsa', {
      layout: 'layouts/dashboard',
      title: 'Status Kedaluwarsa',
      activePage: 'kedaluwarsa',
      groups: {
        expired: mapGroup(data.sudah_kedaluwarsa, 'Kedaluwarsa'),
        nearExpiry: mapGroup(data.mendekati, 'Mendekati kedaluwarsa'),
        safe: mapGroup(data.aman, 'Aman'),
      },
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/laboran/bahan');
  }
});

module.exports = router;
