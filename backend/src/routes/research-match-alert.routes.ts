import { Router } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { createResearchMatchAlert, deleteResearchMatchAlert, listResearchMatchAlerts } from '../controllers/research-match-alert.controller';

const router = Router();
router.use(authenticateToken, requireRole(['RESEARCHER']));
router.get('/', listResearchMatchAlerts);
router.post('/', createResearchMatchAlert);
router.delete('/:id', deleteResearchMatchAlert);
export default router;
