import { Response } from 'express';
import { FamilyAccessStatus } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value);

const ALLOWED_PERMISSIONS = [
  'VIEW_PROFILE',
  'VIEW_SAMPLE_STATUS',
] as const;

export const getMyFamilyMembers = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const donor = await prisma.donor.findUnique({
      where: { userId },
      select: {
        id: true,
        familyMembers: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            fullName: true,
            relationship: true,
            userId: true,
            createdAt: true,
            accessGrants: {
              orderBy: { grantedAt: 'desc' },
              select: {
                id: true,
                permissions: true,
                status: true,
                grantedAt: true,
                expiresAt: true,
                revokedAt: true,
              },
            },
            invitations: {
              orderBy: { createdAt: 'desc' },
              take: 5,
              select: {
                id: true,
                email: true,
                expiresAt: true,
                acceptedAt: true,
                revokedAt: true,
              },
            },
          },
        },
      },
    });

    if (!donor) {
      return res.status(404).json({
        error: 'Donor profile not found',
      });
    }

    return res.json(donor.familyMembers);
  } catch (error) {
    console.error('Get family members error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve family members',
    });
  }
};

export const addFamilyMember = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(req.body).some(
        (key) => !['fullName', 'relationship'].includes(key)
      )
    ) {
      return res.status(400).json({
        error: 'Unsupported request fields',
      });
    }

    const { fullName, relationship } = req.body;

    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      fullName.trim().length > 120
    ) {
      return res.status(400).json({
        error: 'Full name must be between 2 and 120 characters',
      });
    }

    if (
      typeof relationship !== 'string' ||
      relationship.trim().length < 2 ||
      relationship.trim().length > 60
    ) {
      return res.status(400).json({
        error: 'A valid family relationship is required',
      });
    }

    const donor = await prisma.donor.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!donor) {
      return res.status(404).json({
        error: 'Donor profile not found',
      });
    }

    const member = await prisma.$transaction(async (tx) => {
      const created = await tx.familyMember.create({
        data: {
          donorId: donor.id,
          fullName: fullName.trim(),
          relationship: relationship.trim(),
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'FAMILY_MEMBER_CREATED',
          entityType: 'FAMILY_MEMBER',
          entityId: created.id,
          metadata: {
            donorId: donor.id,
            relationship: created.relationship,
          },
        },
      });

      return created;
    });

    return res.status(201).json({
      message: 'Family member added successfully',
      familyMember: member,
    });
  } catch (error) {
    console.error('Add family member error:', error);

    return res.status(500).json({
      error: 'Unable to add family member',
    });
  }
};

export const grantFamilyAccess = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const { familyMemberId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!isRecord(req.body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(req.body).some(
        (key) => !['permissions', 'expiresAt'].includes(key)
      )
    ) {
      return res.status(400).json({
        error: 'Unsupported request fields',
      });
    }

    const { permissions, expiresAt } = req.body;

    if (
      !Array.isArray(permissions) ||
      permissions.length === 0 ||
      !permissions.every(
        (permission) =>
          typeof permission === 'string' &&
          (ALLOWED_PERMISSIONS as readonly string[]).includes(permission)
      ) ||
      new Set(permissions).size !== permissions.length
    ) {
      return res.status(400).json({
        error: 'Provide valid, unique access permissions',
        allowedPermissions: ALLOWED_PERMISSIONS,
      });
    }

    let expiry: Date | null = null;

    if (expiresAt !== undefined && expiresAt !== null) {
      if (typeof expiresAt !== 'string') {
        return res.status(400).json({
          error: 'expiresAt must be a valid date string',
        });
      }

      expiry = new Date(expiresAt);

      if (
        Number.isNaN(expiry.getTime()) ||
        expiry.getTime() <= Date.now()
      ) {
        return res.status(400).json({
          error: 'Access expiry must be a future date',
        });
      }
    }

    const member = await prisma.familyMember.findFirst({
      where: {
        id: familyMemberId,
        donor: { userId },
      },
      select: { id: true },
    });

    if (!member) {
      return res.status(404).json({
        error: 'Family member not found under your donor profile',
      });
    }

    const grant = await prisma.$transaction(async (tx) => {
      const created = await tx.familyAccessGrant.create({
        data: {
          familyMemberId: member.id,
          authorizedByUserId: userId,
          permissions: permissions as string[],
          expiresAt: expiry,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'FAMILY_ACCESS_GRANTED',
          entityType: 'FAMILY_ACCESS_GRANT',
          entityId: created.id,
          metadata: {
            familyMemberId: member.id,
            permissions: permissions as string[],
            expiresAt: expiry?.toISOString() ?? null,
          },
        },
      });

      return created;
    });

    return res.status(201).json({
      message: 'Family access granted successfully',
      accessGrant: grant,
    });
  } catch (error) {
    console.error('Grant family access error:', error);

    return res.status(500).json({
      error: 'Unable to grant family access',
    });
  }
};

export const revokeFamilyAccess = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const userId = req.user?.id;
    const { grantId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const grant = await prisma.familyAccessGrant.findFirst({
      where: {
        id: grantId,
        familyMember: {
          donor: { userId },
        },
      },
      select: {
        id: true,
        status: true,
        familyMemberId: true,
      },
    });

    if (!grant) {
      return res.status(404).json({
        error: 'Access grant not found',
      });
    }

    if (grant.status !== FamilyAccessStatus.ACTIVE) {
      return res.status(409).json({
        error: 'Access grant is not active',
      });
    }

    const revoked = await prisma.$transaction(async (tx) => {
      const update = await tx.familyAccessGrant.updateMany({
        where: {
          id: grant.id,
          status: FamilyAccessStatus.ACTIVE,
        },
        data: {
          status: FamilyAccessStatus.REVOKED,
          revokedAt: new Date(),
        },
      });

      if (update.count !== 1) {
        throw new Error('ACCESS_GRANT_ALREADY_CHANGED');
      }

      const updated = await tx.familyAccessGrant.findUniqueOrThrow({
        where: { id: grant.id },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'FAMILY_ACCESS_REVOKED',
          entityType: 'FAMILY_ACCESS_GRANT',
          entityId: grant.id,
          metadata: {
            familyMemberId: grant.familyMemberId,
          },
        },
      });

      return updated;
    });

    return res.json({
      message: 'Family access revoked successfully',
      accessGrant: revoked,
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === 'ACCESS_GRANT_ALREADY_CHANGED'
    ) {
      return res.status(409).json({
        error: 'Access grant changed concurrently; reload and retry',
      });
    }

    console.error('Revoke family access error:', error);

    return res.status(500).json({
      error: 'Unable to revoke family access',
    });
  }
};