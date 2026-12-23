import { z } from 'zod';
import { LOAN_FREQUENCIES, LOAN_KINDS } from '../services/finBusinessDebt.service.js';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';

// ECR-0103 (2026-12-09): the financial debts of an organisation.
const amount = z.number().int().min(0).max(MAX_STORED_AMOUNT);
const text = (max) => z.string().trim().min(1).max(max);

export const createLoanSchema = z
  .object({
    kind: z.enum(LOAN_KINDS),
    lender: text(160),
    label: text(160),
    principal: amount.refine((v) => v > 0, 'A loan borrows something'),
    outstanding: amount,
    installment: amount,
    frequency: z.enum(LOAN_FREQUENCIES),
    ratePct: z.number().min(0).max(100).optional().nullable(),
    startAt: z.coerce.date(),
    endAt: z.coerce.date(),
    guarantee: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

// MES-0615 (23/12): an instalment paid; the part of capital is optional.
export const loanPaymentSchema = z
  .object({
    paidAt: z.coerce.date(),
    amount: amount.refine((v) => v > 0, 'A payment pays something'),
    principalPart: amount.optional().nullable(),
    note: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

export const updateLoanSchema = z
  .object({
    outstanding: amount.optional(),
    installment: amount.optional(),
    guarantee: z.string().trim().max(300).optional().nullable(),
    status: z.enum(['active', 'repaid']).optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict();
