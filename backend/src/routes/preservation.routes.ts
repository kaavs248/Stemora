import { Router } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { listApprovedBanks, createPreservationRequest, listPreservationRequests, reviewPreservationRequest } from '../controllers/preservation.controller';
const router = Router();
router.get('/banks', authenticateToken, requireRole(['DONOR']), listApprovedBanks);
router.post('/', authenticateToken, requireRole(['DONOR']), createPreservationRequest);
router.get('/', authenticateToken, requireRole(['DONOR','BANK']), listPreservationRequests);
router.patch('/:id/review', authenticateToken, requireRole(['BANK']), reviewPreservationRequest);
export default router;
