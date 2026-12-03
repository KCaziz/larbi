import { z } from 'zod';
import { HYPOTHESIS_KINDS, HYPOTHESIS_STATUSES } from '../services/finStartupValidation.service.js';

const text = (max) => z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const hypothesisSchema = z
  .object({ kind: z.enum(HYPOTHESIS_KINDS), statement: z.string().trim().min(5).max(500), test: text(500), criterion: text(300) })
  .strict();
export const hypothesisUpdateSchema = z
  .object({ kind: z.enum(HYPOTHESIS_KINDS).optional(), statement: z.string().trim().min(5).max(500).optional(), test: text(500), criterion: text(300), result: text(1000), status: z.enum(HYPOTHESIS_STATUSES).optional() })
  .strict();
export const milestoneSchema = z.object({ label: z.string().trim().min(2).max(200), dueDate: day.optional().nullable() }).strict();
export const milestoneUpdateSchema = z.object({ label: z.string().trim().min(2).max(200).optional(), dueDate: day.optional().nullable(), done: z.boolean().optional() }).strict();
export const creationStepSchema = z.object({ done: z.boolean() }).strict();
