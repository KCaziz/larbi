import { z } from 'zod';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import { RISK_FAMILIES, RISK_STATUSES } from '../services/finRiskMap.service.js';

// test.txt E3 (2026-12-22) — ECR-0102. Amounts are in minor units, like everywhere else.
const text = (max) => z.string().trim().min(1).max(max);
const amount = z.number().int().positive().max(MAX_STORED_AMOUNT);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const createRiskMapSchema = z
  .object({
    family: z.enum(RISK_FAMILIES),
    title: text(160),
    probability: z.number().int().min(0).max(100),
    basis: text(250),
    impactAmount: amount,
    ownerUserId: z.string().uuid().optional().nullable(),
    actionPlan: z.string().trim().max(250).optional().nullable(),
    reviewAt: day.optional().nullable(),
  })
  .strict();

export const updateRiskMapSchema = z
  .object({
    family: z.enum(RISK_FAMILIES).optional(),
    title: text(160).optional(),
    probability: z.number().int().min(0).max(100).optional(),
    basis: text(250).optional(),
    impactAmount: amount.optional(),
    ownerUserId: z.string().uuid().optional().nullable(),
    actionPlan: z.string().trim().max(250).optional().nullable(),
    reviewAt: day.optional().nullable(),
    status: z.enum(RISK_STATUSES).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to change' });

export const riskThresholdSchema = z.object({ criticalAmount: amount.nullable() }).strict();
