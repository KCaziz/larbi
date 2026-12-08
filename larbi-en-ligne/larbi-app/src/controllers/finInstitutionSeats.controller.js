import { prisma } from '../config/prisma.js';
import { allocateSeats, buySeats, seatsView } from '../services/finInstitutionSeats.service.js';

// ECR-0143 (2026-12-07): an institution's offers, places and invoices — its space's members only.
export const getSeats = async (req, res) => res.json(await seatsView(prisma, req.user, req.params.id));
export const postSeatPurchase = async (req, res) => res.status(201).json({ achat: await buySeats(prisma, req.user, req.params.id, req.body) });
export const postSeatAllocation = async (req, res) => res.json({ achat: await allocateSeats(prisma, req.user, req.params.id, req.params.sub, req.body) });
