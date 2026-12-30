import { Router } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { submitVerification, getMyVerification, listVerifications, reviewVerification } from '../controllers/verification.controller';

const router = Router();
router.post('/', authenticateToken, requireRole(['DONOR', 'RESEARCHER']), submitVerification);
router.get('/me', authenticateToken, requireRole(['DONOR', 'RESEARCHER']), getMyVerification);
router.get('/', authenticateToken, requireRole(['ADMIN', 'MEDICAL_VERIFIER']), listVerifications);
router.patch('/:id/review', authenticateToken, requireRole(['ADMIN', 'MEDICAL_VERIFIER']), reviewVerification);
export default router;
