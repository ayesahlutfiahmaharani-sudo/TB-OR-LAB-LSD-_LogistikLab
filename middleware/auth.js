/**
 * Middleware autentikasi JWT berbasis session, role-guard, dan injeksi variabel lokal EJS.
 */

const api = require('../services/apiClient');
const { formatDateID, formatDateTimeID, mapLowStockItem } = require('../services/mappers');

/** Kembalikan path dashboard default sesuai peran pengguna */
function getDashboardPathByRole(role) {
  switch (role) {
    case 'laboran':
      return '/laboran/bahan';
    case 'kepala_lab':
      return '/kepala-lab/peringatan-stok';
    case 'peminta':
    default:
      return '/peminta/stok';
  }
}

/** Sisipkan data global (user, flash, notifikasi stok, helper tanggal) ke setiap response EJS */
async function attachLocals(req, res, next) {
  res.locals.currentUser = req.session ? req.session.user || null : null;
  res.locals.activePage = '';
  res.locals.formatDateID = formatDateID;
  res.locals.formatDateTimeID = formatDateTimeID;
  res.locals.getDashboardPathByRole = getDashboardPathByRole;

  if (req.session && req.session.flash) {
    res.locals.flash = req.session.flash;
    delete req.session.flash;
  } else {
    res.locals.flash = null;
  }

  // Ambil notifikasi stok menipis dari Backend API khusus untuk Kepala Lab
  res.locals.lowStockNotifications = [];
  if (
    req.session &&
    req.session.user &&
    req.session.user.role === 'kepala_lab' &&
    req.session.token
  ) {
    try {
      const resp = await api.getPeringatanStokMenipis(req.session.token);
      res.locals.lowStockNotifications = Array.isArray(resp.data)
        ? resp.data.map(mapLowStockItem)
        : [];
    } catch (_) {
      res.locals.lowStockNotifications = [];
    }
  }

  next();
}

/** Pastikan pengguna sudah login dan memiliki token JWT */
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user || !req.session.token) {
    return res.redirect('/login');
  }
  return next();
}

/** Batasi akses rute hanya untuk peran tertentu */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session || !req.session.user || !req.session.token) {
      return res.redirect('/login');
    }
    if (!allowedRoles.includes(req.session.user.role)) {
      req.session.flash = {
        type: 'error',
        message: 'Anda tidak memiliki akses ke halaman tersebut.',
        dismissible: true,
      };
      return res.redirect(getDashboardPathByRole(req.session.user.role));
    }
    return next();
  };
}

/** Penanganan error terpusat untuk pemanggilan API pada route */
function handleRouteError(req, res, err, fallbackPath) {
  if (err && err.status === 401) {
    if (req.session) {
      return req.session.destroy(() => res.redirect('/login'));
    }
    return res.redirect('/login');
  }

  const currentPath = req.originalUrl ? req.originalUrl.split('?')[0] : '';
  const targetPath = fallbackPath || '/';
  const dashboardPath = req.session && req.session.user
    ? getDashboardPathByRole(req.session.user.role)
    : '/';

  // Hindari redirect loop saat halaman awal peran gagal memuat data dari API
  if (
    targetPath === '/login' ||
    targetPath === currentPath ||
    targetPath === (req.baseUrl + req.path)
  ) {
    return res.status(err && err.status ? err.status : 500).render('errors/error', {
      layout: 'layouts/dashboard',
      title: 'Terjadi Kesalahan',
      errorTitle: 'Gagal Memuat Data',
      errorMessage: (err && err.message) || 'Terjadi kesalahan saat menghubungi server.',
      retryUrl: req.originalUrl || dashboardPath,
      backUrl: dashboardPath,
    });
  }

  if (req.session) {
    req.session.flash = {
      type: 'error',
      message: (err && err.message) || 'Terjadi kesalahan saat menghubungi server.',
      dismissible: true,
    };
  }
  return res.redirect(targetPath);
}

module.exports = {
  getDashboardPathByRole,
  attachLocals,
  requireAuth,
  requireRole,
  handleRouteError,
};
