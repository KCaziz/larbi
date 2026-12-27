import { z } from 'zod';
import { VAULT_TYPES } from '../services/finVault.service.js';
import { IMPORT_TYPE_KEYS, MAX_IMPORT_COLUMNS, MAX_IMPORT_ROWS } from '../services/finImports.service.js';

// ECR-0006 (the vault) and ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (imports), 2026-12-07.
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max) => z.string().trim().min(1).max(max);

const vaultFields = {
  type: z.enum(VAULT_TYPES),
  titre: text(160),
  date: isoDay.nullable().optional(),
  expireLe: isoDay.nullable().optional(),
  confidentiel: z.boolean().optional(),
  tiersId: z.string().uuid().nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
};
export const vaultDocSchema = z.object(vaultFields).strict();
export const vaultUpdateSchema = z.object(Object.fromEntries(Object.entries(vaultFields).map(([k, v]) => [k, v.optional()]))).strict();
export const vaultRevokeSchema = z.object({ motif: text(300) }).strict();
// R60-10: the duration of a type (null: none) and the legal hold of a document.
export const vaultRetentionSchema = z.object({ type: z.enum(VAULT_TYPES), annees: z.number().int().min(1).max(99).nullable() }).strict();
export const vaultHoldSchema = z.object({ actif: z.boolean(), motif: text(300).optional() }).strict();
// ECR-0193: switch a data source off (with a reason) or on again.
export const sourceStateSchema = z.object({ actif: z.boolean(), motif: text(200).optional() }).strict();
export const vaultQuerySchema = z.object({ type: z.enum(VAULT_TYPES).optional(), q: z.string().trim().max(100).optional(), revoques: z.enum(['true', 'false']).optional() }).strict();

const importType = z.enum(IMPORT_TYPE_KEYS);
export const importReadQuerySchema = z.object({ type: importType.optional() }).strict();
const importFields = {
  type: importType,
  // The field → the column's index in the file (null: not imported).
  correspondance: z.record(z.string().max(20), z.number().int().min(0).max(MAX_IMPORT_COLUMNS - 1).nullable()),
  lignes: z.array(z.array(z.string().max(500)).max(MAX_IMPORT_COLUMNS)).min(1).max(MAX_IMPORT_ROWS),
};
export const importCheckSchema = z.object(importFields).strict();
export const importApplySchema = z
  .object({
    ...importFields,
    fichier: z.object({ nom: text(200), empreinte: z.string().regex(/^[0-9a-f]{64}$/), format: z.enum(['csv', 'xlsx']) }).strict(),
    // « Importer seulement les lignes acceptées » (never for accounting entries).
    seulementAcceptees: z.boolean().optional(),
  })
  .strict();
