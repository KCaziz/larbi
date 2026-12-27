import { z } from 'zod';
import { PRIORITIES, STATUSES } from '../services/finActionPlan.service.js';

// test.txt E6 (2026-12-22) — ECR-0317.
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const createActionSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    detail: z.string().trim().max(500).optional().nullable(),
    ownerUserId: z.string().uuid().optional().nullable(),
    dueAt: day.optional().nullable(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .strict();

export const updateActionSchema = z
  .object({
    version: z.number().int().min(1),
    title: z.string().trim().min(1).max(200).optional(),
    detail: z.string().trim().max(500).optional().nullable(),
    ownerUserId: z.string().uuid().optional().nullable(),
    dueAt: day.optional().nullable(),
    priority: z.enum(PRIORITIES).optional(),
    status: z.enum(STATUSES).optional(),
    outcome: z.string().trim().min(1).max(300).optional().nullable(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 1, { message: 'Nothing to change' });
