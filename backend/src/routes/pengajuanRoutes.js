import { Router } from 'express';
import {
  cancel,
  create,
  detail,
  list,
  verify,
} from '../controllers/pengajuanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const pengajuanRoutes = Router();

pengajuanRoutes.get(
  '/',
  authenticate,
  authorizeRoles('dosen_asisten', 'laboran'),
  list,
);
pengajuanRoutes.post(
  '/',
  authenticate,
  authorizeRoles('dosen_asisten'),
  create,
);
pengajuanRoutes.get(
  '/:id_pengajuan',
  authenticate,
  authorizeRoles('dosen_asisten', 'laboran'),
  detail,
);
pengajuanRoutes.post(
  '/:id_pengajuan/batal',
  authenticate,
  authorizeRoles('dosen_asisten'),
  cancel,
);
pengajuanRoutes.post(
  '/:id_pengajuan/verifikasi',
  authenticate,
  authorizeRoles('laboran'),
  verify,
);

export default pengajuanRoutes;
