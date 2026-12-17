/**
 * Layanan pengolahan data monitoring & pelaporan khusus peran Kepala Laboratorium.
 * Terhubung ke endpoint Backend API (/api/v1) yang telah diperkaya dengan relasi mutasi
 * dan peringatan kedaluwarsa.
 */

const { formatDateID, formatDateTimeID } = require('./mappers');

const SUMBER_META = {
  batch_baru: {
    label: 'Batch Baru',
    defaultKeterangan: 'Penambahan stok dari penerimaan batch baru',
  },
  penyerahan: {
    label: 'Penyerahan Praktikum',
    defaultKeterangan: 'Penggunaan bahan untuk kegiatan praktikum',
  },
  pengembalian: {
    label: 'Pengembalian',
    defaultKeterangan: 'Pengembalian sisa bahan setelah praktikum',
  },
  penyesuaian: {
    label: 'Penyesuaian Stok',
    defaultKeterangan: 'Penyesuaian stok manual oleh petugas',
  },
};

const EXPIRY_STATUS_LABELS = {
  sudah_kedaluwarsa: 'Kedaluwarsa',
  mendekati: 'Mendekati kedaluwarsa',
  aman: 'Aman',
  tanpa_kedaluwarsa: 'Tanpa Kedaluwarsa',
};

/**
 * Mengambil seluruh halaman data dari endpoint API yang mendukung pagination (meta { page, limit, total }).
 * @param {(page: number) => Promise<{data?: any[], meta?: {page?: number, limit?: number, total?: number}, pagination?: {total_pages?: number}}>} fetchPageFn
 * @param {number} maxPages
 * @returns {Promise<any[]>}
 */
async function fetchAllPages(fetchPageFn, maxPages = 10) {
  const results = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const resp = await fetchPageFn(page);
    const items = Array.isArray(resp && resp.data) ? resp.data : [];
    results.push(...items);

    let totalPages = 1;
    if (resp && resp.meta && Number(resp.meta.total) >= 0) {
      const limit = Math.max(1, Number(resp.meta.limit) || 100);
      totalPages = Math.max(1, Math.ceil(Number(resp.meta.total) / limit));
    } else if (resp && resp.pagination && Number(resp.pagination.total_pages)) {
      totalPages = Number(resp.pagination.total_pages);
    }

    if (page >= totalPages || items.length === 0) {
      break;
    }
  }
  return results;
}

/**
 * Menormalkan nilai jenis penyesuaian stok karena endpoint GET /penyesuaian-stok
 * mengembalikan 'masuk'/'keluar' meskipun filter query menggunakan 'tambah'/'kurang'.
 */
function normalizePenyesuaianJenis(rawJenis) {
  const val = String(rawJenis || '').toLowerCase();
  if (val === 'masuk' || val === 'tambah') return 'masuk';
  if (val === 'keluar' || val === 'kurang') return 'keluar';
  return val;
}

/**
 * Memetakan status kedaluwarsa backend menjadi label badge UI LogistikLab.
 */
function mapExpiryStatusLabel(status) {
  return EXPIRY_STATUS_LABELS[status] || 'Aman';
}

/**
 * Mengubah angka ke string rapi tanpa desimal .00 berlebih.
 */
function formatQty(val) {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  if (Number.isInteger(num)) return num.toLocaleString('id-ID');
  return num.toLocaleString('id-ID', { maximumFractionDigits: 2 });
}

/**
 * Memetakan log mutasi dari GET /api/v1/mutasi dengan mengutamakan field relasional backend
 * (satuan, alasan, mata_praktikum, pengaju) serta fallback aman ke lookup bahan/batch/penyesuaian.
 */
