import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import crypto from 'crypto';
import prisma from '../config/prisma';

// Upload document metadata and compute file hash
export const uploadDocumentRecord = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const body: unknown = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'Request body must be an object' });
    }
    if (Object.keys(body).some((key) => !['sampleId', 'documentType', 'filePath'].includes(key))) {
      return res.status(400).json({ error: 'Request contains unsupported fields' });
    }
    const { sampleId, documentType, filePath } = body as Record<string, unknown>;
    if (typeof sampleId !== 'string' || sampleId.trim().length === 0) {
      return res.status(400).json({ error: 'A valid sample ID is required' });
    }
    if (typeof documentType !== 'string' || documentType.trim().length === 0 || documentType.trim().length > 100) {
      return res.status(400).json({ error: 'Document type must be a non-empty string of at most 100 characters' });
    }
    if (typeof filePath !== 'string' || filePath.trim().length === 0 || filePath.trim().length > 2048) {
      return res.status(400).json({ error: 'File path must be a non-empty string of at most 2048 characters' });
    }
    const userId = req.user?.id || 'system';

    // Verify sample exists
    const sample = await prisma.sample.findUnique({
      where: { id: sampleId.trim() },
    });

    if (!sample) {
      return res.status(404).json({
        error: 'Sample not found',
      });
    }

    // Generate SHA-256 provenance hash
    const fileHash = crypto
      .createHash('sha256')
      .update(filePath.trim())
      .digest('hex');

    const document = await prisma.$transaction(async (tx) => {
      const record = await tx.document.create({
        data: {
          sampleId: sampleId.trim(),
          documentType: documentType.trim(),
          filePath: filePath.trim(),
          fileHash,
          uploadedBy: userId,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: 'DOCUMENT_UPLOADED',
          entityType: 'Document',
          entityId: record.id,
          metadata: {
            documentType: documentType.trim(),
            fileHash,
          },
        },
      });
      return record;
    });

    return res.status(201).json({
      message: 'Document registered successfully',
      document,
    });
  } catch {
    return res.status(500).json({ error: 'Unable to register document' });
  }
};

// Get all documents for a specific sample
export const getSampleDocuments = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const { sampleId } = req.params;
    if (typeof sampleId !== 'string' || sampleId.trim().length === 0) {
      return res.status(400).json({ error: 'A valid sample ID is required' });
    }

    const sample = await prisma.sample.findUnique({
      where: { id: sampleId.trim() },
      select: {
        id: true,
        bankId: true,
        donor: { select: { userId: true } },
      },
    });
    if (!sample) return res.status(404).json({ error: 'Sample not found' });

    const userId = req.user?.id;
    const role = req.user?.role;
    if (!userId || !role) return res.status(401).json({ error: 'Authentication required' });

    let allowed = role === 'ADMIN' || (role === 'DONOR' && sample.donor.userId === userId);

    if (role === 'BANK') {
      const bank = await prisma.bank.findUnique({
        where: { userId },
        select: { id: true, verificationStatus: true },
      });
      allowed = !!bank && bank.verificationStatus === 'VERIFIED' && sample.bankId === bank.id;
    }

    if (role === 'RESEARCHER') {
      const researcher = await prisma.researcher.findUnique({
        where: { userId },
        select: { id: true },
      });
      if (researcher) {
        const grant = await prisma.accessGrant.findFirst({
          where: {
            sampleId: sample.id,
            researcherId: researcher.id,
            revokedAt: null,
            expiresAt: { gt: new Date() },
            permissions: { has: 'READ_METADATA' },
            accessRequest: { status: 'APPROVED' },
          },
          select: { accessRequest: { select: { purpose: true } } },
        });
        if (grant) {
          const { evaluateAccessPolicy } = await import('../services/policy.service.js');
          const policy = await evaluateAccessPolicy(sample.id, researcher.id, grant.accessRequest.purpose);
          allowed = policy.allowed;
        }
      }
    }

    if (!allowed) return res.status(403).json({ error: 'You are not authorized to view documents for this sample' });

    const documents = await prisma.document.findMany({
      where: { sampleId: sample.id },
      orderBy: { uploadedAt: 'desc' },
    });

    return res.json(documents);
  } catch {
    return res.status(500).json({ error: 'Unable to retrieve sample documents' });
  }
};
