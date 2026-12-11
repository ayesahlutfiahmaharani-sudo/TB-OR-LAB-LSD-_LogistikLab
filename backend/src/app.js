import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { readFileSync } from 'node:fs';
import swaggerUi from 'swagger-ui-express';
import { parse } from 'yaml';
import { env } from './config/environment.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import bahanRoutes from './routes/bahanRoutes.js';
import batchRoutes from './routes/batchRoutes.js';
import pengajuanRoutes from './routes/pengajuanRoutes.js';
import penyerahanRoutes from './routes/penyerahanRoutes.js';
import peringatanRoutes from './routes/peringatanRoutes.js';
import laporanRoutes from './routes/laporanRoutes.js';
import mutasiRoutes from './routes/mutasiRoutes.js';
import stokRoutes from './routes/stokRoutes.js';

const app = express();
const apiRouter = express.Router();
const openApiSpec = parse(
  readFileSync(new URL('../../docs/api/openapi.yaml', import.meta.url), 'utf8'),
);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || origin === env.CORS_ORIGIN);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }),
);
app.use(express.json({ limit: '1mb' }));

app.get('/health', (req, res) => {
  res.json({
    status: 'success',
    data: { status: 'ok' },
  });
});

app.get('/api-docs/openapi.json', (req, res) => {
  res.json(openApiSpec);
});
app.use(
  '/api-docs',
  (req, res, next) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'",
    );
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, { customSiteTitle: 'LogistikLab API Docs' }),
);

app.use('/api/v1', apiRouter);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/bahan', bahanRoutes);
apiRouter.use('/batch', batchRoutes);
apiRouter.use('/pengajuan', pengajuanRoutes);
apiRouter.use('/penyerahan', penyerahanRoutes);
apiRouter.use('/peringatan', peringatanRoutes);
apiRouter.use('/laporan', laporanRoutes);
apiRouter.use('/mutasi', mutasiRoutes);
apiRouter.use('/', stokRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;