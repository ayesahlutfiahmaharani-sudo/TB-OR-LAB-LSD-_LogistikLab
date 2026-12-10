import { Router } from 'express';
import {
  create,
  detail,
  list,
} from '../controllers/batchController.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';

const batchRoutes = Router();
const batchReaders = authorizeRoles('laboran', 'kepala_lab');

batchRoutes.get('/', authenticate, batchReaders, list);
batchRoutes.post('/', authenticate, authorizeRoles('laboran'), create);
batchRoutes.get('/:id_batch', authenticate, batchReaders, detail);

export default batchRoutes;
