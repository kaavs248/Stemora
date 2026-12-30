
import { Router } from 'express';

import {
  getMyFamilyMembers,
  addFamilyMember,
  grantFamilyAccess,
  revokeFamilyAccess,
} from '../controllers/family.controller';

import {
  createFamilyInvitation,
  revokeFamilyInvitation,
} from '../controllers/family-invitation.controller';

import {
  authenticateToken,
  requireRole,
} from '../middleware/auth.middleware';

const router = Router();

router.use(authenticateToken);
router.use(requireRole(['DONOR']));

router.get('/', getMyFamilyMembers);

router.post('/', addFamilyMember);

router.post(
  '/:familyMemberId/access-grants',
  grantFamilyAccess
);

router.patch(
  '/access-grants/:grantId/revoke',
  revokeFamilyAccess
);

// Family invitations
router.post(
  '/:familyMemberId/invitations',
  createFamilyInvitation
);

router.patch(
  '/invitations/:invitationId/revoke',
  revokeFamilyInvitation
);

export default router;
