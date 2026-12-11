import { Router } from 'express';
import {
  semesterReport,
  semesterReportExport,
} from '../controllers/laporanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const laporanRoutes = Router();

laporanRoutes.get(
  '/mutasi',
  authenticate,
  authorizeRoles('kepala_lab'),
  semesterReport,
);
laporanRoutes.get(
  '/mutasi/export',
  authenticate,
  authorizeRoles('kepala_lab'),
  semesterReportExport,
);

export default laporanRoutes;
