
import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';

const getActiveGrants = () => ({
  status: 'ACTIVE' as const,
  revokedAt: null,
  OR: [
    { expiresAt: null },
    { expiresAt: { gt: new Date() } },
  ],
});

// GET /api/family-member/me
// A family member can always view their own linked family profile.
// Donor profile information requires VIEW_PROFILE permission.
export const getMyFamilyProfile = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const familyMember = await prisma.familyMember.findUnique({
      where: {
        userId: req.user!.id,
      },
      include: {
        donor: {
          select: {
            donorCode: true,
          },
        },
        accessGrants: {
          where: getActiveGrants(),
          select: {
            permissions: true,
            status: true,
            grantedAt: true,
            expiresAt: true,
          },
        },
      },
    });

    if (!familyMember) {
      return res.status(404).json({
        error: 'No family profile is linked to this account',
      });
    }

    const permissions = [
      ...new Set(
        familyMember.accessGrants.flatMap(
          (grant) => grant.permissions
        )
      ),
    ];

    const canViewDonorProfile =
      permissions.includes('VIEW_PROFILE');

    return res.json({
      familyMember: {
        id: familyMember.id,
        fullName: familyMember.fullName,
        relationship: familyMember.relationship,
      },
      access: {
        permissions,
        grants: familyMember.accessGrants,
      },
      ...(canViewDonorProfile
        ? {
            donor: {
              donorCode: familyMember.donor.donorCode,
            },
          }
        : {}),
    });
  } catch (error) {
    console.error('Family profile error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve family profile',
    });
  }
};

// GET /api/family-member/samples
// Only sample codes and current statuses are exposed.
export const getFamilyAccessibleSamples = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const familyMember = await prisma.familyMember.findUnique({
      where: {
        userId: req.user!.id,
      },
      include: {
        accessGrants: {
          where: getActiveGrants(),
          select: {
            permissions: true,
          },
        },
        donor: {
          select: {
            samples: {
              select: {
                sampleCode: true,
                currentStatus: true,
              },
            },
          },
        },
      },
    });

    if (!familyMember) {
      return res.status(404).json({
        error: 'No family profile is linked to this account',
      });
    }

    const canViewSampleStatus =
      familyMember.accessGrants.some((grant) =>
        grant.permissions.includes('VIEW_SAMPLE_STATUS')
      );

    if (!canViewSampleStatus) {
      return res.status(403).json({
        error: 'You do not have permission to view sample statuses',
      });
    }

    return res.json({
      samples: familyMember.donor.samples,
    });
  } catch (error) {
    console.error('Family sample access error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve accessible sample statuses',
    });
  }
};
