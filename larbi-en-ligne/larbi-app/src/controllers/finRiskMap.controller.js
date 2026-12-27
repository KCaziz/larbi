import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createRisk, deleteRisk, riskMap, saveThreshold, updateRisk } from '../services/finRiskMap.service.js';

// test.txt E3 (2026-12-22): read by the members who read the finances, kept by those who run them.
const as = (action) => (req) => resolveOrganization(prisma, req, action);
const read = as('riskmap.read');
const write = as('riskmap.write');

export const getRiskMap = async (req, res) => res.json(await riskMap(prisma, await read(req)));
export const postRiskMap = async (req, res) => res.status(201).json({ id: await createRisk(prisma, await write(req), req.body) });
export const putRiskMap = async (req, res) => {
  await updateRisk(prisma, await write(req), req.params.id, req.body);
  res.status(204).end();
};
export const deleteRiskMap = async (req, res) => {
  await deleteRisk(prisma, await write(req), req.params.id);
  res.status(204).end();
};
export const putRiskThreshold = async (req, res) => {
  await saveThreshold(prisma, await write(req), req.body);
  res.status(204).end();
};
