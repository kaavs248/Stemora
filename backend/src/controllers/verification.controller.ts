import { createHash, randomUUID } from 'crypto';
import { Response } from 'express';
import { ApplicantType, ApplicantVerificationStatus } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';
import { blockchainService } from '../services/blockchain.service';

const hashRecord = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export const submitVerification = async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId || !isRecord(req.body)) return res.status(400).json({ error: 'A valid request body is required' });
    const { applicantType, institutionName, documents } = req.body;
    if (!Object.values(ApplicantType).includes(applicantType as ApplicantType)) return res.status(400).json({ error: 'applicantType must be RESEARCHER or PATIENT' });
    const applicantKind = applicantType as ApplicantType;
    if ((applicantKind === 'RESEARCHER' && req.user?.role !== 'RESEARCHER') || (applicantKind === 'PATIENT' && req.user?.role !== 'DONOR')) {
      return res.status(403).json({ error: 'Applicant type does not match this account role' });
    }
    if (!Array.isArray(documents) || documents.length < 1 || documents.length > 8 ||
      !documents.every((item) => isRecord(item) && typeof item.documentType === 'string' && item.documentType.length <= 60 &&
        typeof item.fileHash === 'string' && /^[a-f0-9]{64}$/i.test(item.fileHash) &&
        typeof item.storageKey === 'string' && item.storageKey.length >= 8 && item.storageKey.length <= 500)) {
      return res.status(400).json({ error: 'Submit 1–8 document references with SHA-256 hashes and private storage keys' });
    }
    if (applicantKind === 'RESEARCHER' && (typeof institutionName !== 'string' || institutionName.trim().length < 2 || institutionName.length > 160)) {
      return res.status(400).json({ error: 'Researcher institution name is required' });
    }
    const existing = await prisma.applicantVerification.findFirst({
      where: { userId, status: { in: ['SUBMITTED', 'IDENTITY_VERIFIED', 'MEDICAL_CLEARED'] } },
      orderBy: { submittedAt: 'desc' },
    });
    if (existing) return res.status(409).json({ error: 'An application is already awaiting review' });
    const cleanDocs = documents.map((item) => ({ documentType: (item as any).documentType, fileHash: (item as any).fileHash.toLowerCase(), storageKey: (item as any).storageKey }));
    const created = await prisma.$transaction(async (tx) => {
      if (applicantKind === 'RESEARCHER') {
        const existingProfile = await tx.researcher.findUnique({ where: { userId } });
        if (!existingProfile) {
          const organization = await tx.organization.create({
            data: { name: (institutionName as string).trim(), type: 'RESEARCH_INSTITUTION' },
          });
          await tx.researcher.create({
            data: { userId, researcherCode: 'RES-' + randomUUID().toUpperCase(), organizationId: organization.id },
          });
        }
      }
      const resubmission = await tx.applicantVerification.findFirst({
        where: { userId, status: 'NEEDS_INFORMATION' }, orderBy: { submittedAt: 'desc' },
      });
      const data = {
        applicantType: applicantKind,
        institutionName: typeof institutionName === 'string' ? institutionName.trim() : null,
        status: 'SUBMITTED' as const,
        documentHashes: cleanDocs.map(({ documentType, fileHash }) => ({ documentType, fileHash })),
        privateStorageKeys: cleanDocs.map(({ documentType, storageKey }) => ({ documentType, storageKey })),
        submittedAt: new Date(), reviewedAt: null, reviewedBy: null, reviewNote: null, blockchainTxHash: null,
      };
      if (resubmission) {
        return tx.applicantVerification.update({ where: { id: resubmission.id }, data,
          select: { id: true, applicantType: true, status: true, submittedAt: true } });
      }
      return tx.applicantVerification.create({ data: { userId, ...data },
        select: { id: true, applicantType: true, status: true, submittedAt: true } });
    });
    await prisma.auditLog.create({ data: { actorId: userId, action: 'APPLICANT_VERIFICATION_SUBMITTED', entityType: 'ApplicantVerification', entityId: created.id,
      metadata: { applicantType: applicantKind, documentCount: cleanDocs.length } } });
    return res.status(201).json({ message: 'Verification application submitted', application: created });
  } catch (error) {
    console.error('Verification submission failed', error);
    return res.status(500).json({ error: 'Unable to submit verification application' });
  }
};

export const getMyVerification = async (req: AuthRequest, res: Response) => {
  try {
    const application = await prisma.applicantVerification.findFirst({
      where: { userId: req.user!.id }, orderBy: { submittedAt: 'desc' },
      select: { id: true, applicantType: true, status: true, institutionName: true, submittedAt: true, reviewedAt: true, reviewNote: true, blockchainTxHash: true },
    });
    return res.json({ application });
  } catch { return res.status(500).json({ error: 'Unable to retrieve verification status' }); }
};

