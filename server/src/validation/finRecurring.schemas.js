import { z } from 'zod';
import { PERIODICITIES, RECURRING_STATUSES } from '../services/finRecurring.service.js';

// ECR-0253. Amounts: integers in the smallest unit of the organisation's currency.
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.number().int().min(0).max(1e13);

export const recurringSchema = z
  .object({
    clientId: z.string().min(1).max(40),
    contrat: z.string().trim().min(1).max(250),
    periodicite: z.enum(PERIODICITIES),
    montantHt: amount.min(1),
    taxe: amount.optional(),
    prochaineEmission: day,
    fin: day.optional().nullable(),
  })
  .strict();
export const recurringUpdateSchema = z
  .object({
    contrat: z.string().trim().min(1).max(250).optional(),
    periodicite: z.enum(PERIODICITIES).optional(),
    montantHt: amount.min(1).optional(),
    taxe: amount.optional(),
    prochaineEmission: day.optional(),
    fin: day.optional().nullable(),
    statut: z.enum(RECURRING_STATUSES).optional(),
    version: z.number().int().min(1),
  })
  .strict();
export const generateSchema = z.object({ jusquau: day.optional(), contratId: z.string().min(1).max(40).optional() }).strict();
