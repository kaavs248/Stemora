import { Response } from 'express';
import { randomUUID } from 'crypto';
import bcrypt from 'bcrypt';
import prisma from '../config/prisma';
import { AuthRequest } from '../middleware/auth.middleware';

export const submitBankApplication = async (req: AuthRequest, res: Response) => {
  try {
    const { email, password, institutionName, registrationNumber, address, contactName, contactPhone } = req.body ?? {};
    if ([email,password,institutionName,registrationNumber,address,contactName,contactPhone].some(v => typeof v !== 'string' || !v.trim())) return res.status(400).json({ error: 'All bank application fields are required' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 8 || password.length > 72 || institutionName.length > 180 || registrationNumber.length > 100 || address.length > 500 || contactName.length > 120 || contactPhone.length > 40) return res.status(400).json({ error: 'Please check the supplied bank application details' });
    const normalizedEmail = email.trim().toLowerCase();
    const exists = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (exists) return res.status(409).json({ error: 'An account already exists for this email' });
    const passwordHash = await bcrypt.hash(password, 10);
    const application = await prisma.$transaction(async tx => {
      const user = await tx.user.create({ data: { email: normalizedEmail, passwordHash, role: 'BANK' } });
      const created = await tx.bankApplication.create({ data: { userId: user.id, institutionName: institutionName.trim(), registrationNumber: registrationNumber.trim(), address: address.trim(), contactName: contactName.trim(), contactPhone: contactPhone.trim() } });
      await tx.auditLog.create({ data: { actorId: user.id, action: 'BANK_APPLICATION_SUBMITTED', entityType: 'BankApplication', entityId: created.id } });
      return created;
    });
    return res.status(201).json({ message: 'Bank application submitted. The account remains inactive until administrator approval.', application: { id: application.id, status: application.status } });
  } catch (error) { console.error('Bank application failed', error); return res.status(500).json({ error: 'Unable to submit bank application' }); }
};

export const listBankApplications = async (_req: AuthRequest, res: Response) => {
  try { return res.json(await prisma.bankApplication.findMany({ include: { user: { select: { email: true } } }, orderBy: { createdAt: 'desc' } })); }
  catch { return res.status(500).json({ error: 'Unable to load bank applications' }); }
};

export const reviewBankApplication = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params; const { decision, note } = req.body ?? {};
    if (typeof id !== 'string' || !id.trim()) return res.status(400).json({ error: 'A valid application ID is required' });
    if (!['APPROVED','REJECTED','NEEDS_INFORMATION'].includes(decision) || (note !== undefined && (typeof note !== 'string' || note.length > 1000))) return res.status(400).json({ error: 'Invalid review decision or note' });
    const application = await prisma.bankApplication.findUnique({ where: { id } });
    if (!application) return res.status(404).json({ error: 'Bank application not found' });
    if (application.status === 'APPROVED' || application.status === 'REJECTED') return res.status(409).json({ error: 'Application already finalised' });
    const result = await prisma.$transaction(async tx => {
      const changed = await tx.bankApplication.updateMany({ where: { id, status: application.status }, data: { status: decision, reviewedAt: new Date(), reviewedBy: req.user!.id, reviewNote: typeof note === 'string' ? note.trim() : null } });
      if (changed.count !== 1) throw new Error('APPLICATION_CHANGED');
      if (decision === 'APPROVED') {
        const organization = await tx.organization.create({ data: { name: application.institutionName, type: 'STEM_CELL_BANK', verificationStatus: 'VERIFIED' } });
        await tx.bank.create({ data: { userId: application.userId, organizationId: organization.id, bankCode: 'BANK-' + randomUUID().toUpperCase(), verificationStatus: 'VERIFIED', approvedAt: new Date(), approvedBy: req.user!.id } });
      }
      await tx.auditLog.create({ data: { actorId: req.user!.id, action: 'BANK_APPLICATION_' + decision, entityType: 'BankApplication', entityId: id } });
      return tx.bankApplication.findUnique({ where: { id } });
    });
    return res.json({ message: 'Bank application reviewed', application: result });
  } catch (error) { if (error instanceof Error && error.message === 'APPLICATION_CHANGED') return res.status(409).json({ error: 'Application changed; reload and retry' }); console.error(error); return res.status(500).json({ error: 'Unable to review bank application' }); }
};

export const getBankProfile = async (req: AuthRequest, res: Response) => {
  const bank = await prisma.bank.findUnique({ where: { userId: req.user!.id }, include: { organization: true } });
  if (!bank) return res.status(403).json({ error: 'Bank is not approved or profile is unavailable' });
  return res.json(bank);
};
