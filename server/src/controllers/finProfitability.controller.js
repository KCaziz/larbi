import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { deleteServiceProfile, minimumRates, profitability, saveServiceProfile } from '../services/finProfitability.service.js';

// R57-1: read by those who read the reports, written by those who produce them.
export const getProfitability = async (req, res) => res.json(await profitability(prisma, await resolveOrganization(prisma, req, 'reports.read'), req.query));
export const putServiceProfile = async (req, res) => res.json(await saveServiceProfile(prisma, await resolveOrganization(prisma, req, 'reports.write'), req.body));
export const postMinimumRates = async (req, res) => res.json(await minimumRates(prisma, await resolveOrganization(prisma, req, 'reports.read'), req.body));
export const removeServiceProfile = async (req, res) => {
  await deleteServiceProfile(prisma, await resolveOrganization(prisma, req, 'reports.write'), req.params.id);
  res.status(204).end();
};
