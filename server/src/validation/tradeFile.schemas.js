import { z } from 'zod';
import { AXIS_KEYS, FILE_FUNCTIONS, SPECIAL_REGIMES, TRADE_CIRCUITS, TRADE_NATURES } from '../constants/tradePro.js';

// plan.txt lot L0 (2026-12-24): the international-trade file (services/tradeFile.service.js).
const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const text = (max) => z.string().trim().min(1).max(max);

export const tradeQualifySchema = z
  .object({
    nature: z.enum(TRADE_NATURES),
    circuit: z.enum(TRADE_CIRCUITS),
    specialRegime: z.enum(SPECIAL_REGIMES).optional(),
    resale: z.boolean().nullable().optional(),
    bankName: text(120).nullable().optional(),
    bankBranch: text(120).nullable().optional(),
  })
  .strict();

export const tradeMoveSchema = z
  .object({
    axis: z.enum(AXIS_KEYS),
    to: z.string().trim().min(1).max(16),
    reason: text(500).optional(),
    externalRef: text(80).optional(),
    proofDocId: z.string().uuid().optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const tradeTaskSchema = z
  .object({
    action: z.enum(['done', 'verify', 'na', 'reopen', 'plan']),
    proofDocId: z.string().uuid().optional(),
    proofRef: text(80).optional(),
    naReason: text(300).optional(),
    plannedAt: dayText.nullable().optional(),
    note: text(300).optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();

export const tradeMemberSchema = z.object({ userId: z.string().min(1).max(191), function: z.enum(FILE_FUNCTIONS) }).strict();

export const tradeClockSchema = z
  .object({
    kind: z.enum(['presentation', 'expiry', 'shipment', 'repatriation', 'bill_due', 'guarantee_expiry', 'claim', 'clearance', 'tax', 'contract']),
    dueAt: dayText,
    sourceRef: text(120).optional(),
    ruleKey: text(20).optional(),
  })
  .strict();

// plan.txt lot L1 (2026-12-24): the common base of the file (services/tradeBase.service.js). Amounts in minor units.
const amount = z.number().int().positive().max(1e15);
const currency = z.string().regex(/^[A-Z]{3}$/);
export const tradeSignatorySchema = z.object({ name: text(120), position: text(120).optional(), powerDocId: z.string().uuid().optional(), validTo: dayText.optional() }).strict();
export const tradeSetSignatorySchema = z.object({ signatoryId: z.string().uuid() }).strict();
export const tradeBankAccountSchema = z
  .object({
    accountNumber: z.string().trim().min(5).max(40).regex(/^[A-Za-z0-9 ]+$/),
    swift: z.string().trim().regex(/^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$/).optional(),
    bankName: text(120),
    country: z.string().regex(/^[A-Z]{2}$/).optional(),
    currency: currency.optional(),
  })
  .strict();
export const tradeVerifyAccountSchema = z.object({ method: z.enum(['callback', 'letter', 'bank']), proofDocId: z.string().uuid() }).strict();
const contractFields = {
  reference: text(80),
  amount,
  currency,
  incoterm: z.string().regex(/^[A-Z]{3}$/).optional(),
  incotermVersion: z.string().regex(/^\d{4}$/).optional(),
  namedPlace: text(120).optional(),
  paymentTerms: text(200).optional(),
  tolerancePct: z.number().min(0).max(0.5).optional(),
  lines: z.array(z.object({ label: text(160), tariffCode: z.string().regex(/^[0-9.]{4,16}$/).optional(), quantity: z.number().positive().max(1e9), unitPrice: z.number().int().nonnegative().max(1e15) }).strict()).max(200).optional(),
  docId: z.string().uuid().optional(),
  note: text(300).optional(),
};
export const tradeContractSchema = z.object(contractFields).strict();
export const tradeContractUpdateSchema = z.object(Object.fromEntries(Object.entries(contractFields).map(([k, v]) => [k, v.optional()]))).strict();
export const tradeScreeningSchema = z.object({ party: z.enum(['counterparty', 'bank', 'country', 'goods']), subject: text(160), listVersion: text(60), result: z.enum(['clear', 'hit', 'review']), basis: text(300).optional() }).strict();
export const tradeScreeningDecisionSchema = z.object({ decision: z.enum(['cleared', 'blocked']), reason: text(500) }).strict();
export const tradeTaxSchema = z
  .object({
    category: z.enum(['resale', 'ckd', 'services', 'royalty', 'exempt']),
    fiscalRate: z.number().positive().max(1e5),
    fiscalRateDate: dayText,
    fiscalRateSource: text(200),
    exemptionReason: text(300).optional(),
    exemptionRef: text(80).optional(),
    exemptionDocId: z.string().uuid().optional(),
  })
  .strict();
export const tradeTaxDeclareSchema = z.object({ c25Ref: text(60) }).strict();
export const tradeTaxPaySchema = z.object({ paidDa: amount, receiptRef: text(60), receiptDocId: z.string().uuid() }).strict();
export const tradeCapacitySchema = z
  .object({
    checkedAt: dayText,
    netAssets: z.number().int().min(-1e15).max(1e15),
    capital: z.number().int().nonnegative().max(1e15),
    ownFunds: z.number().int().min(-1e15).max(1e15),
    outstanding: z.array(z.object({ bank: text(120), amountDa: z.number().int().nonnegative().max(1e15), at: dayText }).strict()).max(30),
    requestDa: amount,
    newCompany: z.boolean().optional(),
    bankDecisionRef: text(80).optional(),
    proofDocId: z.string().uuid().optional(),
  })
  .strict();

// plan.txt lot L2 (2026-12-24): orders, flows, allocations, bank messages, credits and collections, covers, guarantees.
const id = z.string().uuid();
const ref = text(60);
const decided = { externalRef: ref, docId: id };
export const tradeOrderSchema = z.object({ accountId: id, amount, currency, purpose: text(200), fees: z.enum(['OUR', 'SHA', 'BEN']), docId: id.optional() }).strict();
export const tradeOrderSignSchema = z.object({ docId: id }).strict();
export const tradeReasonSchema = z.object({ reason: text(300) }).strict();
export const tradeFlowSchema = z
  .object({
    direction: z.enum(['debit', 'credit', 'fee', 'return']),
    amount: amount.optional(),
    currency: currency.optional(),
    valueDate: dayText.optional(),
    bankRef: ref.optional(),
    uetr: z.string().trim().max(36).optional(),
    orderId: id.optional(),
    originalFlowId: id.optional(),
    messageId: id.optional(),
    rate: z.number().positive().max(1e6).optional(),
    rateDate: dayText.optional(),
    rateSource: text(200).optional(),
    docId: id,
    note: text(300).optional(),
  })
  .strict();
export const tradeAllocationSchema = z.object({ documentId: id.optional(), chargeKind: z.enum(['fee', 'commission', 'tax', 'deposit']).optional(), amount, idempotencyKey: text(80) }).strict();
export const tradeMessageSchema = z.object({ content: z.string().min(1).max(200_000), format: z.enum(['MT700', 'MT707', 'MT734', 'MT754', 'MT4xx', 'MT760', 'MT767', 'MT765', 'MT769', 'pacs.008', 'pacs.009', 'csv', 'other']).optional() }).strict();
export const tradeInstrumentSchema = z
  .object({
    mode: z.enum(['sight', 'deferred', 'acceptance', 'negotiation', 'dp', 'da']),
    bank: text(120),
    amount,
    currency,
    tolerancePct: z.number().min(0).max(0.5).optional(),
    partialAllowed: z.boolean().optional(),
    latestShipment: dayText.optional(),
    expiresAt: dayText.optional(),
    presentationDays: z.number().int().min(1).max(180).optional(),
    refusalInstructions: text(300).optional(),
    insuranceRef: ref.optional(),
  })
  .strict();
export const tradeDecidedSchema = z.object({ ...decided, expiresAt: dayText.optional(), latestShipment: dayText.optional() }).strict();
export const tradeAmendmentSchema = z
  .object({
    changes: z
      .object({ amount: amount.optional(), tolerancePct: z.number().min(0).max(0.5).optional(), expiresAt: dayText.optional(), latestShipment: dayText.optional(), presentationDays: z.number().int().min(1).max(180).optional(), partialAllowed: z.boolean().optional() })
      .strict(),
    externalRef: ref.optional(),
    docId: id.optional(),
  })
  .strict();
export const tradeAmendmentDecisionSchema = z.object({ decision: z.enum(['accepted', 'refused']), ...decided }).strict();
export const tradePresentationSchema = z.object({ presentedAt: dayText, shippedAt: dayText.optional(), amount, documents: z.array(z.string().regex(/^DOC-F0\d{2}$/)).max(12).optional() }).strict();
export const tradePresentationDecisionSchema = z.object({ decision: z.enum(['compliant', 'discrepant', 'refused']), ...decided, reserves: z.array(text(300)).max(20).optional() }).strict();
export const tradeReserveDecisionSchema = z.object({ decision: z.enum(['lifted', 'accepted', 'refused']), ...decided }).strict();
export const tradeBillSchema = z.object({ amount, currency, acceptedAt: dayText, dueAt: dayText, acceptanceRef: ref, avalRef: ref.optional(), docId: id }).strict();
export const tradeBillFateSchema = z.object({ status: z.enum(['paid', 'unpaid', 'protested']), ...decided }).strict();
export const tradeInstrumentCloseSchema = z.object({ to: z.enum(['settled', 'expired', 'cancelled']), externalRef: ref.optional(), docId: id.optional(), reason: text(300).optional() }).strict();
export const tradeSecuritySchema = z
  .object({ kind: z.enum(['cash_margin', 'deposit', 'pledge']), instrumentId: id.optional(), guaranteeId: id.optional(), rate: z.number().min(0).max(1).optional(), baseDa: amount.optional(), amountDa: amount.optional(), blockedAt: dayText, ...decided })
  .strict();
export const tradeReleaseSchema = z.object({ externalRef: ref.optional(), docId: id.optional() }).strict();
export const tradeGuaranteeSchema = z
  .object({
    direction: z.enum(['issued', 'received']),
    type: z.enum(['bid', 'advance', 'performance', 'retention', 'payment', 'customs_tax', 'standby', 'counter']),
    beneficiary: text(160),
    bank: text(120),
    amount: amount.optional(),
    currency: currency.optional(),
    contractPct: z.number().positive().max(1).optional(),
    expiresAt: dayText.optional(),
    claimDeadline: dayText.optional(),
    rules: z.enum(['URDG758', 'ISP98', 'local']).optional(),
    counterOfId: id.optional(),
    indirect: z.boolean().optional(),
    presentationPlace: text(120).optional(),
  })
  .strict();
export const tradeGuaranteeActSchema = z
  .object({ kind: z.enum(['issue', 'amend', 'reduce', 'extend', 'release']), amountDelta: amount.optional(), newExpiry: dayText.optional(), at: dayText.optional(), ...decided })
  .strict();
export const tradeCallSchema = z.object({ receivedAt: dayText, amount, extendOrPay: z.boolean().optional(), place: text(120).optional(), docId: id }).strict();
export const tradeCallDecisionSchema = z.object({ decision: z.enum(['paid', 'extended', 'rejected']), newExpiry: dayText.optional(), flowId: id.optional(), ...decided }).strict();

// plan.txt lot L3 (2026-12-24): incidents, the audit of the clearance, the repatriation limit of a shipment.
export const tradeIncidentSchema = z
  .object({
    kind: z.enum(['domiciliation_refused', 'shipped_before_visa', 'tax_gap', 'bank_details_changed', 'lc_reserves', 'collection_unpaid', 'transfer_returned', 'customs_missing', 'late_repatriation', 'guarantee_called', 'contract_cancelled', 'overpayment', 'other']),
    description: text(300),
    severity: z.enum(['low', 'medium', 'high']).optional(),
    ownerId: id.optional(),
    dueAt: dayText.optional(),
  })
  .strict();
export const tradeIncidentRegulariseSchema = z.object({ decision: text(300), externalRef: ref.optional(), docId: id }).strict();
export const tradeAuditSchema = z.object({ note: text(300).optional() }).strict();
export const tradeRepatriationSchema = z.object({ reference: text(60), realisedAt: dayText, contractDays: z.number().int().min(0).max(3650), insured: z.boolean().optional(), insuranceDocId: id.optional() }).strict();

// Mise en service: the withholdings of an import of services (TLS-F003, F009; CAL-024, CAL-025).
export const tradeWithholdingSchema = z
  .object({ documentId: id.optional(), tax: z.enum(['income', 'vat', 'other']), currency, baseAmount: amount, amount, ratePct: z.number().min(0).max(1).optional(), noteRef: text(60), noteDocId: id })
  .strict();
export const tradeWithholdingJustifySchema = z.object({ paidDa: amount, paidAt: dayText, receiptRef: text(60), receiptDocId: id }).strict();
