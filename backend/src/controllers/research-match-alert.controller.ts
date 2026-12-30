import { Response } from 'express';
import { SampleStatus, SampleType } from '@prisma/client';
import { AuthRequest } from '../middleware/auth.middleware';
import prisma from '../config/prisma';

const validEnum = (value: unknown, values: object) =>
  typeof value === 'string' && Object.values(values).includes(value);

const getResearcherId = async (userId: string) => {
  const researcher = await prisma.researcher.findUnique({ where: { userId }, select: { id: true } });
  return researcher?.id ?? null;
};

export const listResearchMatchAlerts = async (req: AuthRequest, res: Response) => {
  try {
    const researcherId = await getResearcherId(req.user!.id);
    if (!researcherId) return res.status(404).json({ error: 'Researcher profile not found' });
    const alerts = await prisma.researchMatchAlert.findMany({ where: { researcherId }, orderBy: { createdAt: 'desc' } });
    const results = await Promise.all(alerts.map(async (alert) => {
      const matches = await prisma.sample.findMany({
        where: {
          ...(alert.sampleType ? { sampleType: alert.sampleType } : {}),
          ...(alert.status ? { currentStatus: alert.status } : {}),
          consents: { some: { status: 'ACTIVE', researchAllowed: true, blockchainSyncStatus: 'SYNCED' } },
        },
        select: { id: true, sampleCode: true, sampleType: true, currentStatus: true },
        orderBy: { createdAt: 'desc' },
      });
      return { ...alert, matches };
    }));
    return res.json(results);
  } catch (error) {
    console.error('Unable to list research match alerts', error);
    return res.status(500).json({ error: 'Unable to list research match alerts' });
  }
};

export const createResearchMatchAlert = async (req: AuthRequest, res: Response) => {
  try {
    const { sampleType, status } = req.body ?? {};
    if (sampleType !== null && sampleType !== undefined && !validEnum(sampleType, SampleType)) {
      return res.status(400).json({ error: 'Invalid sample type' });
    }
    if (status !== null && status !== undefined && !validEnum(status, SampleStatus)) {
      return res.status(400).json({ error: 'Invalid sample status' });
    }
    if (!sampleType && !status) return res.status(400).json({ error: 'Choose a sample type or status' });
    const researcherId = await getResearcherId(req.user!.id);
    if (!researcherId) return res.status(404).json({ error: 'Researcher profile not found' });
    const alert = await prisma.researchMatchAlert.create({ data: { researcherId, sampleType: sampleType ?? null, status: status ?? null } });
    return res.status(201).json(alert);
  } catch (error) {
    console.error('Unable to create research match alert', error);
    return res.status(500).json({ error: 'Unable to create research match alert' });
  }
};

export const deleteResearchMatchAlert = async (req: AuthRequest, res: Response) => {
  try {
    const researcherId = await getResearcherId(req.user!.id);
    if (!researcherId) return res.status(404).json({ error: 'Researcher profile not found' });
    const result = await prisma.researchMatchAlert.deleteMany({ where: { id: req.params.id, researcherId } });
    if (result.count !== 1) return res.status(404).json({ error: 'Research match alert not found' });
    return res.json({ message: 'Research match alert deleted' });
  } catch (error) {
    console.error('Unable to delete research match alert', error);
    return res.status(500).json({ error: 'Unable to delete research match alert' });
  }
};
