import facilityRoutes from './facilities';
import { Router } from 'express';
import { getMapIncidents } from '../controllers/mapController';
import { authenticate } from '../middleware/authMiddleware';

const router = Router();

router.use(facilityRoutes);
router.get('/incidents', authenticate, getMapIncidents);

export default router;