function enrichMutations(mutasiList = [], penyesuaianList = [], bahanList = [], batchList = []) {
  const satuanByNama = new Map();
  bahanList.forEach((b) => {
    if (b && b.nama_bahan) {
      satuanByNama.set(String(b.nama_bahan).toLowerCase(), b.satuan || '');
    }
  });

  const batchById = new Map();
  batchList.forEach((bt) => {
    if (bt && bt.id_batch !== undefined) {
      batchById.set(Number(bt.id_batch), bt);
    }
  });

  const usedPenyesuaianIdx = new Set();

  return mutasiList.map((m) => {
    const idBatch = Number(m.id_batch);
    const batchInfo = batchById.get(idBatch);
    const satuan =
      m.satuan ||
      (batchInfo && batchInfo.satuan) ||
      satuanByNama.get(String(m.nama_bahan || '').toLowerCase()) ||
      '';
    const jenisMutasi = String(m.jenis_mutasi || '').toLowerCase();
    const jenisLabel = jenisMutasi === 'masuk' ? 'Masuk' : 'Keluar';
    const sumber = String(m.sumber || '');
    const meta = SUMBER_META[sumber] || {
      label: sumber || 'Lainnya',
      defaultKeterangan: '-',
    };

    let matchedAlasan = m.alasan || null;
    let stokSisaBaru = null;

    // Fallback bila backend belum mengembalikan alasan (atau untuk melengkapi stok_sisa_baru)
    if (sumber === 'penyesuaian' && matchedAlasan === null && penyesuaianList.length > 0) {
      const targetTime = m.waktu_mutasi ? new Date(m.waktu_mutasi).getTime() : NaN;
      const targetQty = Number(m.jumlah ?? 0);

      let bestIdx = -1;
      let bestDiff = Infinity;
      let fallbackIdx = -1;

      penyesuaianList.forEach((p, idx) => {
        if (usedPenyesuaianIdx.has(idx)) return;
        if (Number(p.id_batch) !== idBatch) return;
        if (normalizePenyesuaianJenis(p.jenis) !== jenisMutasi) return;
        if (Number(p.jumlah ?? 0) !== targetQty) return;

        if (fallbackIdx === -1) fallbackIdx = idx;

        const pTime = p.waktu_kelola ? new Date(p.waktu_kelola).getTime() : NaN;
        if (Number.isFinite(targetTime) && Number.isFinite(pTime)) {
          const diff = Math.abs(targetTime - pTime);
          if (diff <= 60000 && diff < bestDiff) {
            bestDiff = diff;
            bestIdx = idx;
          }
        }
      });

      const chosenIdx = bestIdx !== -1 ? bestIdx : fallbackIdx;
      if (chosenIdx !== -1) {
        usedPenyesuaianIdx.add(chosenIdx);
        const chosen = penyesuaianList[chosenIdx];
        matchedAlasan = chosen.alasan || null;
        stokSisaBaru =
          chosen.stok_sisa_baru !== undefined && chosen.stok_sisa_baru !== null
            ? Number(chosen.stok_sisa_baru)
            : null;
      }
    }

    const mataPraktikum = m.mata_praktikum || null;
    let keterangan = matchedAlasan || meta.defaultKeterangan;
    if (sumber === 'penyerahan' && mataPraktikum) {
      keterangan = `Praktikum ${mataPraktikum}`;
    } else if (sumber === 'pengembalian' && mataPraktikum) {
      keterangan = `Sisa praktikum ${mataPraktikum}`;
    }

    return {
      id: m.id_mutasi,
      idBatch,
      kodeBatch: m.kode_batch || (batchInfo && batchInfo.kode_batch) || `#${idBatch}`,
      idBahan: (batchInfo && batchInfo.id_bahan) || null,
      namaBahan: m.nama_bahan || (batchInfo && batchInfo.nama_bahan) || '-',
      satuan,
      jenisMutasi,
      jenisLabel,
      sumber,
      sumberLabel: meta.label,
      alasan: matchedAlasan,
      mataPraktikum,
      keterangan,
      stokSisaBaru,
      jumlah: Number(m.jumlah ?? 0),
      waktuMutasi: m.waktu_mutasi,
      tanggalFormatted: formatDateTimeID(m.waktu_mutasi),
      tanggalSajaFormatted: formatDateID(m.waktu_mutasi),
      petugasNama: (m.pengguna && m.pengguna.nama) || 'Sistem',
      petugasUsername: (m.pengguna && m.pengguna.username) || '-',
      pengajuNama: (m.pengaju && m.pengaju.nama) || null,
      pengajuUsername: (m.pengaju && m.pengaju.username) || null,
    };
  });
}

/**
 * Memetakan satu record dari GET /penyesuaian-stok menjadi struktur tampilan yang konsisten.
 */
