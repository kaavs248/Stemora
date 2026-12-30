import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';


export const getAllUsers = async (req: AuthRequest, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        createdAt: true,
        donor: true,
        researcher: true,
      },
    });

    return res.json(users);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
};


export const getUserById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !id.trim()) {
      return res.status(400).json({ error: 'A valid user ID is required' });
    }

    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // ADMIN can view any user; other roles can only view themselves.
    if (req.user.role !== 'ADMIN' && req.user.id !== id) {
      return res.status(403).json({
        error: 'You are not authorized to view this user',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      include: {
        donor: true,
        researcher: {
          include: {
            organization: true,
          },
        },
      },
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { passwordHash, ...userData } = user;

    return res.json(userData);
  } catch (error) {
    console.error('Get user error:', error);

    return res.status(500).json({
      error: 'Unable to retrieve user',
    });
  }
};


import { VerificationStatus } from '@prisma/client';

export const updateOrganizationVerificationStatus = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || id.trim().length === 0) {
      return res.status(400).json({
        error: 'A valid organization ID is required',
      });
    }

    const body: unknown = req.body;

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      !Object.prototype.hasOwnProperty.call(body, 'verificationStatus')
    ) {
      return res.status(400).json({
        error: 'Provide only a verificationStatus field',
      });
    }

    const { verificationStatus } = body as {
      verificationStatus?: unknown;
    };

    if (
      typeof verificationStatus !== 'string' ||
      !Object.values(VerificationStatus).includes(
        verificationStatus as VerificationStatus
      )
    ) {
      return res.status(400).json({
        error: 'A valid verification status is required',
      });
    }

    const current = await prisma.organization.findUnique({
      where: { id },
    });

    if (!current) {
      return res.status(404).json({
        error: 'Organization not found',
      });
    }

    const update = await prisma.organization.updateMany({
      where: {
        id,
        verificationStatus: current.verificationStatus,
      },
      data: {
        verificationStatus: verificationStatus as VerificationStatus,
      },
    });

    if (update.count !== 1) {
      return res.status(409).json({
        error:
          'Organization verification status changed during this update; reload and retry',
      });
    }

    const updated = await prisma.organization.findUniqueOrThrow({
      where: { id },
    });

    return res.json({
      message: 'Organization status updated',
      updated,
    });
  } catch {
    return res.status(500).json({
      error: 'Unable to update organization verification status',
    });
  }
};
