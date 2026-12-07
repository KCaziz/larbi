import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { addEntry, cashBoard, cashDay, closeDay, openDay } from '../services/finCash.service.js';

// ECR-0073: the cash register of the Micro-entreprise.
const read = (req) => resolveOrganization(prisma, req, 'cashbook.read');
const write = (req) => resolveOrganization(prisma, req, 'cashbook.write');

export const getCash = async (req, res) => res.json(await cashBoard(prisma, await read(req), { jour: req.query.jour }));
export const getCashDay = async (req, res) => res.json({ jour: await cashDay(prisma, await read(req), req.params.id) });
export const postCashDay = async (req, res) => res.status(201).json({ jour: await openDay(prisma, await write(req), req.body) });
export const postCashEntry = async (req, res) => res.status(201).json({ jour: await addEntry(prisma, await write(req), req.params.id, req.body) });
export const postCashClose = async (req, res) => res.json({ jour: await closeDay(prisma, await write(req), req.params.id, req.body) });
