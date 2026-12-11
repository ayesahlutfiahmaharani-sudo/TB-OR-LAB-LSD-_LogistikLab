/**
 * Pemetaan (mapper) antara struktur JSON Backend API (/api/v1)
 * dengan struktur objek yang digunakan oleh view EJS LogistikLab.
 */

const ROLE_META = {
  dosen_asisten: {
    role: 'peminta',
    apiRole: 'dosen_asisten',
    roleLabel: 'Dosen / Asisten Praktikum',
  },
  laboran: {
    role: 'laboran',
    apiRole: 'laboran',
    roleLabel: 'Petugas Laboran',
  },
  kepala_lab: {
    role: 'kepala_lab',
    apiRole: 'kepala_lab',
    roleLabel: 'Kepala Laboratorium',
  },
};

const API_STATUS_TO_UI = {
  diajukan: 'Diajukan',
  disetujui: 'Disetujui',
  disetujui_sebagian: 'Disetujui Sebagian',
  ditolak: 'Ditolak',
  diserahkan: 'Diserahkan',
  dibatalkan: 'Dibatalkan',
};

const UI_STATUS_TO_API = Object.fromEntries(
  Object.entries(API_STATUS_TO_UI).map(([k, v]) => [v, k])
);

function makeInitials(name) {
  const words = String(name || '')
    .replace(/[^a-zA-Z\s]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'LL';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

function mapUser(pengguna) {
  if (!pengguna) return null;
  const meta = ROLE_META[pengguna.peran] || ROLE_META.dosen_asisten;
  return {
    id: pengguna.id_pengguna,
    name: pengguna.nama,
    initials: makeInitials(pengguna.nama),
    username: pengguna.username,
    role: meta.role,
    apiRole: meta.apiRole,
    roleLabel: meta.roleLabel,
  };
}

function apiStatusToUi(statusApi) {
  return API_STATUS_TO_UI[statusApi] || statusApi || '-';
}

function uiStatusToApi(statusUi) {
  return UI_STATUS_TO_API[statusUi] || String(statusUi || '').toLowerCase();
}

function mapMaterial(b) {
  if (!b) return null;
  const kat = String(b.kategori || 'bahan').toLowerCase();
  const labelKat = kat === 'alat' ? 'Alat' : 'Bahan';
  return {
    id: b.id_bahan,
    nama: b.nama_bahan,
    kategori: labelKat,
    kategoriSlug: kat,
    kategoriDetail: labelKat,
    satuan: b.satuan,
    stokTersedia: Number(b.stok_tersedia ?? 0),
    stokTotal: Number(b.stok_total ?? b.stok_tersedia ?? 0),
    batasMin: Number(b.batas_minimum ?? 0),
    lokasi: b.lokasi_simpan || '-',
    aktif: Boolean(b.status_aktif),
  };
}

function mapBatch(b) {
  if (!b) return null;
  return {
    id: b.id_batch,
    kodeBatch: b.kode_batch || String(b.id_batch),
    materialId: b.id_bahan,
    namaBahan: b.nama_bahan,
    satuan: b.satuan || '',
    jumlahAwal: Number(b.jumlah_awal ?? 0),
    stokSisa: Number(b.stok_sisa ?? 0),
    tglMasuk: b.tanggal_masuk,
    tglKedaluwarsa: b.tanggal_kedaluwarsa || null,
    statusKedaluwarsa: b.status_kedaluwarsa || null,
  };
}

function mapRequest(p) {
  if (!p) return null;
  return {
    id: p.id_pengajuan,
    pengaju: p.pengaju ? p.pengaju.nama : '-',
    mataPraktikum: p.mata_praktikum,
    tglPraktikum: p.tanggal_praktikum,
    tglPengajuan: p.tanggal_pengajuan,
    status: apiStatusToUi(p.status),
    statusApi: p.status,
    diverifikasiOleh: p.verifikator ? p.verifikator.nama : null,
    keterangan: p.keterangan || null,
    items: Array.isArray(p.detail)
      ? p.detail.map((d) => ({
          idDetail: d.id_detail_pengajuan,
          materialId: d.bahan ? d.bahan.id_bahan : null,
          namaBahan: d.bahan ? d.bahan.nama_bahan : '-',
          satuan: d.bahan ? d.bahan.satuan : '-',
          jumlahDiminta: Number(d.jumlah_diminta ?? 0),
          jumlahDisetujui:
            d.jumlah_disetujui !== null && d.jumlah_disetujui !== undefined
              ? Number(d.jumlah_disetujui)
              : null,
        }))
      : [],
  };
}

function mapLowStockItem(item) {
  return {
    id: item.id_bahan,
    nama: item.nama_bahan,
    satuan: item.satuan,
    stokTersedia: Number(item.stok_tersedia ?? 0),
    batasMin: Number(item.batas_minimum ?? 0),
  };
}

/** Format YYYY-MM-DD ke dd/mm/yyyy */
function formatDateID(isoDate) {
  if (!isoDate) return '-';
  if (/^\d{2}\/\d{2}\/\d{4}/.test(isoDate)) return isoDate;
  const datePart = String(isoDate).slice(0, 10);
  const parts = datePart.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/** Format timestamp ISO 8601 ke dd/mm/yyyy HH:mm (Asia/Jakarta) */
function formatDateTimeID(isoTimestamp) {
  if (!isoTimestamp) return '-';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return String(isoTimestamp);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const get = (type) => (parts.find((p) => p.type === type) || {}).value || '';
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
}

/** Ubah label semester seperti 'Ganjil 2026/2027' -> { semester: 'ganjil', tahun_ajaran: '2026/2027' } */
function parseSemesterLabel(label) {
  const clean = String(label || 'Ganjil 2026/2027').trim();
  const match = clean.match(/^(Ganjil|Genap)\s+(\d{4}\/\d{4})$/i);
  if (!match) {
    return { semester: 'ganjil', tahun_ajaran: '2026/2027', label: 'Ganjil 2026/2027' };
  }
  const semCap = match[1][0].toUpperCase() + match[1].slice(1).toLowerCase();
  return {
    semester: match[1].toLowerCase(),
    tahun_ajaran: match[2],
    label: `${semCap} ${match[2]}`,
  };
}

/** Konversi array errors Zod dari ApiError menjadi objek map { [field]: message } */
function extractFieldErrors(apiError, fieldAliases = {}) {
  const map = {};
  if (!apiError || !Array.isArray(apiError.errors)) return map;
  apiError.errors.forEach((e) => {
    const key = fieldAliases[e.field] || e.field;
    if (key && !map[key]) {
      map[key] = e.message;
    }
  });
  return map;
}

module.exports = {
  mapUser,
  apiStatusToUi,
  uiStatusToApi,
  mapMaterial,
  mapBatch,
  mapRequest,
  mapLowStockItem,
  formatDateID,
  formatDateTimeID,
  parseSemesterLabel,
  extractFieldErrors,
};
