/**
 * Router peran Kepala Lab (kepala_lab) terintegrasi dengan Backend API (/api/v1).
 */

const express = require('express');
const router = express.Router();
const api = require('../services/apiClient');
const { mapLowStockItem, parseSemesterLabel } = require('../services/mappers');
const { requireRole, handleRouteError } = require('../middleware/auth');

const AVAILABLE_SEMESTERS = [
  'Ganjil 2026/2027',
  'Genap 2025/2026',
  'Ganjil 2025/2026',
];

router.use(requireRole('kepala_lab'));

router.get('/', (req, res) => res.redirect('/kepala-lab/peringatan-stok'));

/** 1. Peringatan Stok Menipis */
router.get('/peringatan-stok', async (req, res) => {
  try {
    const resp = await api.getPeringatanStokMenipis(req.session.token);
    const lowStockItems = Array.isArray(resp.data) ? resp.data.map(mapLowStockItem) : [];
    return res.render('kepala-lab/peringatan-stok', {
      layout: 'layouts/dashboard',
      title: 'Peringatan Stok Menipis',
      activePage: 'peringatan-stok',
      notifDefaultOpen: false,
      lowStockItems,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/login');
  }
});

/** 2 & 3. Laporan Mutasi per Semester (+ Dropdown Ekspor) */
router.get('/laporan-mutasi', async (req, res) => {
  const parsed = parseSemesterLabel(req.query.semester || AVAILABLE_SEMESTERS[0]);
  try {
    const resp = await api.getLaporanMutasi(req.session.token, {
      tahun_ajaran: parsed.tahun_ajaran,
      semester: parsed.semester,
    });
    const items = (resp.data && resp.data.item) || [];
    const rows = items.map((it, idx) => ({
      no: idx + 1,
      namaBahan: it.nama_bahan,
      satuan: it.satuan,
      stokAwal: it.stok_awal,
      masuk: it.total_masuk,
      keluar: it.total_keluar,
      stokAkhir: it.stok_akhir,
    }));

    return res.render('kepala-lab/laporan-mutasi', {
      layout: 'layouts/dashboard',
      title: 'Laporan Mutasi per Semester',
      activePage: 'laporan-mutasi',
      pageScript: '/js/kepala-lab.js',
      semesters: AVAILABLE_SEMESTERS,
      selectedSemester: parsed.label,
      rows,
    });
  } catch (err) {
    return handleRouteError(req, res, err, '/kepala-lab/peringatan-stok');
  }
});

/** Unduh Ekspor Laporan PDF atau Excel (.xlsx) langsung dari Backend API */
router.get('/laporan-mutasi/ekspor', async (req, res) => {
  const parsed = parseSemesterLabel(req.query.semester || AVAILABLE_SEMESTERS[0]);
  const reqFormat = String(req.query.format || 'excel').toLowerCase();
  const apiFormat = reqFormat === 'pdf' ? 'pdf' : 'xlsx';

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
    const safeSem = `${parsed.tahun_ajaran.replace('/', '-')}-${parsed.semester}`;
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
