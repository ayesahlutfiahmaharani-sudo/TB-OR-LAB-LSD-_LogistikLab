/**
 * Klien HTTP terpusat untuk berkomunikasi dengan Backend REST API (/api/v1).
 */

const DEFAULT_API_BASE = 'http://localhost:3000/api/v1';

class ApiError extends Error {
  constructor(status, message, errors = null) {
    super(message || 'Terjadi kesalahan pada server API.');
    this.name = 'ApiError';
    this.status = status || 500;
    this.errors = Array.isArray(errors) ? errors : null;
  }
}

function getApiBaseUrl() {
  return (process.env.API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, '');
}

/** Bangun URL lengkap beserta query string (hanya parameter yang bernilai) */
function buildUrl(path, query) {
  const base = getApiBaseUrl();
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${base}${cleanPath}`);

  if (query && typeof query === 'object') {
    Object.entries(query).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== '') {
        url.searchParams.set(key, String(val));
      }
    });
  }
  return url.toString();
}

/** Eksekusi request HTTP ke Backend API */
async function apiRequest(method, path, { token, query, body, rawResponse = false } = {}) {
  const url = buildUrl(path, query);
  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  let res;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    throw new ApiError(
      503,
      `Tidak dapat terhubung ke server Backend API. Pastikan server backend berjalan di ${getApiBaseUrl()}`
    );
  }

  if (rawResponse) {
    if (!res.ok) {
      let parsed = null;
      try {
        parsed = await res.json();
      } catch (_) {
        parsed = null;
      }
      throw new ApiError(
        res.status,
        (parsed && parsed.message) || `Gagal memproses unduhan (HTTP ${res.status}).`,
        parsed && parsed.errors
      );
    }
    const arrayBuffer = await res.arrayBuffer();
    return {
      status: res.status,
      headers: res.headers,
      buffer: Buffer.from(arrayBuffer),
    };
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch (_) {
    payload = null;
  }

  if (!res.ok) {
    throw new ApiError(
      res.status,
      (payload && payload.message) || `Permintaan gagal (HTTP ${res.status}).`,
      payload && payload.errors
    );
  }

  return payload;
}

module.exports = {
  ApiError,
  getApiBaseUrl,
  apiRequest,

  // --- Auth ---
  login: ({ username, password }) =>
    apiRequest('POST', '/auth/login', { body: { username, password } }),
  register: ({ nama, username, password }) =>
    apiRequest('POST', '/auth/register', { body: { nama, username, password } }),
  logout: (token) => apiRequest('POST', '/auth/logout', { token }),
  me: (token) => apiRequest('GET', '/auth/me', { token }),

  // --- Bahan ---
  getBahan: (token, query = {}) => apiRequest('GET', '/bahan', { token, query }),
  getBahanById: (token, id) => apiRequest('GET', `/bahan/${id}`, { token }),
  createBahan: (token, payload) => apiRequest('POST', '/bahan', { token, body: payload }),
  updateBahan: (token, id, payload) => apiRequest('PUT', `/bahan/${id}`, { token, body: payload }),
  toggleBahanStatus: (token, id, status_aktif) =>
    apiRequest('PATCH', `/bahan/${id}/status`, { token, body: { status_aktif: Boolean(status_aktif) } }),

  // --- Batch ---
  getBatches: (token, query = {}) => apiRequest('GET', '/batch', { token, query }),
  getBatchById: (token, id) => apiRequest('GET', `/batch/${id}`, { token }),
  createBatch: (token, payload) => apiRequest('POST', '/batch', { token, body: payload }),

  // --- Pengajuan & Verifikasi ---
  getPengajuan: (token, query = {}) => apiRequest('GET', '/pengajuan', { token, query }),
  getPengajuanById: (token, id) => apiRequest('GET', `/pengajuan/${id}`, { token }),
  createPengajuan: (token, payload) => apiRequest('POST', '/pengajuan', { token, body: payload }),
  cancelPengajuan: (token, id) => apiRequest('POST', `/pengajuan/${id}/batal`, { token }),
  verifyPengajuan: (token, id, payload) =>
    apiRequest('POST', `/pengajuan/${id}/verifikasi`, { token, body: payload }),

  // --- Penyerahan (FEFO) ---
  getRencanaPenyerahan: (token, idPengajuan) =>
    apiRequest('GET', `/pengajuan/${idPengajuan}/rencana-penyerahan`, { token }),
  confirmPenyerahan: (token, idPengajuan) =>
    apiRequest('POST', `/pengajuan/${idPengajuan}/penyerahan`, { token }),
  getPenyerahanById: (token, idPenyerahan) =>
    apiRequest('GET', `/penyerahan/${idPenyerahan}`, { token }),

  // --- Pengembalian ---
  getPengembalian: (token, query = {}) => apiRequest('GET', '/pengembalian', { token, query }),
  createPengembalian: (token, payload) =>
    apiRequest('POST', '/pengembalian', { token, body: payload }),

  // --- Penyesuaian Stok ---
  getPenyesuaianStok: (token, query = {}) =>
    apiRequest('GET', '/penyesuaian-stok', { token, query }),
  createPenyesuaianStok: (token, payload) =>
    apiRequest('POST', '/penyesuaian-stok', { token, body: payload }),

  // --- Peringatan, Mutasi & Laporan ---
  getPeringatanStokMenipis: (token) =>
    apiRequest('GET', '/peringatan/stok-menipis', { token }),
  getPeringatanKedaluwarsa: (token) =>
    apiRequest('GET', '/peringatan/kedaluwarsa', { token }),
  getMutasi: (token, query = {}) => apiRequest('GET', '/mutasi', { token, query }),
  exportMutasi: (token, query = {}) =>
    apiRequest('GET', '/mutasi/export', { token, query, rawResponse: true }),
  getLaporanMutasi: (token, { tahun_ajaran, semester }) =>
    apiRequest('GET', '/laporan/mutasi', { token, query: { tahun_ajaran, semester } }),
  exportLaporanMutasi: (token, { tahun_ajaran, semester, format }) =>
    apiRequest('GET', '/laporan/mutasi/export', {
      token,
      query: { tahun_ajaran, semester, format },
      rawResponse: true,
    }),
};
