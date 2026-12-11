import { Router } from 'express';
import { semesterReport } from '../controllers/laporanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const laporanRoutes = Router();

laporanRoutes.get(
  '/mutasi',
  authenticate,
  authorizeRoles('kepala_lab'),
  semesterReport,
);

export default laporanRoutes;
