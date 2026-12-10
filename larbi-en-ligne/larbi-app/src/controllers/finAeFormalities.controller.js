import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { aeFormalities, tickAeStep, updateAeFormalities } from '../services/finAeFormalities.service.js';

// R42-04: the auto-entrepreneur's formalities — read by its members, kept by those who run the business.
export const getAeFormalities = async (req, res) => res.json(await aeFormalities(prisma, await resolveOrganization(prisma, req, 'formalities.read')));
export const putAeFormalities = async (req, res) => res.json(await updateAeFormalities(prisma, await resolveOrganization(prisma, req, 'formalities.write'), req.body));
export const putAeStep = async (req, res) => res.json(await tickAeStep(prisma, await resolveOrganization(prisma, req, 'formalities.write'), req.params.key, req.body.done));
