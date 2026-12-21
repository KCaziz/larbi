import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { actionPlan, createAction, updateAction } from '../services/finActionPlan.service.js';

// test.txt E6 (2026-12-22): read by the members who read the finances, kept by those who run them.
export const getActionPlan = async (req, res) => res.json(await actionPlan(prisma, await resolveOrganization(prisma, req, 'actions.read')));
export const postAction = async (req, res) => res.status(201).json({ id: await createAction(prisma, await resolveOrganization(prisma, req, 'actions.write'), req.body) });
export const putAction = async (req, res) => {
  await updateAction(prisma, await resolveOrganization(prisma, req, 'actions.write'), req.params.id, req.body);
  res.status(204).end();
};
