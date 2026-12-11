/**
 * Router autentikasi (/login, /register, /register/berhasil, /logout)
 * terintegrasi dengan Backend API (/api/v1/auth).
 */

const express = require('express');
const router = express.Router();
const api = require('../services/apiClient');
const { mapUser, extractFieldErrors } = require('../services/mappers');
const { getDashboardPathByRole } = require('../middleware/auth');

/** Arahkan root ke dashboard bila sudah login, atau ke /login */
router.get('/', (req, res) => {
  if (req.session && req.session.user && req.session.token) {
    return res.redirect(getDashboardPathByRole(req.session.user.role));
  }
  return res.redirect('/login');
});

/** Halaman Login */
router.get('/login', (req, res) => {
  if (req.session && req.session.user && req.session.token) {
    return res.redirect(getDashboardPathByRole(req.session.user.role));
  }
  return res.render('auth/login', {
    layout: 'layouts/auth',
    authVariant: 'login',
    title: 'Masuk',
    pageScript: '/js/auth.js',
    loginError: null,
    values: {},
  });
});

/** Proses Login ke POST /api/v1/auth/login */
router.post('/login', async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!username || !password) {
    return res.status(401).render('auth/login', {
      layout: 'layouts/auth',
      authVariant: 'login',
      title: 'Masuk',
      pageScript: '/js/auth.js',
      loginError: 'Username atau password salah',
      values: { username },
    });
  }

  try {
    const resp = await api.login({ username, password });
    req.session.token = resp.data.token;
    req.session.user = mapUser(resp.data.pengguna);
    return res.redirect(getDashboardPathByRole(req.session.user.role));
  } catch (err) {
    const statusCode = err.status === 503 ? 503 : 401;
    return res.status(statusCode).render('auth/login', {
      layout: 'layouts/auth',
      authVariant: 'login',
      title: 'Masuk',
      pageScript: '/js/auth.js',
      loginError: err.message || 'Username atau password salah',
      values: { username },
    });
  }
});

/** Halaman Registrasi Akun Baru (khusus Dosen / Asisten Praktikum) */
router.get('/register', (req, res) => {
  if (req.session && req.session.user && req.session.token) {
    return res.redirect(getDashboardPathByRole(req.session.user.role));
  }
  return res.render('auth/register', {
    layout: 'layouts/auth',
    authVariant: 'register',
    title: 'Daftar Akun Baru',
    pageScript: '/js/auth.js',
    errors: {},
    values: {},
  });
});

/** Proses Registrasi ke POST /api/v1/auth/register */
router.post('/register', async (req, res) => {
  const fullName = String(req.body.full_name || '').trim();
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const confirmPassword = String(req.body.confirm_password || '');
  const confirmData = Boolean(req.body.confirm_data);

  const errors = {};
  if (!fullName) errors.full_name = 'Nama lengkap wajib diisi';
  if (!/^[a-zA-Z0-9_.]{3,50}$/.test(username)) {
    errors.username = 'Username minimal 3 karakter (huruf, angka, titik, atau garis bawah)';
  }
  if (password.length < 8) {
    errors.password = 'Password minimal 8 karakter';
  } else if (!(/[a-zA-Z]/.test(password) && /[0-9]/.test(password))) {
    errors.password = 'Password harus kombinasi huruf dan angka';
  }
  if (confirmPassword !== password) {
    errors.confirm_password = 'Konfirmasi password tidak sama';
  }
  if (!confirmData) {
    errors.confirm_data = 'Harap centang pernyataan kebenaran data';
  }

  if (Object.keys(errors).length > 0) {
    return res.status(422).render('auth/register', {
      layout: 'layouts/auth',
      authVariant: 'register',
      title: 'Daftar Akun Baru',
      pageScript: '/js/auth.js',
      errors,
      values: {
        full_name: fullName,
        username,
        password,
        confirm_password: confirmPassword,
        confirm_data: confirmData,
      },
    });
  }

  try {
    const resp = await api.register({
      nama: fullName,
      username,
      password,
    });
    req.session.registeredName = resp.data.nama;
    return res.redirect('/register/berhasil');
  } catch (err) {
    const mappedErrors = extractFieldErrors(err, { nama: 'full_name' });
    if (err.status === 409) {
      mappedErrors.username = err.message || 'Username sudah digunakan';
    } else if (Object.keys(mappedErrors).length === 0) {
      mappedErrors.username = err.message || 'Pendaftaran gagal';
    }

    return res.status(err.status || 422).render('auth/register', {
      layout: 'layouts/auth',
      authVariant: 'register',
      title: 'Daftar Akun Baru',
      pageScript: '/js/auth.js',
      errors: mappedErrors,
      values: {
        full_name: fullName,
        username,
        password,
        confirm_password: confirmPassword,
        confirm_data: confirmData,
      },
    });
  }
});

/** Halaman Konfirmasi Akun Berhasil Dibuat */
router.get('/register/berhasil', (req, res) => {
  const fullName = (req.session && req.session.registeredName) || 'Pengguna Baru';
  if (req.session && req.session.registeredName) {
    delete req.session.registeredName;
  }

  return res.render('auth/register-success', {
    layout: 'layouts/auth',
    authVariant: 'register',
    title: 'Akun Berhasil Dibuat',
    fullName,
  });
});

/** Keluar dari sesi dan cabut JWT di Backend API */
router.post('/logout', async (req, res) => {
  const token = req.session ? req.session.token : null;
  if (token) {
    try {
      await api.logout(token);
    } catch (_) {
      // Abaikan jika token sudah kadaluwarsa atau server tidak merespons
    }
  }

  if (req.session) {
    return req.session.destroy(() => res.redirect('/login'));
  }
  return res.redirect('/login');
});

module.exports = router;
