
import { Router } from 'express';
import {
  getAllUsers,
  getUserById,
  updateOrganizationVerificationStatus,
} from '../controllers/user.controller';
import {
  authenticateToken,
  requireRole,
} from '../middleware/auth.middleware';

const router = Router();

router.get(
  '/',
  authenticateToken,
  requireRole(['ADMIN']),
  getAllUsers
);

router.patch(
  '/organizations/:id/status',
  authenticateToken,
  requireRole(['ADMIN']),
  updateOrganizationVerificationStatus
);

router.get(
  '/:id',
  authenticateToken,
  getUserById
);

export default router;
