import { Response } from 'express';
import { SampleType } from '@prisma/client';
import prisma from '../config/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

export const listApprovedBanks = async (_req: AuthRequest, res: Response) => {
  try { return res.json(await prisma.bank.findMany({ where: { verificationStatus: 'VERIFIED' }, select: { id: true, bankCode: true, organization: { select: { name: true } } }, orderBy: { createdAt: 'asc' } })); }
  catch { return res.status(500).json({ error: 'Unable to load banks' }); }
};
export const createPreservationRequest = async (req: AuthRequest, res: Response) => {
  try {
    const { bankId, sampleType, notes } = req.body ?? {};
    if (typeof bankId !== 'string' || typeof sampleType !== 'string' || !Object.values(SampleType).includes(sampleType as SampleType) || (notes !== undefined && (typeof notes !== 'string' || notes.length > 1500))) return res.status(400).json({ error: 'Valid bank and sample type required' });
    const [donor, bank] = await Promise.all([prisma.donor.findUnique({ where: { userId: req.user!.id } }), prisma.bank.findFirst({ where: { id: bankId, verificationStatus: 'VERIFIED' } })]);
    if (!donor) return res.status(404).json({ error: 'Donor profile not found' });
    if (!bank) return res.status(404).json({ error: 'Approved bank not found' });
    const request = await prisma.$transaction(async tx => {
      const item = await tx.preservationRequest.create({ data: { donorId: donor.id, bankId, sampleType: sampleType as SampleType, notes: typeof notes === 'string' ? notes.trim() : null } });
      await tx.auditLog.create({ data: { actorId: req.user!.id, action: 'PRESERVATION_REQUEST_CREATED', entityType: 'PreservationRequest', entityId: item.id } });
      return item;
    });
    return res.status(201).json({ request });
  } catch (error) { console.error(error); return res.status(500).json({ error: 'Unable to submit preservation request' }); }
};
export const listPreservationRequests = async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.role === 'DONOR') {
      const donor = await prisma.donor.findUnique({ where: { userId: req.user.id } });
      if (!donor) return res.status(404).json({ error: 'Donor not found' });
      return res.json(await prisma.preservationRequest.findMany({ where: { donorId: donor.id }, include: { bank: { include: { organization: true } } }, orderBy: { requestedAt: 'desc' } }));
    }
    const bank = await prisma.bank.findUnique({ where: { userId: req.user!.id } });
    if (!bank || bank.verificationStatus !== 'VERIFIED') return res.status(403).json({ error: 'Approved bank required' });
    return res.json(await prisma.preservationRequest.findMany({ where: { bankId: bank.id }, include: { donor: { select: { donorCode: true } } }, orderBy: { requestedAt: 'desc' } }));
  } catch { return res.status(500).json({ error: 'Unable to load requests' }); }
};
export const reviewPreservationRequest = async (req: AuthRequest, res: Response) => {
  try {
    const requestId = req.params.id;
    if (typeof requestId !== 'string' || !requestId.trim()) return res.status(400).json({ error: 'A valid request ID is required' });
    const { decision, decisionReason, appointmentAt } = req.body ?? {};
    if (!['APPROVED','REJECTED'].includes(decision)) return res.status(400).json({ error: 'Decision must be APPROVED or REJECTED' });
    if (decision === 'APPROVED' && (typeof appointmentAt !== 'string' || !Number.isFinite(Date.parse(appointmentAt)) || Date.parse(appointmentAt) <= Date.now())) return res.status(400).json({ error: 'A future appointment is required' });
    const bank = await prisma.bank.findUnique({ where: { userId: req.user!.id } });
    if (!bank || bank.verificationStatus !== 'VERIFIED') return res.status(403).json({ error: 'Approved bank required' });
    const changed = await prisma.$transaction(async tx => {
      const result = await tx.preservationRequest.updateMany({ where: { id: requestId, bankId: bank.id, status: 'PENDING' }, data: { status: decision, reviewedAt: new Date(), reviewedBy: req.user!.id, decisionReason: typeof decisionReason === 'string' ? decisionReason.slice(0,1000) : null, appointmentAt: decision === 'APPROVED' ? new Date(appointmentAt as string) : null } });
      if (result.count !== 1) return false;
      await tx.auditLog.create({ data: { actorId: req.user!.id, action: 'PRESERVATION_REQUEST_' + decision, entityType: 'PreservationRequest', entityId: requestId } });
      return true;
    });
    if (!changed) return res.status(409).json({ error: 'Pending request not found for this bank' });
    return res.json({ request: await prisma.preservationRequest.findUnique({ where: { id: requestId } }) });
  } catch (error) { console.error(error); return res.status(500).json({ error: 'Unable to review request' }); }
};
