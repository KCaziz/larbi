import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { addTransitionItem, evolveStatus, listTransitionSteps, saveTransitionProfile, simulateTransition, transitionView, updateTransitionItem } from '../services/finTransition.service.js';

// ECR-0051 (2026-12-07): read by the finance readers, kept by the owner, the finance manager and the
// internal accountant (Auto-entrepreneurs, Micro-importation).
const as = (action) => (req) => resolveOrganization(prisma, req, action);
const read = as('transition.read');
const write = as('transition.write');

export const getTransition = async (req, res) => res.json(await transitionView(prisma, await read(req)));
export const putTransition = async (req, res) => res.json(await saveTransitionProfile(prisma, await write(req), req.body));
export const postTransitionSteps = async (req, res) => res.json(await listTransitionSteps(prisma, await write(req), req.body));
export const postTransitionItem = async (req, res) => res.status(201).json(await addTransitionItem(prisma, await write(req), req.body));
export const putTransitionItem = async (req, res) => res.json(await updateTransitionItem(prisma, await write(req), req.params.id, req.body));
// AE correctifs T12: the status evolved on the same organisation, by its owner.
export const postStatusEvolution = async (req, res) => res.status(201).json(await evolveStatus(prisma, await write(req), req.body));
// A simulation writes nothing: reading is enough.
export const postTransitionSimulation = async (req, res) => res.json(await simulateTransition(prisma, await read(req), req.body));
