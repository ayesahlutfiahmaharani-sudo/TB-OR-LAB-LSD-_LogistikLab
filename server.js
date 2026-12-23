/**
 * Entry point server tunggal LogistikLab (Frontend Express + EJS dan Backend API).
 * Melayani Frontend (/), API (/api/v1), Swagger UI (/api-docs), dan Health (/health)
 * dalam satu port (default: 3000) tanpa mengubah isi folder backend/.
 */

const path = require('path');
const { pathToFileURL } = require('url');
const dotenv = require('dotenv');

// Muat konfigurasi environment root dan backend/.env sebelum modul backend diimpor
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config({
  path: path.join(__dirname, 'backend', '.env'),
  override: true,
});

// Pastikan path sertifikat SSL relatif di backend/.env tetap mengarah ke folder backend/
if (process.env.DB_SSL_CA && !path.isAbsolute(process.env.DB_SSL_CA)) {
  process.env.DB_SSL_CA = path.resolve(__dirname, 'backend', process.env.DB_SSL_CA);
}

const PORT = Number(process.env.PORT || 3000);
if (!process.env.API_BASE_URL) {
  process.env.API_BASE_URL = `http://127.0.0.1:${PORT}/api/v1`;
}

const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const session = require('express-session');

const { attachLocals } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const pemintaRoutes = require('./routes/peminta');
const laboranRoutes = require('./routes/laboran');
const kepalaLabRoutes = require('./routes/kepalaLab');

async function startServer() {
  // Impor modul ESM backend secara dinamis tanpa mengubah file di dalam backend/
  const { pool, verifyDatabaseConnection } = await import(
    pathToFileURL(path.join(__dirname, 'backend', 'src', 'config', 'database.js')).href
  );
  const { default: backendApp } = await import(
    pathToFileURL(path.join(__dirname, 'backend', 'src', 'app.js')).href
  );

  // Shim kompatibilitas TiDB Cloud: alihkan query LIMIT ? ke pool.query agar tidak memicu ER_WRONG_ARGUMENTS
  const rawExecute = pool.execute.bind(pool);
  pool.execute = (sql, values) =>
    typeof sql === 'string' && /\bLIMIT\s+\?/i.test(sql)
      ? pool.query(sql, values)
      : rawExecute(sql, values);

  await verifyDatabaseConnection();

  const app = express();

  // Teruskan route API, Swagger UI, dan Health langsung ke aplikasi backend asli
  app.use((req, res, next) => {
    if (
      req.path === '/health' ||
      req.path === '/api-docs' ||
      req.path.startsWith('/api-docs/') ||
      req.path === '/api/v1' ||
      req.path.startsWith('/api/v1/')
    ) {
      return backendApp(req, res, next);
    }
    return next();
  });

  // Konfigurasi EJS + express-ejs-layouts untuk frontend
  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.set('layout', 'layouts/dashboard');
  app.use(expressLayouts);

  // File statis & parser body form frontend
  app.use(express.static(path.join(__dirname, 'public')));
  app.use(express.urlencoded({ extended: true }));
  app.use(express.json());

  // Konfigurasi session untuk menyimpan profil pengguna & token JWT
  app.use(
    session({
      secret: process.env.SESSION_SECRET || 'logistiklab-frontend-session-secret',
      resave: false,
      saveUninitialized: false,
      cookie: { maxAge: 1000 * 60 * 60 * 8 },
    })
  );

  app.use(attachLocals);

  // Mount router frontend per peran
  app.use('/', authRoutes);
  app.use('/peminta', pemintaRoutes);
  app.use('/laboran', laboranRoutes);
  app.use('/kepala-lab', kepalaLabRoutes);

  // Handler 404 dengan tampilan LogistikLab
  app.use((req, res) => {
    res.status(404).render('errors/404', { layout: false });
  });

  const server = app.listen(PORT, () => {
    console.log(`LogistikLab berjalan di http://localhost:${PORT}`);
    console.log(`- Frontend   : http://localhost:${PORT}`);
    console.log(`- Backend API: http://localhost:${PORT}/api/v1`);
    console.log(`- Swagger UI : http://localhost:${PORT}/api-docs/`);
  });

  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      console.error(`Port ${PORT} sudah digunakan oleh proses lain. Hentikan proses tersebut terlebih dahulu.`);
    } else {
      console.error('Error server HTTP:', err);
    }
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server LogistikLab:', err);
  process.exit(1);
});
