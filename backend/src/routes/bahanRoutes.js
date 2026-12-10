import { Router } from 'express';
import {
  create,
  detail,
  list,
  update,
  updateStatus,
} from '../controllers/bahanController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const bahanRoutes = Router();

bahanRoutes.get('/', authenticate, list);
bahanRoutes.post('/', authenticate, authorizeRoles('laboran'), create);
bahanRoutes.get('/:id_bahan', authenticate, detail);
bahanRoutes.put('/:id_bahan', authenticate, authorizeRoles('laboran'), update);
bahanRoutes.patch(
  '/:id_bahan/status',
  authenticate,
  authorizeRoles('laboran'),
  updateStatus,
);

export default bahanRoutes;
