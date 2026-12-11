import { Router } from 'express';
import { listMutations } from '../controllers/laporanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const mutasiRoutes = Router();

mutasiRoutes.get(
  '/',
  authenticate,
  authorizeRoles('laboran', 'kepala_lab'),
  listMutations,
);

export default mutasiRoutes;
