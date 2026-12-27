import { z } from 'zod';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import { EXPENSE_CATEGORIES } from '../constants/finBusiness.js';
import { PAYMENT_TERMS } from '../constants/finPurchasing.js';

// Lot Q (2026-12-06): the purchasing chain (ECR-0258 to ECR-0260). Same conventions as the business space:
// amounts in minor units, quantities with at most three decimals, unknown fields refused.

// eslint-disable-next-line no-control-regex
const noControl = (s) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s);
const text = (max) => z.string().trim().min(1).max(max).refine(noControl, { message: 'Control characters are refused' });
const optionalText = (max) => z.string().trim().max(max).refine(noControl, { message: 'Control characters are refused' }).optional().nullable();
const threeDecimals = (q) => Math.round(q * 1000) === q * 1000;
const quantity = z.number().positive().max(1_000_000_000).refine(threeDecimals, { message: 'At most three decimals' });
const zeroOrQuantity = z.number().min(0).max(1_000_000_000).refine(threeDecimals, { message: 'At most three decimals' });
const amount = z.number().int().min(0).max(MAX_STORED_AMOUNT);
const isoDate = z.coerce.date();

export const purchasingQuerySchema = z.object({ mois: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional() }).strict();

export const supplierTermsSchema = z
  .object({ paymentTerms: z.enum(PAYMENT_TERMS).nullable().optional(), leadTimeDays: z.number().int().min(0).max(365).nullable().optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const supplierRiskSchema = z.object({ flagged: z.boolean(), note: optionalText(300) }).strict();

export const createPurchaseOrderSchema = z
  .object({
    contactId: z.string().uuid(),
    orderedAt: isoDate,
    expectedAt: isoDate.optional().nullable(),
    paymentTerms: z.enum(PAYMENT_TERMS).optional().nullable(),
    category: z.enum(EXPENSE_CATEGORIES).optional().nullable(),
    project: optionalText(120),
    // test.txt B5: the project of the organisation the order serves.
    projectId: z.string().uuid().optional().nullable(),
    costCenter: optionalText(60),
    note: optionalText(300),
    lines: z
      .array(z.object({ itemId: z.string().uuid().optional().nullable(), label: text(200), quantity, unitPrice: amount }).strict())
      .min(1)
      .max(100),
  })
  .strict();

export const purchaseOrderStepSchema = z.object({ reason: optionalText(300) }).strict();

export const receptionSchema = z
  .object({
    receivedAt: isoDate,
    // Lot Q, 2nd part: the depot the accepted goods go to (none: the main depot).
    depotId: z.string().uuid().optional().nullable(),
    proof: text(120),
    note: optionalText(300),
    lines: z
      .array(z.object({ orderLineId: z.string().uuid(), received: zeroOrQuantity, accepted: zeroOrQuantity, held: zeroOrQuantity.optional(), lotRef: optionalText(60), defect: optionalText(300) }).strict())
      .min(1)
      .max(100),
  })
  .strict();

// R63-02 (MI-14): releasing isolated units.
export const releaseSchema = z.object({ quantity: z.number().positive().max(1e9), releasedAt: isoDate, proof: optionalText(120) }).strict();

export const purchaseInvoiceSchema = z
  .object({
    number: text(40),
    label: optionalText(200),
    issuedAt: isoDate,
    dueAt: isoDate.optional().nullable(),
    amountExcl: amount,
    taxAmount: amount.optional(),
  })
  .strict();

// ---- Lot Q, 2nd part: depots (ECR-0261), customer orders (ECR-0262), cost centres (ECR-0263 / ECR-0230) ----
import { COST_CENTER_KINDS } from '../constants/finPurchasing.js';

const optionalId = z.string().uuid().optional().nullable();
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const depotSchema = z.object({ name: text(120), code: optionalText(20) }).strict();
export const minStockSchema = z.object({ minStock: zeroOrQuantity.nullable() }).strict();
export const transferSchema = z.object({ itemId: z.string().uuid(), fromDepotId: optionalId, toDepotId: optionalId, quantity, movedAt: isoDate, note: optionalText(300) }).strict();
export const inventorySchema = z
  .object({ depotId: optionalId, countedAt: isoDate, note: optionalText(300), lines: z.array(z.object({ itemId: z.string().uuid(), counted: zeroOrQuantity }).strict()).min(1).max(500) })
  .strict()
  .refine((b) => new Set(b.lines.map((l) => l.itemId)).size === b.lines.length, { message: 'An item is counted once', path: ['lines'] });

// TST-00149: the import of an opening stock into one depot (by item id or by its exact name).
export const stockImportSchema = z
  .object({
    depotId: optionalId,
    movedAt: isoDate,
    note: optionalText(300),
    lines: z
      .array(z.object({ itemId: z.string().uuid().optional(), name: optionalText(160), quantity, totalCost: amount.optional().nullable(), lotRef: optionalText(60) }).strict().refine((l) => Boolean(l.itemId || l.name), { message: 'An item id or name' }))
      .min(1)
      .max(500),
  })
  .strict();

export const createSalesOrderSchema = z
  .object({
    contactId: z.string().uuid(),
    orderedAt: isoDate,
    wantedAt: isoDate.optional().nullable(),
    carrier: optionalText(120),
    project: optionalText(120),
    note: optionalText(300),
    lines: z
      .array(z.object({ itemId: optionalId, label: text(200), quantity, unitPrice: amount, discountRate: z.number().min(0).max(100).optional() }).strict())
      .min(1)
      .max(100),
  })
  .strict();
export const salesOrderStepSchema = z.object({ reason: optionalText(300) }).strict();
export const deliverySchema = z
  .object({ deliveredAt: isoDate, depotId: optionalId, carrier: optionalText(120), lines: z.array(z.object({ lineId: z.string().uuid(), quantity: zeroOrQuantity }).strict()).min(1).max(100) })
  .strict();
export const salesInvoiceSchema = z.object({ issuedAt: isoDate, dueAt: isoDate.optional().nullable(), taxAmount: amount.optional(), label: optionalText(200) }).strict();

export const analyticsQuerySchema = z.object({ mois: month.optional() }).strict();
export const costCenterSchema = z.object({ name: text(120), code: optionalText(20), kind: z.enum(COST_CENTER_KINDS), monthlyBudget: amount.optional().nullable() }).strict();
export const assignmentSchema = z.object({ documentId: z.string().uuid(), costCenterId: optionalId }).strict();
export const allocationKeysSchema = z
  .object({ month, basis: optionalText(120), shares: z.array(z.object({ costCenterId: z.string().uuid(), share: z.number().min(0).max(100) }).strict()).min(1).max(100) })
  .strict();

// test.txt D1: the full-cost calculation of a year (SCF manual, chapter 09). Amounts in currency units, quantities
// up to three decimals; bounded, a calculation sheet stays readable.
const costId = z.string().trim().regex(/^[A-Za-z0-9_-]{1,12}$/);
const costAmount = z.number().finite().min(0).max(1e12);
const costQuantity = z.number().finite().min(0).max(1e9);
export const costModelQuerySchema = z.object({ annee: z.coerce.number().int().min(2000).max(2100).optional() }).strict();
export const costModelSchema = z
  .object({
    version: z.number().int().min(0),
    data: z
      .object({
        products: z
          .array(z.object({ id: costId, name: text(120), produced: costQuantity, sold: costQuantity, price: costAmount, openingUnits: costQuantity.default(0), openingValue: costAmount.default(0), materials: costAmount, labour: costAmount, otherDirect: costAmount.default(0) }).strict())
          .max(20),
        centres: z
          .array(
            z
              .object({
                id: costId,
                name: text(120),
                kind: z.enum(['auxiliaire', 'principal']),
                role: z.enum(['approvisionnement', 'production', 'distribution', 'administration']),
                primary: costAmount,
                unit: optionalText(60),
                basis: z.enum(['usage', 'produced', 'sold', 'revenue']).default('usage'),
                usage: z.record(costId, costQuantity).default({}),
                keys: z.record(costId, costQuantity).default({}),
              })
              .strict(),
          )
          .max(20),
        // test.txt I.9: the ABC activities (SCF manual 9.3), each with its cost driver and the use of each product.
        activities: z
          .array(z.object({ id: costId, name: text(120), cost: costAmount, driver: optionalText(60), volume: costQuantity.optional().nullable(), usage: z.record(costId, costQuantity).default({}) }).strict())
          .max(20)
          .default([]),
        reconciliation: z.object({ nonIncorporables: costAmount, supplementaires: costAmount, autresDifferences: z.number().finite().min(-1e12).max(1e12) }).strict(),
      })
      .strict()
      .refine((d) => new Set(d.products.map((p) => p.id)).size === d.products.length && new Set(d.centres.map((c) => c.id)).size === d.centres.length && new Set(d.activities.map((a) => a.id)).size === d.activities.length, { message: 'Each identifier once' }),
  })
  .strict();
