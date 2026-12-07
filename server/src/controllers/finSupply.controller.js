import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { deleteOffer, proposePurchase, saveOffer, supplyPlan, updateItemSettings } from '../services/finSupply.service.js';

// ECR-0086 / ECR-0121: the replenishment plan lives with purchasing (prices: those who read the purchases).
const read = (req) => resolveOrganization(prisma, req, 'purchase.read');
const write = (req) => resolveOrganization(prisma, req, 'purchase.write');

export const getSupplyPlan = async (req, res) => res.json(await supplyPlan(prisma, await read(req)));
export const putItemSettings = async (req, res) => res.json({ article: await updateItemSettings(prisma, await resolveOrganization(prisma, req, 'stock.write'), req.params.id, req.body) });
export const postSupplyOffer = async (req, res) => res.status(201).json({ offre: await saveOffer(prisma, await write(req), req.body) });
export const removeSupplyOffer = async (req, res) => res.json(await deleteOffer(prisma, await write(req), req.params.id));
export const postProposal = async (req, res) => res.status(201).json(await proposePurchase(prisma, await write(req), req.body));
