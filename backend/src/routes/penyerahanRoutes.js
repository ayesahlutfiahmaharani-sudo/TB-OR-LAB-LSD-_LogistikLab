import { Router } from 'express';
import { detail } from '../controllers/penyerahanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const penyerahanRoutes = Router();

penyerahanRoutes.get(
  '/:id_penyerahan',
  authenticate,
  authorizeRoles('laboran', 'dosen_asisten'),
  detail,
);

export default penyerahanRoutes;
