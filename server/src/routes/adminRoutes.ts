import { env } from '../config/env';
import { AuthRequest } from '../middleware/authMiddleware';
import { cookieOptions, sessionCookie } from '../utils/jwt';
import { z } from 'zod';
import { validateBody } from '../utils/validators';
import { Router } from 'express';
import {
  getAllUsers,
  updateUserRole,
  toggleUserStatus,
  getAdminOverview,
} from '../controllers/adminController';
import { authenticate } from '../middleware/authMiddleware';
import { roleGuard } from '../middleware/roleGuard';

const router = Router();

// Protect all admin routes with authentication and Admin role guard
router.use(authenticate);
router.use(roleGuard('admin'));
router.use((req: AuthRequest, res, next) => {
  if (env.NODE_ENV === 'production' && req.method === 'PATCH' &&
      (!req.user?.iat || Date.now() / 1000 - req.user.iat > 300)) {
    res.clearCookie(sessionCookie, cookieOptions);
    res.status(401).json({ message: 'Sign in again to change account access.' });
    return;
  }
  next();
});

router.get('/users', getAllUsers);
router.patch('/users/:id/role', validateBody(z.strictObject({ role: z.enum(['citizen','volunteer','authority','admin']) })), updateUserRole);
router.patch('/users/:id/status', validateBody(z.strictObject({ isActive: z.boolean() })), toggleUserStatus);
router.get('/overview', getAdminOverview);

export default router;
