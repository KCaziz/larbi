import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createDecision, createExperiment, createSegment, deleteAcquisition, deleteDecision, deleteExperiment, deleteSegment, saveAcquisition, startupLab, updateDecision, updateExperiment, updateSegment } from '../services/finStartupLab.service.js';

// R56-11: the startup's learning loop. Read by every member, written by those who carry the project
// (the same permissions as the validation workshop).
const read = (req) => resolveOrganization(prisma, req, 'validation.read');
const write = (req) => resolveOrganization(prisma, req, 'validation.write');
const created = (service) => async (req, res) => res.status(201).json({ id: await service(prisma, await write(req), req.body) });
const changed = (service) => async (req, res) => {
  await service(prisma, await write(req), req.params.id, req.body);
  res.status(204).end();
};
const removed = (service) => async (req, res) => {
  await service(prisma, await write(req), req.params.id);
  res.status(204).end();
};

export const getStartupLab = async (req, res) => res.json(await startupLab(prisma, await read(req), { modele: typeof req.query.modele === 'string' ? req.query.modele : null, indicateur: typeof req.query.indicateur === 'string' ? req.query.indicateur : null }));
export const postSegment = created(createSegment);
export const putSegment = changed(updateSegment);
export const removeSegment = removed(deleteSegment);
export const postExperiment = created(createExperiment);
export const putExperiment = changed(updateExperiment);
export const removeExperiment = removed(deleteExperiment);
export const putAcquisition = async (req, res) => res.json({ ligne: await saveAcquisition(prisma, await write(req), req.body) });
export const removeAcquisition = removed(deleteAcquisition);
export const postDecision = created(createDecision);
export const putDecision = changed(updateDecision);
export const removeDecision = removed(deleteDecision);
