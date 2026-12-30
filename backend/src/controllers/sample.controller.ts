
import { Response } from 'express';
import { SampleType } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';
import { blockchainService } from '../services/blockchain.service';
import { evaluateAccessPolicy } from '../services/policy.service';
import crypto from 'node:crypto';

// =====================================================
// CREATE SAMPLE — ADMIN ONLY
// Original registration and blockchain logic preserved
// =====================================================

export const createSample = async (req: AuthRequest, res: Response) => {
  try {
    const body: unknown = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Request body must be an object' });
    }

    if (
      Object.keys(body).some(
        (key) => !['donorId', 'sampleType', 'storageLocation'].includes(key),
      )
    ) {
      return res.status(400).json({ error: 'Request contains unsupported fields' });
    }

    const { donorId, sampleType, storageLocation } = body as Record<string, unknown>;

    if (typeof donorId !== 'string' || donorId.trim().length === 0) {
      return res.status(400).json({ error: 'A valid donor ID is required' });
    }

    if (
      typeof sampleType !== 'string' ||
      !Object.values(SampleType).includes(sampleType as SampleType)
    ) {
      return res.status(400).json({ error: 'A valid sample type is required' });
    }

    if (
      typeof storageLocation !== 'string' ||
      storageLocation.trim().length === 0 ||
      storageLocation.trim().length > 255
    ) {
      return res.status(400).json({
        error: 'Storage location must be a non-empty string of at most 255 characters',
      });
    }

    const donor = await prisma.donor.findUnique({
      where: { id: donorId.trim() },
      select: { id: true, donorCode: true },
    });

    if (!donor) {
      return res.status(404).json({ error: 'Donor not found' });
    }

    let sampleCode = '';

    for (let attempt = 0; attempt < 5; attempt++) {
      sampleCode = `SC-${new Date().getFullYear()}-${crypto.randomUUID()
        .replace(/-/g, '')
        .slice(0, 12)
        .toUpperCase()}`;

      try {
        const sample = await prisma.$transaction(async (tx) => {
          const newSample = await tx.sample.create({
            data: {
              sampleCode,
              donorId: donor.id,
              sampleType: sampleType as SampleType,
              storageLocation: storageLocation.trim(),
              currentStatus: 'COLLECTED',
            },
          });

          await tx.lifecycleEvent.create({
            data: {
              sampleId: newSample.id,
              fromStatus: 'COLLECTED',
              toStatus: 'COLLECTED',
              performedBy: req.user?.id || 'system',
              reason: 'Initial sample collection and registration',
            },
          });

          return newSample;
        });

        const result = await blockchainService.registerSample(
          sample.sampleCode,
          donor.donorCode,
          JSON.stringify({
            sampleCode: sample.sampleCode,
            sampleType: sample.sampleType,
            initialStatus: sample.currentStatus,
          }),
        );

        const lifecycleEvent = await prisma.lifecycleEvent.findFirst({
          where: { sampleId: sample.id },
          orderBy: { timestamp: 'asc' },
        });

        if (!lifecycleEvent) {
          console.error(
            `Blockchain registration succeeded for ${sample.sampleCode}, but its initial lifecycle event was not found. Tx: ${result.transactionHash}`,
          );

          return res.status(202).json({
            message:
              'Sample exists in the database and blockchain, but transaction tracking needs reconciliation.',
            sample,
            blockchain: {
              transactionHash: result.transactionHash,
              blockNumber: result.blockNumber,
            },
            reconciliationRequired: true,
          });
        }

        await prisma.lifecycleEvent.update({
          where: { id: lifecycleEvent.id },
          data: { blockchainTxHash: result.transactionHash },
        });

        return res.status(201).json({
          message: 'Sample registered in the database and blockchain',
          sample,
          blockchain: {
            transactionHash: result.transactionHash,
            blockNumber: result.blockNumber,
          },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        if (
          message.toLowerCase().includes('unique constraint') &&
          attempt < 4
        ) {
          continue;
        }

        console.error(
          `Sample registration needs reconciliation for ${sampleCode}:`,
          message,
        );

        return res.status(202).json({
          message:
            'Sample creation may have succeeded in the database, but blockchain registration or transaction tracking failed. Reconciliation is required.',
          sampleCode,
          reconciliationRequired: true,
        });
      }
    }

    return res.status(500).json({
      error: 'Unable to generate a unique sample code',
    });
  } catch (error) {
    console.error('Sample registration failed:', error);

    return res.status(500).json({
      error: 'Unable to register sample',
    });
  }
};

// =====================================================
// GET ALL SAMPLES
// ADMIN: All samples
// DONOR: Own samples
// RESEARCHER: Samples with valid approved grants
// =====================================================

export const getAllSamples = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    const role = req.user?.role;

    if (!userId || !role) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // ADMIN
    if (role === 'ADMIN') {
      const samples = await prisma.sample.findMany({
        include: {
          donor: {
            select: {
              id: true,
              donorCode: true,
            },
          },
          lifecycleEvents: {
            orderBy: { timestamp: 'desc' },
          },
          consents: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json(samples);
    }

    // DONOR
    if (role === 'DONOR') {
      const samples = await prisma.sample.findMany({
        where: {
          donor: {
            userId,
          },
        },
        include: {
          donor: {
            select: {
              id: true,
              donorCode: true,
            },
          },
          lifecycleEvents: {
            orderBy: { timestamp: 'desc' },
          },
          consents: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json(samples);
    }

    // RESEARCHER
    if (role === 'RESEARCHER') {
      const researcher = await prisma.researcher.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (!researcher) {
        return res.status(404).json({
          error: 'Researcher profile not found',
        });
      }

      const grants = await prisma.accessGrant.findMany({
        where: {
          researcherId: researcher.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          permissions: { has: 'READ_METADATA' },
          accessRequest: {
            status: 'APPROVED',
          },
        },
        select: {
          sampleId: true,
          accessRequest: {
            select: {
              purpose: true,
            },
          },
        },
      });

      const permittedSampleIds: string[] = [];

      for (const grant of grants) {
        const policy = await evaluateAccessPolicy(
          grant.sampleId,
          researcher.id,
          grant.accessRequest.purpose,
        );

        if (policy.allowed) {
          permittedSampleIds.push(grant.sampleId);
        }
      }

      const uniqueSampleIds = [...new Set(permittedSampleIds)];

      if (uniqueSampleIds.length === 0) {
        return res.json([]);
      }

      const samples = await prisma.sample.findMany({
        where: {
          id: { in: uniqueSampleIds },
        },
        select: {
          id: true,
          sampleCode: true,
          sampleType: true,
          currentStatus: true,
          storageLocation: true,
          collectionDate: true,
          createdAt: true,
          updatedAt: true,
          donor: {
            select: {
              donorCode: true,
            },
          },
          lifecycleEvents: {
            select: {
              id: true,
              fromStatus: true,
              toStatus: true,
              timestamp: true,
              performedBy: true,
            },
            orderBy: {
              timestamp: 'desc',
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return res.json(samples);
    }

    return res.status(403).json({
      error: 'You are not authorized to view samples',
    });
  } catch (error) {
    console.error('Get all samples error:', error);

    return res.status(500).json({
      error: 'Unable to fetch samples',
    });
  }
};

// =====================================================
// GET SINGLE SAMPLE BY ID
// ADMIN: Full administrative view
// DONOR: Own sample only
// RESEARCHER: Valid approved grant and policy check
// =====================================================

export const getSampleById = async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id;
    const userId = req.user?.id;
    const role = req.user?.role;

    if (typeof id !== 'string' || id.trim().length === 0) {
      return res.status(400).json({ error: 'A valid sample ID is required' });
    }

    if (!userId || !role) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // ADMIN
    if (role === 'ADMIN') {
      const sample = await prisma.sample.findUnique({
        where: { id },
        include: {
          donor: {
            select: {
              id: true,
              donorCode: true,
              user: {
                select: {
                  id: true,
                  email: true,
                },
              },
            },
          },
          lifecycleEvents: {
            orderBy: { timestamp: 'desc' },
          },
          consents: true,
          documents: true,
        },
      });

      if (!sample) {
        return res.status(404).json({ error: 'Sample not found' });
      }

      return res.json(sample);
    }

    // DONOR
    if (role === 'DONOR') {
      const sample = await prisma.sample.findFirst({
        where: {
          id,
          donor: {
            userId,
          },
        },
        include: {
          donor: {
            select: {
              id: true,
              donorCode: true,
            },
          },
          lifecycleEvents: {
            orderBy: { timestamp: 'desc' },
          },
          consents: true,
          documents: true,
        },
      });

      if (!sample) {
        return res.status(404).json({ error: 'Sample not found' });
      }

      return res.json(sample);
    }

    // RESEARCHER
    if (role === 'RESEARCHER') {
      const researcher = await prisma.researcher.findUnique({
        where: { userId },
        select: { id: true },
      });

      if (!researcher) {
        return res.status(404).json({
          error: 'Researcher profile not found',
        });
      }

      const grant = await prisma.accessGrant.findFirst({
        where: {
          sampleId: id,
          researcherId: researcher.id,
          revokedAt: null,
          expiresAt: { gt: new Date() },
          permissions: { has: 'READ_METADATA' },
          accessRequest: {
            status: 'APPROVED',
          },
        },
        select: {
          accessRequest: {
            select: {
              purpose: true,
            },
          },
        },
      });

      if (!grant) {
        return res.status(403).json({
          error: 'You do not have an active access grant for this sample',
        });
      }

      const policy = await evaluateAccessPolicy(
        id,
        researcher.id,
        grant.accessRequest.purpose,
      );

      if (!policy.allowed) {
        return res.status(403).json({
          error: policy.reason || 'Access policy denied this request',
        });
      }

      const sample = await prisma.sample.findUnique({
        where: { id },
        select: {
          id: true,
          sampleCode: true,
          sampleType: true,
          currentStatus: true,
          storageLocation: true,
          collectionDate: true,
          createdAt: true,
          updatedAt: true,
          donor: {
            select: {
              donorCode: true,
            },
          },
          lifecycleEvents: {
            select: {
              id: true,
              fromStatus: true,
              toStatus: true,
              timestamp: true,
              performedBy: true,
            },
            orderBy: {
              timestamp: 'desc',
            },
          },
        },
      });

      if (!sample) {
        return res.status(404).json({ error: 'Sample not found' });
      }

      return res.json(sample);
    }

    return res.status(403).json({
      error: 'You are not authorized to view this sample',
    });
  } catch (error) {
    console.error('Get sample by ID error:', error);

    return res.status(500).json({
      error: 'Unable to fetch sample',
    });
  }
};

// =====================================================
// UPDATE SAMPLE — ADMIN ONLY
// Original validation and update logic preserved
// =====================================================

export const updateSample = async (
  req: AuthRequest,
  res: Response,
) => {
  try {
    const id = req.params.id;

    if (typeof id !== 'string' || id.trim().length === 0) {
      return res.status(400).json({
        error: 'A valid sample ID is required',
      });
    }

    const body: unknown = req.body;

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({
        error: 'Request body must be an object',
      });
    }

    if (
      Object.keys(body).some(
        (key) => !['storageLocation', 'sampleType'].includes(key),
      )
    ) {
      return res.status(400).json({
        error: 'Request contains unsupported fields',
      });
    }

    const { storageLocation, sampleType } = body as Record<string, unknown>;

    if (storageLocation === undefined && sampleType === undefined) {
      return res.status(400).json({
        error: 'Provide storageLocation or sampleType to update',
      });
    }

    if (
      storageLocation !== undefined &&
      (
        typeof storageLocation !== 'string' ||
        storageLocation.trim().length === 0 ||
        storageLocation.trim().length > 255
      )
    ) {
      return res.status(400).json({
        error: 'Storage location must be a non-empty string of at most 255 characters',
      });
    }

    if (
      sampleType !== undefined &&
      (
        typeof sampleType !== 'string' ||
        !Object.values(SampleType).includes(sampleType as SampleType)
      )
    ) {
      return res.status(400).json({
        error: 'A valid sample type is required',
      });
    }

    const updatedSample = await prisma.sample.update({
      where: { id },
      data: {
        ...(storageLocation !== undefined && {
          storageLocation: (storageLocation as string).trim(),
        }),
        ...(sampleType !== undefined && {
          sampleType: sampleType as SampleType,
        }),
      },
    });

    return res.json({
      message: 'Sample updated successfully',
      updatedSample,
    });
  } catch (error: any) {
    if (error.code === 'P2025') {
      return res.status(404).json({
        error: 'Sample not found',
      });
    }

    console.error('Update sample error:', error);

    return res.status(500).json({
      error: 'Unable to update sample',
    });
  }
};
