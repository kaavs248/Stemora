
import { Router } from 'express';

import {
  getMyFamilyProfile,
  getFamilyAccessibleSamples,
} from '../controllers/family-member.controller';

import {
  authenticateToken,
  requireRole,
} from '../middleware/auth.middleware';

const router = Router();

router.use(authenticateToken);
router.use(requireRole(['FAMILY_MEMBER']));

router.get('/me', getMyFamilyProfile);
router.get('/samples', getFamilyAccessibleSamples);

export default router;
