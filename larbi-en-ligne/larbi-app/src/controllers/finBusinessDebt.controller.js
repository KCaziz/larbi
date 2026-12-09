import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { createLoan, debtBoard, updateLoan } from '../services/finBusinessDebt.service.js';

// ECR-0103 (2026-12-09): read like the figures, kept by those who keep the books.
const as = (action) => (req) => resolveOrganization(prisma, req, action);

export const getDebts = async (req, res) => res.json(await debtBoard(prisma, await as('debt.read')(req)));
export const postLoan = async (req, res) => res.status(201).json({ emprunt: await createLoan(prisma, await as('debt.write')(req), req.body) });
export const putLoan = async (req, res) => res.json({ emprunt: await updateLoan(prisma, await as('debt.write')(req), req.params.id, req.body) });
