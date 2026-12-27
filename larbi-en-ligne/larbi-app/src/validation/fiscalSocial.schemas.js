import { z } from 'zod';
import { CASNOS_REGIMES, IFU_REGIMES } from '../constants/finFiscalSocialRules.js';

// Simulateurs IFU, CNAS et CASNOS (2026-12-12). Montants en centimes, entiers
// (un décimal est refusé, jamais arrondi en silence) ; l'année sert seulement
// à dater les échéances.
const amount = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const year = z.number().int().min(2000).max(2100);
const months = z.number().int().min(0).max(120);

export const ifuSchema = z
  .object({
    regime: z.enum(IFU_REGIMES),
    year,
    turnover: amount.optional(),
    salesTurnover: amount.optional(),
    otherTurnover: amount.optional(),
    // 2026-12-20 (the client): the refunds to the customers and the credit notes of the year — the only amounts deducted
    // from the turnover collected; the expenses are not.
    refunds: amount.optional(),
    firstYear: z.boolean().optional(),
    latePaymentMonths: months.optional(),
    lateFilingMonths: months.optional(),
    // Audit 26/12: the fixed fines of the referential.
    g8Missing: z.boolean().optional(),
    registerMissing: z.boolean().optional(),
    g12bisUnpaidMonths: months.optional(),
  })
  .strict()
  .refine((v) => (v.regime === 'general' ? v.salesTurnover !== undefined || v.otherTurnover !== undefined : v.turnover !== undefined), {
    message: 'turnover required',
    path: ['turnover'],
  });

export const cnasSchema = z
  .object({
    grossSalary: amount.min(1),
    employees: z.number().int().min(1).max(100_000).optional(),
    // Audit 26/12 (S17 to S19): months late and numbers of employees concerned.
    activityLateMonths: months.optional(),
    unaffiliatedEmployees: z.number().int().min(0).max(100_000).optional(),
    dasLateMonths: months.optional(),
    dasErrorEmployees: z.number().int().min(0).max(100_000).optional(),
  })
  .strict();

export const casnosSchema = z
  .object({
    regime: z.enum(CASNOS_REGIMES),
    annualIncome: amount,
    year,
    agriculture: z.boolean().optional(),
  })
  .strict();

export const FISCAL_SOCIAL_SCHEMAS = { ifu: ifuSchema, cnas: cnasSchema, casnos: casnosSchema };
