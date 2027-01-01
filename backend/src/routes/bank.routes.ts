import { Router } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { listBankApplications, reviewBankApplication, getBankProfile } from '../controllers/bank.controller';
const router = Router();
router.get('/applications', authenticateToken, requireRole(['ADMIN']), listBankApplications);
router.patch('/applications/:id/review', authenticateToken, requireRole(['ADMIN']), reviewBankApplication);
router.get('/me', authenticateToken, requireRole(['BANK']), getBankProfile);
export default router;
