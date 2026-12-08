import { z } from 'zod';
import { DATA_ROOM_CATEGORIES } from '../services/finInvestors.service.js';

// Startups — capital et investisseurs (2026-12-07). Amounts: minor units.
const money = z.number().int().max(1e15);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}/);

const roundFields = {
  libelle: z.string().trim().min(1).max(120),
  // Accepted as typed (« Valorisation <= 0 : expliquer limites »): the answer says why nothing is computed.
  valorisationAvant: money,
  apport: money.positive(),
  options: z.number().min(0).max(0.5).optional(),
  plafondDilution: z.number().gt(0).max(1).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
};
export const roundSchema = z.object(roundFields).strict();
export const roundUpdateSchema = z.object({ ...Object.fromEntries(Object.entries(roundFields).map(([k, v]) => [k, v.optional()])), version: z.number().int().min(1) }).strict();
export const roundSimulationSchema = z.object({ valorisationAvant: money, apport: money.positive(), options: z.number().min(0).max(0.5).optional(), plafondDilution: z.number().gt(0).max(1).nullable().optional() }).strict();

export const dataRoomDocSchema = z.object({ categorie: z.enum(DATA_ROOM_CATEGORIES), titre: z.string().trim().min(1).max(160), confidentiel: z.boolean().optional() }).strict();
export const dataRoomUpdateSchema = z.object({ titre: z.string().trim().min(1).max(160).optional(), confidentiel: z.boolean().optional() }).strict();

const packFields = {
  du: isoDate,
  au: isoDate,
  documents: z.array(z.string().uuid()).max(60).optional(),
  autoriserConfidentiels: z.boolean().optional(),
  scenarioId: z.string().uuid().nullable().optional(),
};
const ordered = (s) => s.refine((b) => b.au >= b.du, { message: 'The period ends after it starts', path: ['au'] });
export const packPreviewSchema = ordered(z.object(packFields).strict());
// « Générer » needs the explicit consent, a named recipient and an end date (at most 90 days).
export const packSchema = ordered(z.object({ ...packFields, destinataire: z.string().trim().min(2).max(160), joursValidite: z.number().int().min(1).max(90), consentement: z.literal(true) }).strict());
