import { z } from 'zod';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import { MI_ACCOUNT_KINDS, MI_ACCOUNTS, MI_CASNOS_OPTIONS, MI_GOODS_CATEGORIES, MI_RATE_KINDS } from '../constants/finMicroImport.js';

// MI-02 to MI-12 (le client, 2026-12-26): what the micro-importer's screens send. Amounts in centimes, rates in DA per
// unit of the foreign currency (never zero, never negative), dates as ISO dates.

const isoDate = z.coerce.date();
const text = (max) => z.string().trim().min(1).max(max);
const optionalText = (max) => z.string().trim().max(max).optional().nullable();
const amount = z.number().int().nonnegative().max(MAX_STORED_AMOUNT);
const positiveAmount = z.number().int().positive().max(MAX_STORED_AMOUNT);
const rate = z.number().positive().max(1_000_000);
const docId = z.string().uuid().optional().nullable();

export const microImportProfileSchema = z
  .object({
    fullName: optionalText(120),
    birthDate: isoDate.optional().nullable(),
    nationality: z.enum(['DZ', 'autre']).optional().nullable(),
    residence: z.enum(['DZ', 'etranger']).optional().nullable(),
    address: optionalText(300),
    // R1 art. 5: no other paid activity, declared on a date.
    otherPaidActivity: z.boolean().optional().nullable(),
    exclusivityDeclaredAt: isoDate.optional().nullable(),
    anaeCardRef: optionalText(60),
    anaeCardMicroImport: z.boolean().optional().nullable(),
    anaeCardValidUntil: isoDate.optional().nullable(),
    nif: optionalText(20),
    casnosRef: optionalText(40),
    casnosAffiliatedAt: isoDate.optional().nullable(),
    registerRef: optionalText(60),
    registerService: optionalText(120),
    beaAccountRef: optionalText(40),
    beaCurrency: z.string().regex(/^[A-Z]{3}$/).optional().nullable(),
    identityProofDocId: docId,
    cardProofDocId: docId,
    casnosProofDocId: docId,
    beaProofDocId: docId,
  })
  .strict();

export const microImportAuthorizationSchema = z.object({ depositedAt: isoDate, receiptRef: optionalText(60), note: optionalText(300) }).strict();

export const microImportDecisionSchema = z
  .object({
    status: z.enum(['granted', 'refused']),
    decidedAt: isoDate,
    titleRef: optionalText(60),
    validFrom: isoDate.optional().nullable(),
    validUntil: isoDate.optional().nullable(),
    proofDocId: docId,
    note: optionalText(300),
  })
  .strict();

const good = z
  .object({
    id: z.string().trim().max(20).optional(),
    label: text(160),
    category: z.enum(MI_GOODS_CATEGORIES),
    quantity: z.number().positive().max(1_000_000_000).optional().nullable(),
    originCountry: z.string().regex(/^[A-Z]{2}$/).optional().nullable(),
    manufacturedAt: isoDate.optional().nullable(),
    expiresAt: isoDate.optional().nullable(),
    // A good without a limited life says so, with its reason (R1 art. 6).
    notPerishable: z.boolean().optional().nullable(),
    notPerishableReason: optionalText(200),
  })
  .strict()
  .refine((g) => !g.notPerishable || (g.notPerishableReason ?? '').length > 0, { path: ['notPerishableReason'], message: 'A good not concerned says why' });

export const microImportTripSchema = z
  .object({
    departAt: isoDate.optional().nullable(),
    returnAt: isoDate.optional().nullable(),
    goods: z.array(good).max(200).optional(),
    declarationRef: optionalText(60),
    declarationAt: isoDate.optional().nullable(),
    controlRate: rate.optional().nullable(),
    controlRateDate: isoDate.optional().nullable(),
    controlRateSource: optionalText(120),
  })
  .strict();

export const microImportConfirmSchema = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).strict();

export const microImportCustomsSchema = z
  .object({
    customsRef: optionalText(60),
    customsValueOfficial: amount.optional().nullable(),
    dutiesOfficial: amount.optional().nullable(),
    ifuOfficial: amount.optional().nullable(),
    customsReceiptRef: optionalText(60),
    clearedAt: isoDate.optional().nullable(),
    customsGapReason: optionalText(300),
  })
  .strict();

export const microImportAccountMoveSchema = z
  .object({
    account: z.enum(MI_ACCOUNTS),
    kind: z.enum(MI_ACCOUNT_KINDS),
    currency: z.string().regex(/^[A-Z]{3}$/),
    amount: positiveAmount,
    rate: rate.optional().nullable(),
    rateKind: z.enum(MI_RATE_KINDS).optional().nullable(),
    rateDate: isoDate.optional().nullable(),
    rateSource: optionalText(120),
    occurredAt: isoDate,
    operationId: z.string().uuid().optional().nullable(),
    externalRef: text(80),
    proofDocId: docId,
    note: optionalText(300),
  })
  .strict()
  // A rate is a whole: its kind, its date and its source come with it.
  .refine((m) => m.rate === undefined || m.rate === null || (m.rateKind && m.rateDate && m.rateSource), { path: ['rate'], message: 'A rate comes with its kind, date and source' });

export const microImportCasnosSchema = z
  .object({ option: z.enum(MI_CASNOS_OPTIONS), base: amount.optional().nullable(), noticeRef: optionalText(60), noticeDue: amount.optional().nullable() })
  .strict();

export const microImportCasnosPaymentSchema = z.object({ amount: positiveAmount, paidAt: isoDate, reference: text(60) }).strict();

export const microImportBoardSchema = z
  .object({ from: isoDate.optional(), to: isoDate.optional(), operationId: z.string().uuid().optional() })
  .strict();
