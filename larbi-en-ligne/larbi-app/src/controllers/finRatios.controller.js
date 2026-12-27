import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { ratiosOf, saveRatioLimit } from '../services/finRatios.service.js';

// test.txt E4 (2026-12-22): read by the members who read the finances, the limits kept by those who run them.
export const getRatios = async (req, res) => res.json(await ratiosOf(prisma, await resolveOrganization(prisma, req, 'ratios.read'), { at: typeof req.query.au === 'string' ? req.query.au : undefined }));
export const putRatioLimit = async (req, res) => {
  await saveRatioLimit(prisma, await resolveOrganization(prisma, req, 'ratios.write'), req.params.ratio, req.body);
  res.status(204).end();
};
