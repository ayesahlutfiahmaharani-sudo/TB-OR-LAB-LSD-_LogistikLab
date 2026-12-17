import { Router } from 'express';
import { exportMutations, listMutations } from '../controllers/laporanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const mutasiRoutes = Router();

mutasiRoutes.get(
  '/',
  authenticate,
  authorizeRoles('laboran', 'kepala_lab'),
  listMutations,
);

mutasiRoutes.get(
  '/export',
  authenticate,
  authorizeRoles('laboran', 'kepala_lab'),
  exportMutations,
);

export default mutasiRoutes;
