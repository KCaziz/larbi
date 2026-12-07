import { z } from 'zod';
import { AGGREGATIONS, CATALOGUE_KEYS, MAX_SHARE_DAYS, SOURCES } from '../services/finReports.service.js';

// ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07). Names are checked again by the service (« Contrôler »): a column
// outside the pre-approved list answers « fieldNotAllowed », never an error of the database.
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const name = z.string().trim().min(1).max(40);
export const definitionSchema = z
  .object({
    source: z.enum(Object.keys(SOURCES)),
    mesures: z.array(z.object({ champ: name, agregation: z.enum(AGGREGATIONS) }).strict()).min(1).max(6),
    groupements: z.array(name).max(2).optional(),
    filtres: z.record(name, z.string().trim().max(160).nullable()).optional(),
  })
  .strict();
const period = { du: isoDay, au: isoDay, devise: z.string().regex(/^[A-Z]{3}$/).optional() };
export const reportRunSchema = z
  .object({
    ...period,
    rapport: z.enum(CATALOGUE_KEYS).optional(),
    tiersId: z.string().uuid().optional(),
    modeleId: z.string().uuid().optional(),
    definition: definitionSchema.optional(),
    titre: z.string().trim().min(1).max(160).optional(),
  })
  .strict()
  .refine((b) => [b.rapport, b.modeleId, b.definition].filter(Boolean).length === 1, { message: 'One report, model or definition', path: ['rapport'] });
export const controlSchema = z.object({ definition: definitionSchema }).strict();
export const templateSchema = z.object({ nom: z.string().trim().min(1).max(120), definition: definitionSchema, version: z.number().int().min(1).optional() }).strict();
export const reportShareSchema = z.object({ destinataire: z.string().trim().min(2).max(160), joursValidite: z.number().int().min(1).max(MAX_SHARE_DAYS) }).strict();
