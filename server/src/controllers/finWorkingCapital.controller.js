import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { recordSnapshot, workingCapital } from '../services/finWorkingCapital.service.js';

// ECR-0084 / ECR-0122: the working capital.
export const getWorkingCapital = async (req, res) => res.json(await workingCapital(prisma, await resolveOrganization(prisma, req, 'workingcap.read'), req.query));
export const postWcSnapshot = async (req, res) => res.status(201).json({ releve: await recordSnapshot(prisma, await resolveOrganization(prisma, req, 'workingcap.write'), req.body) });
