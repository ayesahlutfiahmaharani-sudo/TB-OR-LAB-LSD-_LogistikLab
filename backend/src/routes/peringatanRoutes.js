import { Router } from 'express';
import {
  expiryWarnings,
  lowStock,
} from '../controllers/peringatanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const peringatanRoutes = Router();

peringatanRoutes.get(
  '/stok-menipis',
  authenticate,
  authorizeRoles('kepala_lab', 'laboran'),
  lowStock,
);
peringatanRoutes.get(
  '/kedaluwarsa',
  authenticate,
  authorizeRoles('laboran'),
  expiryWarnings,
);

export default peringatanRoutes;
