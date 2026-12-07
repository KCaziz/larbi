import { z } from 'zod';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import { CAPEX_KINDS, CAPEX_STATUSES, DOWNTIME_KINDS, MARGIN_COST_BASES, PRODUCTION_CALENDARS, QUALITY_CAUSES, SITE_KINDS } from '../constants/finProduction.js';

// Lot P (2026-12-06): the PMI's production. Same conventions as the business space: amounts in minor
// units, quantities with at most three decimals, unknown fields refused (tab 04_CHAMPS: « valeur non
// reconnue rejetée (422) »).

// Texts: « Texte UTF-8 1 à 250 caractères ; rejet caractères de contrôle ».
// eslint-disable-next-line no-control-regex
const noControl = (s) => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(s);
const text = (max) => z.string().trim().min(1).max(max).refine(noControl, { message: 'Control characters are refused' });
const optionalText = (max) => z.string().trim().max(max).refine(noControl, { message: 'Control characters are refused' }).optional().nullable();
const quantity = z.number().positive().max(1_000_000_000).refine((q) => Math.round(q * 1000) === q * 1000, { message: 'At most three decimals' });
const zeroOrQuantity = z.number().min(0).max(1_000_000_000).refine((q) => Math.round(q * 1000) === q * 1000, { message: 'At most three decimals' });
const hours = z.number().min(0).max(100_000);
const cost = z.number().int().min(0).max(MAX_STORED_AMOUNT);
const isoDate = z.coerce.date();

export const createSiteSchema = z
  .object({
    kind: z.enum(SITE_KINDS),
    name: text(250),
    parentId: z.string().uuid().optional().nullable(),
    // « Capacité horaire : entier », units per hour.
    capacityPerHour: z.number().int().min(0).max(10_000_000).optional().nullable(),
    calendar: z.enum(Object.keys(PRODUCTION_CALENDARS)).optional().nullable(),
    manager: optionalText(160),
    costCenter: optionalText(60),
  })
  .strict();

export const updateSiteSchema = z
  .object({
    name: text(250),
    capacityPerHour: z.number().int().min(0).max(10_000_000).nullable(),
    calendar: z.enum(Object.keys(PRODUCTION_CALENDARS)).nullable(),
    manager: optionalText(160),
    costCenter: optionalText(60),
    archived: z.boolean(),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const createBomSchema = z
  .object({
    productId: z.string().uuid(),
    version: text(60),
    // « Taux pertes : % 0–100 ».
    lossRate: z.number().min(0).max(100).optional().nullable(),
    note: optionalText(500),
    lines: z
      .array(z.object({ componentId: z.string().uuid(), quantity, standardCost: cost.optional().nullable() }).strict())
      .min(1)
      .max(200),
  })
  .strict();

export const createWorkOrderSchema = z
  .object({
    productId: z.string().uuid(),
    workshopId: z.string().uuid(),
    targetQuantity: quantity,
    startAt: isoDate,
    dueAt: isoDate,
    plannedMachineHours: hours.optional().nullable(),
  })
  .strict();

export const workOrderStepSchema = z
  .object({
    // « Clore avec preuve »: the quantities made and the proof (a reference: bon de fin, PV, photo n°...).
    goodQuantity: zeroOrQuantity.optional(),
    scrapQuantity: zeroOrQuantity.optional(),
    actualMachineHours: hours.optional().nullable(),
    proof: text(300).optional(),
    lotRef: optionalText(60),
    closedAt: isoDate.optional(),
  })
  .strict();

export const closeWorkOrderSchema = workOrderStepSchema.refine((body) => body.goodQuantity !== undefined && body.proof, { message: 'The good quantity and the proof are required' }).refine((body) => (body.goodQuantity ?? 0) + (body.scrapQuantity ?? 0) > 0, { message: 'Something was made' });

export const consumptionSchema = z
  .object({
    lotId: z.string().uuid(),
    quantity,
    movedAt: isoDate,
    retour: z.boolean().optional(),
    note: optionalText(300),
  })
  .strict();

export const qualityCheckSchema = z
  .object({
    checkedAt: isoDate,
    processed: quantity,
    scrap: zeroOrQuantity,
    rework: zeroOrQuantity.optional(),
    cause: z.enum(QUALITY_CAUSES).optional().nullable(),
    note: optionalText(300),
  })
  .strict();

// ---- Lot P, 2nd part (2026-12-06): steering ----
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const optionalCost = cost.optional().nullable();

export const steeringQuerySchema = z
  .object({
    mois: month.optional(),
    atelier: z.string().uuid().optional(),
    produit: z.string().uuid().optional(),
    cout: z.enum(MARGIN_COST_BASES).optional(),
  })
  .strict();

export const simulationQuerySchemas = {
  capacite: z.object({ mois: month.optional(), siteId: z.string().uuid(), heures: z.coerce.number().min(0).max(100_000) }).strict(),
  'non-qualite': z.object({ mois: month.optional(), reduction: z.coerce.number().min(0).max(100) }).strict(),
  prix: z.object({ mois: month.optional(), variation: z.coerce.number().min(-100).max(1000), cout: z.enum(MARGIN_COST_BASES).optional() }).strict(),
  energie: z.object({ mois: month.optional(), economie: z.coerce.number().min(0).max(100), capex: z.coerce.number().int().min(0).max(MAX_STORED_AMOUNT).optional() }).strict(),
};

export const downtimeSchema = z
  .object({
    siteId: z.string().uuid(),
    occurredAt: isoDate,
    hours: z.number().positive().max(744),
    kind: z.enum(DOWNTIME_KINDS),
    planned: z.boolean().optional(),
    partsCost: optionalCost,
    labourCost: optionalCost,
    contractorCost: optionalCost,
    note: optionalText(300),
  })
  .strict();

export const capacityPlanSchema = z.object({ siteId: z.string().uuid(), month, availableHours: z.number().min(0).max(744) }).strict();

export const qualityCostSchema = z
  .object({
    month,
    scrapCost: optionalCost,
    reworkHours: z.number().min(0).max(100_000).optional().nullable(),
    hourlyCost: optionalCost,
    claimsCost: optionalCost,
    qualityBudget: optionalCost,
    note: optionalText(300),
  })
  .strict();

export const energyReadingSchema = z
  .object({
    month,
    siteId: z.string().uuid().optional().nullable(),
    kwh: z.number().min(0).max(1_000_000_000),
    // Price of one kWh, in minor units (centimes), decimals allowed.
    unitPrice: z.number().min(0).max(1_000_000),
  })
  .strict();

const projectFields = {
  name: text(160),
  code: optionalText(40),
  kind: z.enum(CAPEX_KINDS),
  status: z.enum(CAPEX_STATUSES),
  siteId: z.string().uuid().nullable(),
  budget: cost,
  committed: cost,
  annualGain: z.number().int().min(-MAX_STORED_AMOUNT).max(MAX_STORED_AMOUNT).nullable(),
  horizonYears: z.number().int().min(1).max(50).nullable(),
  note: optionalText(500),
};
export const createCapexSchema = z
  .object(projectFields)
  .partial({ code: true, status: true, siteId: true, committed: true, annualGain: true, horizonYears: true, note: true })
  .strict();
export const updateCapexSchema = z
  .object(projectFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
