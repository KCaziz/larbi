import { prisma } from '../../config/prisma.js';
import { adminCreateSeatOffer, adminListSeatInvoices, adminListSeatOffers, adminSettleSeatInvoice, adminUpdateSeatOffer } from '../../services/finInstitutionSeats.service.js';

// ECR-0143 (2026-12-07): the institutional offers (priced by the administrator) and the payments of their invoices.
export const getSeatOffers = async (req, res) => res.json({ offres: await adminListSeatOffers(prisma) });
export const postSeatOffer = async (req, res) => res.status(201).json({ offre: await adminCreateSeatOffer(prisma, req.body) });
export const patchSeatOffer = async (req, res) => res.json({ offre: await adminUpdateSeatOffer(prisma, req.params.id, req.body) });
export const getSeatInvoices = async (req, res) => res.json({ factures: await adminListSeatInvoices(prisma) });
export const postSeatInvoiceSettle = async (req, res) => res.json({ facture: await adminSettleSeatInvoice(prisma, req.user.id, req.params.id, req.body) });
