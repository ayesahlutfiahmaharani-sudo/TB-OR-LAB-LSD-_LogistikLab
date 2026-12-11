/**
 * Router peran Peminta (dosen_asisten) terintegrasi dengan Backend API (/api/v1).
 */

const express = require('express');
const router = express.Router();
const api = require('../services/apiClient');
const { mapMaterial, mapRequest, extractFieldErrors } = require('../services/mappers');
const { requireRole, handleRouteError } = require('../middleware/auth');

router.use(requireRole('peminta'));

router.get('/', (req, res) => res.redirect('/peminta/stok'));

/** Kembalikan tanggal UTC hari ini dan tanggal H+3 dalam format YYYY-MM-DD */
function getUtcTodayAndH3() {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const h3 = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return { today, h3 };
}

/** 1. Ketersediaan Stok (hanya lihat) */
router.get('/stok', async (req, res) => {
  try {
    const resp = await api.getBahan(req.session.token, { status_aktif: 'true', limit: 100 });
    const materials = Array.isArray(resp.data) ? resp.data.map(mapMaterial) : [];
    return res.render('peminta/stok', {
      layout: 'layouts/dashboard',
      title: 'Ketersediaan Stok',
      activePage: 'stok',
      pageScript: '/js/peminta.js',
      materials,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/login');
  }
});

/** 2. Form Pengajuan Permintaan Bahan */
router.get('/pengajuan/baru', async (req, res) => {
  try {
    const resp = await api.getBahan(req.session.token, { status_aktif: 'true', limit: 100 });
    const materials = Array.isArray(resp.data) ? resp.data.map(mapMaterial) : [];
    const { today, h3 } = getUtcTodayAndH3();

    const defaultRows = materials.slice(0, Math.min(3, materials.length)).map((m) => ({
      materialId: m.id,
      qty: 1,
    }));

    return res.render('peminta/pengajuan-form', {
      layout: 'layouts/dashboard',
      title: 'Form Pengajuan Permintaan Bahan',
      activePage: 'pengajuan',
      pageScript: '/js/peminta.js',
      materials,
      referenceDate: today,
      rows: defaultRows,
      values: { tanggal_praktikum: h3 },
      errors: {},
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/peminta/stok');
  }
});

/** Simpan Pengajuan Permintaan Baru ke POST /api/v1/pengajuan */
router.post('/pengajuan', async (req, res) => {
  const token = req.session.token;
  const { today } = getUtcTodayAndH3();

  let materials = [];
  try {
    const matResp = await api.getBahan(token, { status_aktif: 'true', limit: 100 });
    materials = Array.isArray(matResp.data) ? matResp.data.map(mapMaterial) : [];
  } catch (err) {
    return handleRouteError(req, res, err, '/peminta/stok');
  }

  const mataPraktikum = String(req.body.mata_praktikum || '').trim();
  const tglPraktikum = String(req.body.tanggal_praktikum || '').trim();

  const rawMatIds = Array.isArray(req.body.material_id)
    ? req.body.material_id
    : req.body.material_id ? [req.body.material_id] : [];
  const rawQtys = Array.isArray(req.body.qty)
    ? req.body.qty
    : req.body.qty ? [req.body.qty] : [];

  const rows = rawMatIds.map((id, i) => ({
    materialId: Number(id),
    qty: Number(rawQtys[i] || 0),
  }));

  const errors = {};
  if (!mataPraktikum) errors.mata_praktikum = 'Mata praktikum wajib diisi';
  if (!tglPraktikum) errors.tanggal_praktikum = 'Tanggal praktikum wajib diisi';

  const validItems = rows.filter((r) => r.materialId > 0 && r.qty > 0);
  if (validItems.length === 0 || validItems.length !== rows.length) {
    errors.items = 'Pastikan minimal 1 bahan dan jumlah diminta lebih dari 0';
  }

  // Cek duplikasi id_bahan sebelum kirim ke backend
  const uniqueIds = new Set(validItems.map((r) => r.materialId));
  if (uniqueIds.size !== validItems.length) {
    errors.items = 'Bahan yang sama tidak boleh dipilih dua kali dalam satu pengajuan';
  }

  if (Object.keys(errors).length > 0) {
    return res.status(422).render('peminta/pengajuan-form', {
      layout: 'layouts/dashboard',
      title: 'Form Pengajuan Permintaan Bahan',
      activePage: 'pengajuan',
      pageScript: '/js/peminta.js',
      materials,
      referenceDate: today,
      rows: rows.length > 0 ? rows : [{ materialId: materials[0]?.id || 1, qty: 1 }],
      values: { mata_praktikum: mataPraktikum, tanggal_praktikum: tglPraktikum },
      errors,
    });
  }

  try {
    const resp = await api.createPengajuan(token, {
      mata_praktikum: mataPraktikum,
      tanggal_praktikum: tglPraktikum,
      detail: validItems.map((it) => ({
        id_bahan: Number(it.materialId),
        jumlah_diminta: Number(it.qty),
      })),
    });

    const created = mapRequest(resp.data);
    req.session.flash = {
      type: 'success',
      message: `Pengajuan #${created.id} (${created.mataPraktikum}) berhasil dikirim.`,
      dismissible: true,
    };
    return res.redirect('/peminta/status');
  } catch (err) {
    if (err.status === 401) return handleRouteError(req, res, err, '/login');
    const apiErrors = extractFieldErrors(err);
    if (!apiErrors.mata_praktikum && !apiErrors.tanggal_praktikum && !apiErrors.detail) {
      apiErrors.items = err.message || 'Gagal mengirim pengajuan.';
    } else if (apiErrors.detail) {
      apiErrors.items = apiErrors.detail;
    }

    return res.status(err.status || 422).render('peminta/pengajuan-form', {
      layout: 'layouts/dashboard',
      title: 'Form Pengajuan Permintaan Bahan',
      activePage: 'pengajuan',
      pageScript: '/js/peminta.js',
      materials,
      referenceDate: today,
      rows,
      values: { mata_praktikum: mataPraktikum, tanggal_praktikum: tglPraktikum },
      errors: apiErrors,
    });
  }
});

/** 3 & 7. Status Permintaan */
router.get('/status', async (req, res) => {
  try {
    const resp = await api.getPengajuan(req.session.token, { limit: 100 });
    const requests = Array.isArray(resp.data) ? resp.data.map(mapRequest) : [];
    return res.render('peminta/status', {
      layout: 'layouts/dashboard',
      title: 'Status Permintaan',
      activePage: 'status',
      pageScript: '/js/peminta.js',
      requests,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/peminta/stok');
  }
});

/** 4, 5 & 6. Detail Pengajuan + Modal Konfirmasi Pembatalan */
router.get('/status/:id', async (req, res) => {
  try {
    const resp = await api.getPengajuanById(req.session.token, req.params.id);
    const requestItem = mapRequest(resp.data);
    return res.render('peminta/detail', {
      layout: 'layouts/dashboard',
      title: `Detail Pengajuan #${requestItem.id}`,
      activePage: 'status',
      requestItem,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/peminta/status');
  }
});

/** Proses Pembatalan Pengajuan ke POST /api/v1/pengajuan/:id/batal */
router.post('/status/:id/batal', async (req, res) => {
  try {
    const resp = await api.cancelPengajuan(req.session.token, req.params.id);
    const cancelled = mapRequest(resp.data);
    req.session.flash = {
      type: 'success',
      message: `Pengajuan #${cancelled.id} (${cancelled.mataPraktikum}) berhasil dibatalkan.`,
      dismissible: true,
    };
    return res.redirect('/peminta/status');
  } catch (err) {
    return handleRouteError(req, res, err, `/peminta/status/${req.params.id}`);
  }
});

module.exports = router;
