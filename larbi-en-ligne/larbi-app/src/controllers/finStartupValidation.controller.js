import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { creationPath, finishCreation, tickCreationStep, createHypothesis, createMilestone, deleteHypothesis, deleteMilestone, updateHypothesis, updateMilestone, validationBoard } from '../services/finStartupValidation.service.js';

// R26: l'atelier de validation (PUB-03, PUB-04). Every member reads it; those
// who move the project forward write in it.
const read = (req) => resolveOrganization(prisma, req, 'validation.read');
const write = (req) => resolveOrganization(prisma, req, 'validation.write');

export const getValidation = async (req, res) => res.json(await validationBoard(prisma, await read(req)));
export const postHypothesis = async (req, res) => res.status(201).json({ hypothese: await createHypothesis(prisma, await write(req), req.body) });
export const putHypothesis = async (req, res) => res.json({ hypothese: await updateHypothesis(prisma, await write(req), req.params.id, req.body) });
export const removeHypothesis = async (req, res) => res.json(await deleteHypothesis(prisma, await write(req), req.params.id));
export const postMilestone = async (req, res) => res.status(201).json({ jalon: await createMilestone(prisma, await write(req), req.body) });
export const putMilestone = async (req, res) => res.json({ jalon: await updateMilestone(prisma, await write(req), req.params.id, req.body) });
export const removeMilestone = async (req, res) => res.json(await deleteMilestone(prisma, await write(req), req.params.id));

// R27: the creation path of a startup being created (PUB-03). Every member
// reads it; those who move the project tick its steps; only the holder
// declares the startup created.
export const getCreation = async (req, res) => res.json(await creationPath(prisma, await read(req)));
export const putCreationStep = async (req, res) => res.json(await tickCreationStep(prisma, await write(req), req.params.key, req.body.done));
export const postCreationDone = async (req, res) => res.json(await finishCreation(prisma, await resolveOrganization(prisma, req, 'org.update')));
