import { z } from 'zod';
import { DECISIONS, METHODS } from '../services/finStartupLab.service.js';

const text = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const count = z.number().int().min(0).max(100000000);
const amount = z.number().min(0).max(1e12);

export const segmentSchema = z
  .object({ name: z.string().trim().min(2).max(120), size: count.optional().nullable(), sizeSource: text(300), needs: text(500), channel: text(120) })
  .strict();
export const segmentUpdateSchema = z.object({ name: z.string().trim().min(2).max(120).optional(), size: count.optional().nullable(), sizeSource: text(300), needs: text(500), channel: text(120) }).strict();

const experimentFields = {
  segmentId: z.string().max(191).optional().nullable(),
  hypothesisId: z.string().max(191).optional().nullable(),
  method: z.enum(METHODS),
  participants: count,
  criterion: z.string().trim().min(3).max(300),
  target: z.number().finite().optional().nullable(),
  measured: z.number().finite().optional().nullable(),
  observations: text(1000),
  proofDocumentId: z.string().max(191).optional().nullable(),
  cost: amount.optional().nullable(),
  heldAt: day,
  decision: z.enum(DECISIONS).optional().nullable(),
};
export const experimentSchema = z.object(experimentFields).strict();
export const experimentUpdateSchema = z
  .object({ ...Object.fromEntries(Object.entries(experimentFields).map(([k, v]) => [k, v.optional()])), criterion: experimentFields.criterion.optional(), method: experimentFields.method.optional(), participants: experimentFields.participants.optional(), heldAt: day.optional() })
  .strict();

export const acquisitionSchema = z
  .object({ period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), channel: z.string().trim().min(2).max(80), marketingBudget: amount, newPayers: count, clientsStart: count, clientsLost: count, clientMargin: amount.optional().nullable() })
  .strict();

export const decisionSchema = z
  .object({ decision: z.string().trim().min(5).max(500), owner: z.string().trim().min(2).max(120), targetDate: day.optional().nullable(), experimentId: z.string().max(191).optional().nullable(), milestoneId: z.string().max(191).optional().nullable() })
  .strict();
export const decisionUpdateSchema = z
  .object({ decision: z.string().trim().min(5).max(500).optional(), owner: z.string().trim().min(2).max(120).optional(), targetDate: day.optional().nullable(), experimentId: z.string().max(191).optional().nullable(), milestoneId: z.string().max(191).optional().nullable(), status: z.enum(['open', 'closed']).optional(), closeNote: text(300) })
  .strict();