export const listVerifications = async (req: AuthRequest, res: Response) => {
  try {
    const applications = await prisma.applicantVerification.findMany({
      where: req.user?.role === 'MEDICAL_VERIFIER' ? { applicantType: 'PATIENT' } : {},
      orderBy: { submittedAt: 'desc' },
      select: { id: true, userId: true, applicantType: true, status: true, institutionName: true, submittedAt: true, reviewedAt: true, reviewedBy: true, reviewNote: true,
        user: { select: { email: true } } },
    });
    return res.json(applications);
  } catch { return res.status(500).json({ error: 'Unable to list verification applications' }); }
};

export const reviewVerification = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (typeof id !== 'string' || id.length === 0) return res.status(400).json({ error: 'A valid application ID is required' });
    const { decision, note } = req.body ?? {};
    const allowed = ['IDENTITY_VERIFIED', 'MEDICAL_CLEARED', 'APPROVED', 'REJECTED', 'NEEDS_INFORMATION'];
    if (typeof decision !== 'string' || !allowed.includes(decision) || (note !== undefined && (typeof note !== 'string' || note.length > 1000))) {
      return res.status(400).json({ error: 'Provide a valid decision and optional note (max 1000 characters)' });
    }
    if (decision === 'MEDICAL_CLEARED' && req.user?.role !== 'MEDICAL_VERIFIER') {
      return res.status(403).json({ error: 'Only an authorized medical verifier can record medical clearance' });
    }
    if (decision !== 'MEDICAL_CLEARED' && req.user?.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Only an administrator can make this decision' });
    }
    const reviewDecision = decision as ApplicantVerificationStatus;
    const application = await prisma.applicantVerification.findUnique({ where: { id } });
    if (!application) return res.status(404).json({ error: 'Application not found' });
    if (['APPROVED', 'REJECTED'].includes(application.status)) return res.status(409).json({ error: 'This application is already finalised' });
    if (decision === 'APPROVED' && application.applicantType === 'PATIENT' && application.status !== 'MEDICAL_CLEARED') {
      return res.status(409).json({ error: 'Patient application requires identity verification and medical clearance before final approval' });
    }
    if (decision === 'APPROVED' && application.applicantType === 'RESEARCHER' && application.status !== 'IDENTITY_VERIFIED') {
      return res.status(409).json({ error: 'Researcher identity must be verified before final approval' });
    }
    if (decision === 'MEDICAL_CLEARED' && application.applicantType !== 'PATIENT') return res.status(400).json({ error: 'Medical clearance applies only to patient applications' });
    if (decision === 'MEDICAL_CLEARED' && application.status !== 'IDENTITY_VERIFIED') return res.status(409).json({ error: 'Patient identity must be verified before medical clearance' });
    if (decision === 'IDENTITY_VERIFIED' && !['RESEARCHER', 'PATIENT'].includes(application.applicantType)) return res.status(400).json({ error: 'Unsupported applicant type' });

    const reviewNote = typeof note === 'string' ? note.trim() : null;
    const proof = { applicationId: application.id, applicantType: application.applicantType, decision, reviewerId: req.user!.id, reviewNoteHash: reviewNote ? hashRecord(reviewNote) : null, documentHashes: application.documentHashes };
    let blockchainTxHash: string;
    try {
      const chain = await blockchainService.recordAudit('APPLICANT_' + decision, application.id, JSON.stringify(proof));
      blockchainTxHash = chain.transactionHash;
    } catch (error) {
      console.error('Blockchain verification proof failed', error);
      return res.status(503).json({ error: 'Blockchain proof could not be confirmed; application status was not changed. Retry later.' });
    }
    const updated = await prisma.$transaction(async (tx) => {
      const changed = await tx.applicantVerification.updateMany({
        where: { id, status: application.status },
        data: { status: reviewDecision, reviewedAt: new Date(), reviewedBy: req.user!.id, reviewNote, blockchainTxHash },
      });
      if (changed.count !== 1) throw new Error('APPLICATION_CHANGED');
      if (reviewDecision === 'APPROVED' && application.applicantType === 'RESEARCHER') {
        await tx.researcher.updateMany({ where: { userId: application.userId }, data: { verificationStatus: 'VERIFIED' } });
      }
      await tx.auditLog.create({ data: { actorId: req.user!.id, action: 'APPLICANT_' + reviewDecision, entityType: 'ApplicantVerification', entityId: id, blockchainTxHash,
        metadata: { applicantType: application.applicantType, proofHash: hashRecord(proof), reviewNoteHash: proof.reviewNoteHash } } });
      return tx.applicantVerification.findUnique({ where: { id }, select: { id: true, applicantType: true, status: true, reviewedAt: true, reviewNote: true, blockchainTxHash: true } });
    });
    return res.json({ message: 'Verification review recorded', application: updated });
  } catch (error) {
    if (error instanceof Error && error.message === 'APPLICATION_CHANGED') return res.status(409).json({ error: 'Application changed during review; reload and retry' });
    console.error('Verification review failed', error);
    return res.status(500).json({ error: 'Unable to review application' });
  }
};
