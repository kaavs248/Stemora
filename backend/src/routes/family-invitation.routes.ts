
import { Router } from 'express';
import {
  acceptFamilyInvitation,
} from '../controllers/family-invitation.controller';

const router = Router();

// Public endpoint: invitation token is the authorization credential.
router.post('/accept', acceptFamilyInvitation);

export default router;
