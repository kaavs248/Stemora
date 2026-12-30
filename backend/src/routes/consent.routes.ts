import { Router } from 'express';
import {
  getSampleConsent,
  getDonorConsents,
  createConsent,
  updateConsent,
  revokeConsent,
  getConsentHistory,
  reconcileConsent,
  getConsentImpact,
} from '../controllers/consent.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';

const router = Router();

router.get('/donor/:donorId', authenticateToken, requireRole(['DONOR', 'ADMIN']), getDonorConsents);
router.get('/sample/:sampleId/history', authenticateToken, requireRole(['DONOR', 'ADMIN']), getConsentHistory);
router.get('/sample/:sampleId', authenticateToken, requireRole(['DONOR', 'ADMIN']), getSampleConsent);

router.get('/:id/impact', authenticateToken, requireRole(['DONOR']), getConsentImpact);

router.post(
  '/',
  authenticateToken,
  requireRole(['DONOR']),
  createConsent
);

router.patch(
  '/:id',
  authenticateToken,
  requireRole(['DONOR']),
  updateConsent
);

router.post(
  '/:id/revoke',
  authenticateToken,
  requireRole(['DONOR']),
  revokeConsent
);
router.post(
  '/:id/reconcile',
  authenticateToken,
  requireRole(['ADMIN']),
  reconcileConsent,
);
export default router;
