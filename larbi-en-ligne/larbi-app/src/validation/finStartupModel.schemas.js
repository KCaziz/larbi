import { z } from 'zod';
import { SHAREHOLDER_CATEGORIES } from '../services/finStartupModel.service.js';

// Lot S (2026-12-07). Amounts: integers in the smallest unit of the organisation's currency.
const text = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const amount = z.number().int().min(0).max(1e13);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.string().min(1).max(40);

export const valuePropositionSchema = z
  .object({
    segment: z.string().trim().min(2).max(250),
    probleme: z.string().trim().min(2).max(250),
    benefice: z.string().trim().min(2).max(250),
    preuves: z.array(id).max(30).optional(),
    versionAttendue: z.number().int().min(0).optional(),
  })
  .strict();

const revenueLine = z
  .object({
    label: z.string().trim().min(1).max(120),
    // « Unité de revenu absente : prévision bloquée » — accepted empty, the forecast says why it is blocked.
    unit: z.string().trim().max(60).optional().default(''),
    price: amount,
    unitCost: amount.optional().default(0),
    volume: z.number().min(0).max(1e9),
  })
  .strict();
const costLine = z.object({ label: z.string().trim().min(1).max(120), amount }).strict();
const partner = z.object({ name: z.string().trim().min(1).max(120), critical: z.boolean().optional().default(false) }).strict();

const scenarioFields = {
  nom: z.string().trim().min(2).max(120),
  revenus: z.array(revenueLine).max(30),
  couts: z.array(costLine).max(50),
  partenaires: z.array(partner).max(30),
  canaux: z.array(z.string().trim().min(1).max(120)).max(20),
  hypothesesCroissance: text(250),
  croissanceMensuelle: z.number().min(-50).max(100).nullable(),
  horizonMois: z.number().int().min(1).max(60),
  budgetLancement: amount.nullable(),
  persona: text(250),
  tailleMarche: text(250),
};
export const scenarioSchema = z
  .object({ ...scenarioFields, revenus: scenarioFields.revenus.optional(), couts: scenarioFields.couts.optional(), partenaires: scenarioFields.partenaires.optional(), canaux: scenarioFields.canaux.optional(), croissanceMensuelle: scenarioFields.croissanceMensuelle.optional(), horizonMois: scenarioFields.horizonMois.optional(), budgetLancement: scenarioFields.budgetLancement.optional() })
  .strict();
export const scenarioUpdateSchema = z
  .object({ ...Object.fromEntries(Object.entries(scenarioFields).map(([k, v]) => [k, v.optional()])), version: z.number().int().min(1).optional() })
  .strict();
export const testPriceSchema = z.object({ ligne: z.number().int().min(0).max(29), prix: amount }).strict();

export const capitalSchema = z
  .object({ partsAutorisees: z.number().int().min(1).max(1e12), nominal: amount.optional().nullable(), version: z.number().int().min(1).optional() })
  .strict();
export const shareholderSchema = z.object({ nom: z.string().trim().min(2).max(250), categorie: z.enum(SHAREHOLDER_CATEGORIES) }).strict();
export const shareIssueSchema = z
  .object({ associeId: id, parts: z.number().int().min(1).max(1e12), date: day, prixParPart: amount.optional().nullable(), note: text(300) })
  .strict();
export const cancelIssueSchema = z.object({ motif: z.string().trim().min(3).max(300) }).strict();
export const simulateIssueSchema = z
  .object({ parts: z.number().int().min(1).max(1e12), associeId: id.optional(), nouveauNom: text(250), prixParPart: amount.optional().nullable() })
  .strict();
