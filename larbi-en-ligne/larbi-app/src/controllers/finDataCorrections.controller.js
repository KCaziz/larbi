import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { dataCorrections } from '../services/finDataCorrections.service.js';

// ECR-0005 (2026-12-23): the centre where the data to correct is gathered.
export const getDataCorrections = async (req, res) => res.json(await dataCorrections(prisma, await resolveOrganization(prisma, req, 'corrections.read')));
