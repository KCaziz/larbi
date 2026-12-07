import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createContract, generateDrafts, recurringBoard, updateContract } from '../services/finRecurring.service.js';

// ECR-0253: read by those who read the figures, kept by those who write the invoices.
const read = (req) => resolveOrganization(prisma, req, 'recurring.read');
const write = (req) => resolveOrganization(prisma, req, 'recurring.write');

export const getRecurring = async (req, res) => res.json(await recurringBoard(prisma, await read(req)));
export const postRecurring = async (req, res) => res.status(201).json({ contrat: await createContract(prisma, await write(req), req.body) });
export const putRecurring = async (req, res) => res.json({ contrat: await updateContract(prisma, await write(req), req.params.id, req.body) });
export const postGenerate = async (req, res) => res.json(await generateDrafts(prisma, await write(req), req.body));
