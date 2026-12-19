import { env } from '../config/env';
import { queryGuard } from '../middleware/queryGuard';
import locationRoutes from './locationRoutes';
import chatbotRoutes from './chatbotRoutes';
import { Router } from 'express';
import logisticsRoutes from './logisticsRoutes';
import authRoutes from './authRoutes';
import incidentRoutes from './incidentRoutes';
import volunteerRoutes from './volunteerRoutes';
import volunteerRequestRoutes from './volunteerRequestRoutes';
import assignmentRoutes from './assignmentRoutes';
import mapRoutes from './mapRoutes';
import shelterRoutes from './shelterRoutes';
import resourceRoutes from './resourceRoutes';
import notificationRoutes from './notificationRoutes';
import analyticsRoutes from './analyticsRoutes';
import adminRoutes from './adminRoutes';

const router = Router();
router.use((req, res, next) => {
  if (!['GET','HEAD','OPTIONS'].includes(req.method)) {
    const origin = req.headers.origin;
    if (req.headers['sec-fetch-site'] === 'cross-site') {
      res.status(403).json({message:'Cross-site requests are not allowed.'});
      return;
    }
    if (req.headers['content-type'] && !req.is('application/json') && req.headers['content-length'] !== '0') {
      res.status(415).json({message:'Send a JSON request.'});
      return;
    }
    if ((origin && origin !== env.CLIENT_URL) || (req.headers.cookie && !origin)) {
      res.status(403).json({message:'Untrusted request origin.'});
      return;
    }
  }
  next();
});
router.use(queryGuard);

router.use('/locations', locationRoutes);
router.use('/chatbot', chatbotRoutes);
router.use('/logistics', logisticsRoutes);
router.use('/auth', authRoutes);
router.use('/incidents', incidentRoutes);
router.use('/volunteers', volunteerRoutes);
router.use('/volunteer-requests', volunteerRequestRoutes);
router.use('/assignments', assignmentRoutes);
router.use('/map', mapRoutes);
router.use('/shelters', shelterRoutes);
router.use('/resources', resourceRoutes);
router.use('/notifications', notificationRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/admin', adminRoutes);

export { router as apiRoutes };
