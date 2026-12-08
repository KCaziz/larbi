import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import {
  addProjectRiskAction,
  closeProjectRisk,
  completeProjectRiskAction,
  createProjectRisk,
  decideProjectRisk,
  escalateProjectRisk,
  projectRisksBoard,
  updateProjectRisk,
} from '../services/finProjectRisk.service.js';

// ECR-0182 (2026-12-07): read by every member, kept by those who run the projects, decided by the owner and
// the finance manager.
const as = (action) => (req) => resolveOrganization(prisma, req, action);
const read = as('projectrisk.read');
const write = as('projectrisk.write');
const decide = as('projectrisk.decide');

export const getProjectRisks = async (req, res) => res.json(await projectRisksBoard(prisma, await read(req)));
export const postProjectRisk = async (req, res) => res.status(201).json({ risque: await createProjectRisk(prisma, await write(req), req.body) });
export const putProjectRisk = async (req, res) => res.json({ risque: await updateProjectRisk(prisma, await write(req), req.params.id, req.body) });
export const postProjectRiskAction = async (req, res) => res.status(201).json({ risque: await addProjectRiskAction(prisma, await write(req), req.params.id, req.body) });
export const postProjectRiskActionDone = async (req, res) => res.json({ risque: await completeProjectRiskAction(prisma, await write(req), req.params.id, req.params.sub) });
export const postProjectRiskEscalation = async (req, res) => res.json({ risque: await escalateProjectRisk(prisma, await write(req), req.params.id, req.body) });
export const postProjectRiskDecision = async (req, res) => res.json({ risque: await decideProjectRisk(prisma, await decide(req), req.params.id, req.body) });
export const postProjectRiskClose = async (req, res) => res.json({ risque: await closeProjectRisk(prisma, await write(req), req.params.id, req.body) });
