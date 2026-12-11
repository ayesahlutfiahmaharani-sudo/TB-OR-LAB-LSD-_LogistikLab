import { Router } from 'express';
import {
  createPengembalianController,
  createPenyesuaianController,
  listPengembalianController,
  listPenyesuaianController,
} from '../controllers/stokController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const stokRoutes = Router();

stokRoutes.get(
  '/penyesuaian-stok',
  authenticate,
  authorizeRoles('laboran', 'kepala_lab'),
  listPenyesuaianController,
);
stokRoutes.post(
  '/penyesuaian-stok',
  authenticate,
  authorizeRoles('laboran'),
  createPenyesuaianController,
);
stokRoutes.get(
  '/pengembalian',
  authenticate,
  authorizeRoles('laboran'),
  listPengembalianController,
);
stokRoutes.post(
  '/pengembalian',
  authenticate,
  authorizeRoles('laboran'),
  createPengembalianController,
);

export default stokRoutes;
