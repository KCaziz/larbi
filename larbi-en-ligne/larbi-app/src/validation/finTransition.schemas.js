import { z } from 'zod';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import { TRANSITION_STATUS_KEYS } from '../services/finTransition.service.js';

// ECR-0051 (2026-12-07): the move to a larger structure. Amounts in centimes; a turnover not known is null,
// never 0 (« NULL ≠ 0 »).
const amount = z.number().int().min(0).max(MAX_STORED_AMOUNT);
const status = z.enum(TRANSITION_STATUS_KEYS);

// AE correctifs T12 (2026-12-20): the decision to evolve the status of the same organisation.
export const statusEvolutionSchema = z
  .object({
    target: status,
    effectiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().min(3).max(300),
    confirm: z.literal(true),
  })
  .strict();

export const transitionProfileSchema = z
  .object({
    annualRevenue: amount.nullable(),
    revenueSource: z.enum(['saisi', 'factures']).optional(),
    project: z.string().trim().min(2).max(250).optional().nullable(),
    headcount: z.number().int().min(0).max(100000).optional().nullable(),
    currentStatus: status,
    version: z.number().int().min(1).optional(),
  })
  .strict();

export const transitionTargetSchema = z.object({ target: status }).strict();

export const transitionItemSchema = z
  .object({ kind: z.enum(['step', 'document']), label: z.string().trim().min(2).max(250), cost: amount.optional().nullable() })
  .strict();

export const transitionItemUpdateSchema = z
  .object({ status: z.enum(['todo', 'done', 'na']).optional(), cost: amount.optional().nullable() })
  .strict()
  .refine((b) => b.status !== undefined || b.cost !== undefined, { message: 'Nothing to change' });

export const transitionSimulationSchema = z
  .object({ annualRevenue: amount, headcount: z.number().int().min(0).max(100000).optional().nullable(), currentStatus: status.optional() })
  .strict();