function mapPenyesuaianItem(p, batchById) {
  const idBatch = Number(p.id_batch);
  const batchInfo = batchById instanceof Map ? batchById.get(idBatch) : null;
  const jenisNorm = normalizePenyesuaianJenis(p.jenis);
  return {
    id: p.id_kelola,
    idBatch,
    kodeBatch: p.kode_batch || (batchInfo && batchInfo.kode_batch) || `#${idBatch}`,
    idBahan: (batchInfo && batchInfo.id_bahan) || null,
    namaBahan: (batchInfo && batchInfo.nama_bahan) || p.nama_bahan || '-',
    satuan: (batchInfo && batchInfo.satuan) || '',
    jenisNorm,
    jenisLabel: jenisNorm === 'masuk' ? 'Penambahan' : 'Pengurangan',
    jumlah: Number(p.jumlah ?? 0),
    alasan: p.alasan || '-',
    stokSisaBaru: Number(p.stok_sisa_baru ?? 0),
    waktuKelola: p.waktu_kelola,
    waktuFormatted: formatDateTimeID(p.waktu_kelola),
    petugasNama: (p.pengguna && p.pengguna.nama) || 'Sistem',
    petugasUsername: (p.pengguna && p.pengguna.username) || '-',
  };
}

/**
 * Memetakan item batch dari GET /batch untuk monitoring read-only Kepala Lab.
 */
function mapBatchMonitoring(b, bahanById) {
  const idBahan = Number(b.id_bahan);
  const bahanInfo = bahanById instanceof Map ? bahanById.get(idBahan) : null;
  const statusApi = b.status_kedaluwarsa || 'aman';
  return {
    id: b.id_batch,
    kodeBatch: b.kode_batch || `#${b.id_batch}`,
    idBahan,
    namaBahan: b.nama_bahan || (bahanInfo && bahanInfo.nama_bahan) || '-',
    kategori: (bahanInfo && bahanInfo.kategori) || 'bahan',
    lokasi: (bahanInfo && bahanInfo.lokasi_simpan) || '-',
    satuan: b.satuan || (bahanInfo && bahanInfo.satuan) || '',
    jumlahAwal: Number(b.jumlah_awal ?? 0),
    stokSisa: Number(b.stok_sisa ?? 0),
    tglMasuk: b.tanggal_masuk,
    tglMasukFormatted: formatDateID(b.tanggal_masuk),
    tglKedaluwarsa: b.tanggal_kedaluwarsa || null,
    tglKedaluwarsaFormatted: b.tanggal_kedaluwarsa
      ? formatDateID(b.tanggal_kedaluwarsa)
      : 'Tanpa kedaluwarsa',
    statusApi,
    statusLabel: mapExpiryStatusLabel(statusApi),
  };
}

/**
 * Memetakan item batch dari GET /peringatan/kedaluwarsa (termasuk sisa hari & tanggal masuk).
 */
function mapExpiryWarningBatch(b, statusApi, bahanById) {
  const idBahan = Number(b.id_bahan);
  const bahanInfo = bahanById instanceof Map ? bahanById.get(idBahan) : null;
  const hariTersisa =
    b.hari_tersisa !== null && b.hari_tersisa !== undefined ? Number(b.hari_tersisa) : null;

  let hariTersisaLabel = '-';
  if (hariTersisa !== null) {
    if (hariTersisa < 0) hariTersisaLabel = `Lewat ${Math.abs(hariTersisa)} hari`;
    else if (hariTersisa === 0) hariTersisaLabel = 'Hari ini';
    else hariTersisaLabel = `${hariTersisa} hari lagi`;
  }

  return {
    id: b.id_batch,
    kodeBatch: b.kode_batch || `#${b.id_batch}`,
    idBahan,
    namaBahan: b.nama_bahan || (bahanInfo && bahanInfo.nama_bahan) || '-',
    satuan: b.satuan || (bahanInfo && bahanInfo.satuan) || '',
    stokSisa: Number(b.stok_sisa ?? 0),
    tglMasukFormatted: b.tanggal_masuk ? formatDateID(b.tanggal_masuk) : '-',
    tglKedaluwarsa: b.tanggal_kedaluwarsa || null,
    tglKedaluwarsaFormatted: b.tanggal_kedaluwarsa
      ? formatDateID(b.tanggal_kedaluwarsa)
      : 'Tanpa kedaluwarsa',
    hariTersisa,
    hariTersisaLabel,
    statusApi,
    statusLabel: mapExpiryStatusLabel(statusApi),
  };
}

module.exports = {
  SUMBER_META,
  fetchAllPages,
  normalizePenyesuaianJenis,
  mapExpiryStatusLabel,
  formatQty,
  enrichMutations,
  mapPenyesuaianItem,
  mapBatchMonitoring,
  mapExpiryWarningBatch,
};
