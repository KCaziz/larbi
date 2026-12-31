import { STARTUP_STAGES } from '../constants/activityProfile.js';
import { z } from 'zod';
import { CHECKLIST_STATES, MAX_CHECKLIST_PUBLICS, REFERENTIEL_FORMS, REFERENTIEL_PUBLICS } from '../constants/finReferentiel.js';
import { MAX_STORED_AMOUNT } from './finData.schemas.js';
import {
  BUSINESS_CONTACT_KINDS,
  BUSINESS_DOCUMENT_KINDS,
  BUSINESS_LEGAL_FORMS,
  BUSINESS_PAYMENT_METHODS,
  CLIENT_CATEGORIES,
  COST_NATURES,
  EXPENSE_CATEGORIES,
  REMINDER_CHANNELS,
  STOCK_MOVE_KINDS,
} from '../constants/finBusiness.js';
import { MANDATE_SCOPES, ORGANIZATION_PUBLICS, ORGANIZATION_ROLES } from '../constants/finOrganization.js';
import { ABSENCE_KINDS, CAMPAIGN_CHECKS, CAMPAIGN_INSTRUMENTS, CAMPAIGN_STATUSES, CONTRACTS, PARTNER_REQUEST_STATUSES, PARTNER_TYPES, SHAREABLE_ITEMS } from '../services/finLotG.service.js';
import { FORUM_CATEGORIES, REPORT_REASONS } from '../services/forum.service.js';
import { ASSET_CATEGORIES, LEDGER_JOURNALS } from '../constants/finEmployerRules.js';
import { SPACE_KINDS } from '../services/finPartnerPortal.service.js';
import { SEARCH_MODULES } from '../services/finBusinessTools.service.js';
import { CANDIDATE_STAGES, TRAINING_STATUSES, VACANCY_STATUSES } from '../services/finStaff.service.js';
import { HOLDING_CATEGORIES, HOLDING_KINDS, PROJECT_NATURES, PROJECT_STATUSES, SHARE_ACCESS, VALUATION_MODES } from '../constants/finDiaspora.js';
import { EXPENSE_STAGES, PROJECT_TYPE_KEYS } from '../constants/finProjects.js';
import { HYPOTHESIS_DECISIONS, HYPOTHESIS_LEVELS, hypothesisProblem } from '../utils/hypothesisRules.js';
import { BMC_BLOCKS, CHRONO_STATUSES, CHRONO_UNITS, CHRONO_WINDOW_MAX, PROJECT_MODELS, PROJECT_MODES, PROJECT_TOOLS, SMART_OPERATORS, SMART_STATUSES, STEP_STATUSES, STEP_SOURCE, chronoDependencyError, PROJECT_EXTENSIONS, MAX_COMBINED_MODELS, SWOT_CATEGORIES, TOWS_KINDS, FORECAST_MAX_MONTHS } from '../constants/finProjectDossier.js';
import { AE_RESIDENCES } from '../constants/finAeFormalities.js';
import { RISK_CATEGORIES } from '../services/finRisk.service.js';
import { PASSPORT_ITEMS } from '../services/finPassport.service.js';
import { optionalNif, optionalNis, optionalPhone, optionalTradeRegister } from './fieldRules.js';
import { INCOTERM_CODES, OPERATION_COST_KINDS, OPERATION_KINDS, OPERATION_STATUSES, PIECE_KINDS, PIECE_STATUSES, TRADE_AGREEMENTS } from '../constants/finTrade.js';

// Entrées de l'espace entreprise (P7-02). Mêmes conventions que le reste du
// moteur : montants entiers en centimes, devise obligatoire, champ inconnu
// refusé plutôt qu'ignoré.
//
// Les identifiants fiscaux (NIF, RC, NIS) et le téléphone suivent les règles
// de forme de `fieldRules.js` (R20, 2026-11-28) : des chiffres là où il ne
// peut y avoir que des chiffres, et une longueur plausible.

const amount = z.number().int().min(0).max(MAX_STORED_AMOUNT);
const positiveAmount = z.number().int().positive().max(MAX_STORED_AMOUNT);
const currency = z.string().regex(/^[A-Z]{3}$/);
const shortText = (max) => z.string().trim().min(1).max(max);
const optionalText = (max) => z.string().trim().max(max).optional().nullable();
const isoDate = z.coerce.date();
// 2026-12-20 (recette en ligne): an invoice, a payment or a rate is dated by its day in Algiers (UTC+1, no summer
// time). A time given with it (« 2027-01-01T00:30:00+01:00 », as a management software sends it) is brought back to
// that day, so the invoice of 1 January 00:30 belongs to the new year, not to the one before.
const ALGIERS_OFFSET_MS = 60 * 60 * 1000;
const dayDate = z.coerce.date().transform((date) => {
  const local = new Date(date.getTime() + ALGIERS_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()));
});

export const createBusinessSchema = z
  .object({
    name: shortText(160),
    // P13-05 (ECR-0162 to ECR-0164): the organisation as the client describes it.
    tradeName: optionalText(160),
    publicKey: z.enum(ORGANIZATION_PUBLICS).optional().nullable(),
    sector: optionalText(160),
    wilaya: optionalText(60),
    legalForm: z.enum(BUSINESS_LEGAL_FORMS).optional().nullable(),
    taxId: optionalNif,
    tradeRegister: optionalTradeRegister,
    statisticalId: optionalNis,
    activity: optionalText(160),
    currency,
    fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
  })
  .strict();

// R32-09: the owner's personal account where the payments land (null: unlinked).
export const updateBusinessSchema = createBusinessSchema.extend({ linkedAccountId: z.string().uuid().nullable() }).partial().strict();

// P13-05, lot A: members, mandates.
const futureDate = isoDate.refine((date) => date > new Date(), { message: 'Must be in the future' });
export const inviteMemberSchema = z
  .object({
    email: z.string().trim().email().max(254),
    role: z.enum(ORGANIZATION_ROLES),
    expiresAt: futureDate.optional().nullable(),
  })
  .strict();

export const updateMemberSchema = z
  .object({
    role: z.enum(ORGANIZATION_ROLES).optional(),
    expiresAt: futureDate.optional().nullable(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const grantMandateSchema = z
  .object({
    memberId: z.string().uuid(),
    scope: z.enum(MANDATE_SCOPES),
    purpose: shortText(200),
    startsAt: isoDate.optional(),
    endsAt: isoDate.optional().nullable(),
  })
  .strict()
  .refine((body) => !body.endsAt || body.endsAt > (body.startsAt ?? new Date()), { message: 'The end follows the start', path: ['endsAt'] });

export const createContactSchema = z
  .object({
    kind: z.enum(BUSINESS_CONTACT_KINDS),
    name: shortText(160),
    taxId: optionalNif,
    tradeRegister: optionalTradeRegister,
    email: z.string().trim().email().max(254).optional().nullable(),
    phone: optionalPhone,
    address: optionalText(300),
    country: z.string().regex(/^[A-Z]{2}$/).optional().nullable(),
    note: optionalText(300),
    // ECR-0075: a client's category and credit limit (minor units).
    category: z.enum(CLIENT_CATEGORIES).optional().nullable(),
    creditLimit: z.number().int().min(0).max(MAX_STORED_AMOUNT).optional().nullable(),
  })
  .strict();

export const customerUpdateSchema = z
  .object({
    version: z.number().int().min(1),
    category: z.enum(CLIENT_CATEGORIES).optional().nullable(),
    creditLimit: z.number().int().min(0).max(MAX_STORED_AMOUNT).optional().nullable(),
  })
  .strict()
  .refine((b) => b.category !== undefined || b.creditLimit !== undefined, { message: 'Nothing to change' });

export const customerReminderSchema = z
  .object({
    channel: z.enum(REMINDER_CHANNELS),
    sentAt: isoDate.optional(),
    note: optionalText(300),
    nextActionAt: isoDate.optional().nullable(),
  })
  .strict();

export const contactQuerySchema = z.object({ kind: z.enum(BUSINESS_CONTACT_KINDS).optional() }).strict();

// P13-05, lot B : ce qu'un devis ou une facture vend. La quantité peut être
// décimale (1,5 heure) ; le prix unitaire hors taxe est en centimes.
const lineSchema = z
  .object({
    label: shortText(200),
    quantity: z.number().positive().max(1_000_000).refine((q) => Math.round(q * 1000) === q * 1000, { message: 'At most three decimals' }),
    unitPrice: amount,
    // R25-04: the stock item the line sells (optional).
    itemId: z.string().uuid().optional().nullable(),
  })
  .strict();
const lines = z.array(lineSchema).min(1).max(100);
// R25-04: what a purchase brings into the stock — one lot, at the cost of the invoice.
const stockEntry = z
  .object({
    itemId: z.string().uuid(),
    quantity: z.number().positive().max(1_000_000).refine((q) => Math.round(q * 1000) === q * 1000, { message: 'At most three decimals' }),
    lotRef: z.string().trim().max(60).optional().nullable(),
  })
  .strict();

const datesInOrder = (doc) => (!doc.dueAt || !doc.issuedAt || doc.dueAt >= doc.issuedAt) && (!doc.validUntil || !doc.issuedAt || doc.validUntil >= doc.issuedAt);

export const createDocumentSchema = z
  .object({
    // Lot B : un devis ou une facture ; un avoir passe par sa facture.
    docType: z.enum(['quote', 'proforma', 'invoice']).optional(),
    kind: z.enum(BUSINESS_DOCUMENT_KINDS),
    // Facultatif pour ce que l'organisation émet : FINCLUDIA attribue alors le
    // numéro suivant (FAC-003). Obligatoire pour un achat : c'est celui du
    // fournisseur.
    number: shortText(40).optional(),
    // Une facture en brouillon ne crée aucune créance tant qu'elle n'est pas émise.
    draft: z.boolean().optional(),
    // ECR-0075: the person approves a sale on credit beyond the client's limit.
    approbationPlafond: z.boolean().optional(),
    label: shortText(200),
    contactId: z.string().uuid().optional().nullable(),
    issuedAt: dayDate,
    dueAt: dayDate.optional().nullable(),
    // R63-04 (MI-19): « comptant », due the day of the invoice, or « à terme » with its due date.
    modalite: z.enum(['comptant', 'a_terme']).optional(),
    validUntil: dayDate.optional().nullable(),
    // Hors taxe et taxe sont déclarés tous les deux. Aucun taux de TVA n'est
    // appliqué ici : le taux appartient au document réel, et le projet
    // n'invente pas de règle fiscale. Avec des lignes, le hors taxe est leur
    // somme, et il n'est pas saisi en plus.
    lines: lines.optional(),
    stockEntry: stockEntry.optional(),
    amountExcl: amount.optional(),
    taxAmount: amount.optional(),
    // Coûts directs hors taxe, pour la marge indicative (E012).
    costExcl: amount.optional().nullable(),
    // Lot D : l'opération internationale à laquelle la pièce appartient.
    operationId: z.string().uuid().optional().nullable(),
    // Lot C : la famille et la nature d'un achat.
    category: z.enum(EXPENSE_CATEGORIES).optional().nullable(),
    costNature: z.enum(COST_NATURES).optional().nullable(),
    // 2026-12-20: a sale under the general IFU — goods (5 %) or services (12 %); empty: the activity of the profile.
    ifuNature: z.enum(['biens', 'services']).optional().nullable(),
    // Lot C : réglée en totalité à l'enregistrement (caisse, comptant). 2026-12-20 (the client: « faciliter l'enregistrement
    // de la facturation, de l'encaissement et du décaissement »): or in part — `value`, at most the total.
    reglement: z
      .object({ receivedAt: dayDate, method: z.enum(BUSINESS_PAYMENT_METHODS).optional().nullable(), value: z.number().int().positive().optional() })
      .strict()
      .optional(),
    currency,
    // Lot D bis (FAC-013, FAC-014): an invoice in another currency than the
    // organisation's carries the dated rate it is converted at (1 unit = rate).
    exchange: z.object({ rate: z.number().positive().max(1_000_000), rateDate: dayDate, rateSource: optionalText(120) }).strict().optional(),
    note: optionalText(300),
  })
  .strict()
  .refine(datesInOrder, { message: 'A due or validity date cannot precede the issue date', path: ['dueAt'] })
  .refine((doc) => (doc.lines === undefined) !== (doc.amountExcl === undefined), {
    message: 'Either lines or an amount excluding tax',
    path: ['amountExcl'],
  })
  .refine((doc) => !['quote', 'proforma'].includes(doc.docType) || doc.kind === 'sale', { message: 'A quote is a sale', path: ['kind'] });

// Un brouillon se corrige ; un document émis ne se réécrit plus (CNV-02).
// Le coût direct, lui, n'est pas sur la pièce : il se complète à tout moment.
export const updateDocumentSchema = z
  .object({
    label: shortText(200).optional(),
    contactId: z.string().uuid().optional().nullable(),
    issuedAt: dayDate.optional(),
    dueAt: dayDate.optional().nullable(),
    validUntil: dayDate.optional().nullable(),
    lines: lines.optional(),
    amountExcl: amount.optional(),
    taxAmount: amount.optional(),
    costExcl: amount.optional().nullable(),
    note: optionalText(300),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' })
  .refine((body) => body.lines === undefined || body.amountExcl === undefined, { message: 'Either lines or an amount excluding tax', path: ['amountExcl'] });

// Émettre une facture en brouillon (FAC-003), ou facturer un devis accepté.
export const issueDocumentSchema = z
  .object({
    issuedAt: dayDate.optional(),
    dueAt: dayDate.optional().nullable(),
    approbationPlafond: z.boolean().optional(),
  })
  .strict();

// Un avoir (FAC-007) : toujours sur une facture émise, jamais au-delà de ce
// qu'elle vaut encore.
export const createCreditNoteSchema = z
  .object({
    number: shortText(40).optional(),
    label: shortText(200).optional(),
    issuedAt: dayDate,
    amountExcl: amount,
    taxAmount: amount.optional(),
    note: optionalText(300),
    // R63-06 (MI-22): a discount moves no goods; an accepted return brings the units named back into stock.
    motif: z.enum(['remise', 'retour']).optional(),
    retour: z.array(z.object({ itemId: z.string().uuid(), quantity: z.number().positive().max(1e9) }).strict()).min(1).max(50).optional(),
  })
  .strict()
  .refine((body) => body.amountExcl + (body.taxAmount ?? 0) > 0, { message: 'A credit note is not zero', path: ['amountExcl'] })
  .refine((body) => (body.motif === 'retour') === Boolean(body.retour), { message: 'A return names its units, a discount none', path: ['retour'] });

// Une relance (FAC-008) : préparée par FINCLUDIA, envoyée par la personne.
export const createReminderSchema = z
  .object({
    channel: z.enum(REMINDER_CHANNELS),
    sentAt: isoDate.optional(),
    note: optionalText(300),
    nextActionAt: isoDate.optional().nullable(),
    // TST-00054: the member entrusted with the reminder.
    ownerUserId: z.string().uuid().optional().nullable(),
  })
  .strict();

export const documentQuerySchema = z
  .object({
    kind: z.enum(BUSINESS_DOCUMENT_KINDS).optional(),
    docType: z.enum(['quote', 'proforma', 'invoice', 'credit_note']).optional(),
    from: isoDate.optional(),
    to: isoDate.optional(),
  })
  .strict();

export const createPaymentSchema = z
  .object({
    value: positiveAmount,
    currency,
    // FAC-015: a payment of a foreign-currency invoice, and its dated rate.
    rate: z.number().positive().max(1_000_000).optional(),
    rateDate: dayDate.optional(),
    receivedAt: dayDate,
    method: z.enum(BUSINESS_PAYMENT_METHODS).optional().nullable(),
    note: optionalText(300),
    // AE correctifs §3: the bank reference of the payment — refused a second time (no double).
    reference: z.string().trim().min(1).max(60).optional(),
  })
  .strict();
// AE correctifs §3 (2026-12-20): one payment shared between several invoices.
export const groupedPaymentSchema = z
  .object({
    value: positiveAmount,
    currency,
    receivedAt: dayDate,
    method: z.enum(BUSINESS_PAYMENT_METHODS).optional().nullable(),
    note: optionalText(300),
    reference: z.string().trim().min(1).max(60).optional(),
    allocations: z.array(z.object({ documentId: z.string().uuid(), value: positiveAmount }).strict()).min(1).max(50),
  })
  .strict()
  .refine((b) => new Set(b.allocations.map((a) => a.documentId)).size === b.allocations.length, { message: 'One share per invoice', path: ['allocations'] })
  .refine((b) => b.allocations.reduce((sum, a) => sum + a.value, 0) <= b.value, { message: 'The shares add up to the payment', path: ['allocations'] });

// ECR-0197: hours available, fixed costs (minor units) and target contribution of the period, declared by the person.
// R60-15 (ECR-0264): quantity, unit cost in centimes, and the days the supplier gives to pay (0: paid at once).
export const purchaseSimulationSchema = z.object({ quantite: z.number().positive().max(1e9), coutUnitaire: z.number().int().min(0).max(1e13), delaiJours: z.number().int().min(0).max(365).optional() }).strict();
export const profitabilityQuerySchema = z
  .object({
    from: isoDate.optional(),
    to: isoDate.optional(),
    availableHours: z.coerce.number().finite().positive().max(100000).optional(),
    fixedCosts: z.coerce.number().int().min(0).max(1e12).optional(),
    targetContribution: z.coerce.number().int().min(0).max(1e12).optional(),
    // Point 19 (24/12): how the fixed costs are shared between the services — by revenue (default) or by direct cost.
    allocationKey: z.enum(['ca', 'coutDirect']).optional(),
  })
  .strict();
export const dashboardQuerySchema = z.object({ from: isoDate.optional(), to: isoDate.optional() }).strict();
// test.txt I.8: a value entered for an indicator the platform does not compute (valeur null removes it).
export const indicatorEntrySchema = z
  .object({
    cle: z.string().regex(/^[a-z0-9_]{1,60}$/),
    periode: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    valeur: z.number().finite().min(-1e12).max(1e12).nullable(),
    unite: z.enum(['money', 'ratio', 'nombre', 'jours', 'mois']),
    note: optionalText(300),
    preuve: optionalText(200),
  })
  .strict();

// ---- lot C (P13-05) : stock, budgets, trésorerie ---------------------------------

export const createItemSchema = z
  .object({
    // ECR-0257: a variant names its model item and what distinguishes it; its name and unit come from the model.
    name: shortText(160).optional(),
    unit: shortText(20).optional(),
    reference: optionalText(60),
    parentId: z.string().uuid().optional(),
    variant: optionalText(120),
    category: optionalText(60),
    standardCost: z.number().int().min(0).max(1e13).optional().nullable(),
    listPrice: z.number().int().min(0).max(1e13).optional().nullable(),
  })
  .strict()
  .refine((b) => (b.parentId ? Boolean(b.variant) : Boolean(b.name && b.unit)), { message: 'name and unit, or parentId and variant' });

const quantity = z.number().positive().max(1_000_000_000).refine((q) => Math.round(q * 1000) === q * 1000, { message: 'At most three decimals' });

export const createStockMoveSchema = z
  .object({
    itemId: z.string().uuid(),
    kind: z.enum(STOCK_MOVE_KINDS),
    quantity,
    movedAt: isoDate,
    // Une entrée : son repère de lot et son coût total (achat et frais).
    lotRef: optionalText(60),
    totalCost: amount.optional().nullable(),
    // Une perte ou une sortie : le lot d'où elle vient.
    lotId: z.string().uuid().optional().nullable(),
    documentId: z.string().uuid().optional().nullable(),
    note: optionalText(300),
    // R63-07 (MI-24): why the goods are lost, the proof (report, photo), and the holder's confirmation.
    lossCause: z.enum(['casse', 'manquant', 'retour_fournisseur']).optional(),
    proofRef: optionalText(120),
    confirme: z.boolean().optional(),
  })
  .strict();

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

export const setBudgetSchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES),
    month,
    amount,
  })
  .strict();

export const budgetQuerySchema = z.object({ mois: month.optional() }).strict();
// Point 18: the decision on a pending revision of a budget line.
export const budgetRevisionSchema = z.object({ decision: z.enum(['approve', 'refuse']) }).strict();

export const createCashPositionSchema = z
  .object({
    observedAt: isoDate,
    // Un découvert est un solde aussi : négatif permis.
    amount: z.number().int().min(-MAX_STORED_AMOUNT).max(MAX_STORED_AMOUNT),
    note: optionalText(300),
  })
  .strict();

export const cashPlanQuerySchema = z
  .object({
    // Scénario : les clients paient N jours plus tard (CNV-12, rien n'est créé).
    retardClients: z.coerce.number().int().min(0).max(365).optional(),
    // ECR-0124 / ECR-0095: the orders not invoiced yet, and a production delay (days) on the sales.
    commandes: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    retardProduction: z.coerce.number().int().min(0).max(365).optional(),
  })
  .strict();

// ---- lot D (P13-05) : micro-importation et commerce international ------------------

const country = z.string().regex(/^[A-Z]{2}$/);
// R45: the tariff code of the goods (HS / SH: chapter, heading, sub-heading…), digits with optional dots or spaces.
const tariffCode = z.string().trim().regex(/^\d{2}(?:[ .]?\d{2}){1,4}$/);

export const createOperationSchema = z
  .object({
    kind: z.enum(OPERATION_KINDS),
    reference: shortText(40).optional(),
    label: shortText(200),
    country,
    // R45: origin (when not the provenance), agreement claimed, tariff code.
    originCountry: country.optional().nullable(),
    agreement: z.enum(TRADE_AGREEMENTS).optional().nullable(),
    tariffCode: tariffCode.optional().nullable(),
    counterpartyId: z.string().uuid().optional().nullable(),
    currency,
    // DEC-017 : un Incoterm avec sa version et son lieu nommé.
    incoterm: z.enum(INCOTERM_CODES).optional().nullable(),
    incotermVersion: z
      .string()
      .regex(/^\d{4}$/)
      .optional()
      .nullable(),
    namedPlace: optionalText(120),
    itemId: z.string().uuid().optional().nullable(),
    quantityOrdered: z.number().positive().max(1_000_000_000).optional().nullable(),
    plannedAt: isoDate.optional().nullable(),
    note: optionalText(300),
  })
  .strict();

export const updateOperationSchema = z
  .object({
    label: shortText(200).optional(),
    status: z.enum(OPERATION_STATUSES).optional(),
    originCountry: country.optional().nullable(),
    agreement: z.enum(TRADE_AGREEMENTS).optional().nullable(),
    tariffCode: tariffCode.optional().nullable(),
    counterpartyId: z.string().uuid().optional().nullable(),
    incoterm: z.enum(INCOTERM_CODES).optional().nullable(),
    incotermVersion: z
      .string()
      .regex(/^\d{4}$/)
      .optional()
      .nullable(),
    namedPlace: optionalText(120),
    itemId: z.string().uuid().optional().nullable(),
    quantityOrdered: z.number().positive().max(1_000_000_000).optional().nullable(),
    plannedAt: isoDate.optional().nullable(),
    note: optionalText(300),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const operationCostSchema = z
  .object({
    kind: z.enum(OPERATION_COST_KINDS),
    label: optionalText(200),
    // En unités mineures de SA devise (centimes d'euro, de dinar…).
    amount,
    currency,
    // DEC-015 : combien d'unités de la devise de l'organisation pour une unité de celle du coût.
    rate: z.number().positive().max(1_000_000).optional().nullable(),
    rateDate: dayDate.optional().nullable(),
    rateSource: optionalText(120),
    paidAt: isoDate.optional().nullable(),
    // GP11-F002: « this freight / insurance is not already in the price of the Incoterm ».
    confirmNotIncluded: z.boolean().optional(),
  })
  .strict();

export const operationPieceSchema = z.object({ kind: z.enum(PIECE_KINDS), status: z.enum(PIECE_STATUSES), reference: optionalText(80), note: optionalText(300) }).strict();

export const operationReceptionSchema = z
  .object({ receivedAt: dayDate, quantityReceived: z.number().positive().max(1_000_000_000), quantityDamaged: z.number().min(0).max(1_000_000_000).optional(), itemId: z.string().uuid().optional(), lotRef: optionalText(60), note: optionalText(300) })
  .strict();

export const operationScenarioSchema = z
  .object({ variation: z.coerce.number().min(-0.9).max(5), prixVente: z.coerce.number().int().min(0).max(MAX_STORED_AMOUNT).optional(), fraisVente: z.coerce.number().int().min(0).max(MAX_STORED_AMOUNT).optional() })
  .strict();

// ---- lot E (P13-05) : diaspora ------------------------------------------------------

const rateFields = { rate: z.number().positive().max(1_000_000).optional().nullable(), rateDate: dayDate.optional().nullable(), rateSource: optionalText(120) };

// R42 (2026-12-09): the project space of every public — its type, code, client, revenue or gain expected, start.
const projectSpaceFields = {
  kind: z.enum(PROJECT_TYPE_KEYS).optional().nullable(),
  code: optionalText(40),
  clientName: optionalText(160),
  expectedRevenue: amount.optional().nullable(),
  annualGain: amount.optional().nullable(),
  startAt: isoDate.optional().nullable(),
  // test.txt B5: the rest to do not yet committed, and the analytic key (a cost centre of the organisation).
  remainingToDo: amount.optional().nullable(),
  costCenterId: z.string().uuid().optional().nullable(),
  // test.txt D2: the initial working capital the project needs on top of its budget.
  initialWorkingCapital: amount.optional().nullable(),
};

export const createProjectSchema = z
  .object({
    name: shortText(160),
    nature: z.enum(PROJECT_NATURES).optional(),
    ...projectSpaceFields,
    // « Aucun projet : créer depuis modèle »: the milestones of the type's model, created with the project.
    milestones: z.array(z.object({ label: shortText(200), weight: z.number().int().min(1).max(100), dueAt: dayDate.optional().nullable() }).strict()).max(12).optional(),
    location: optionalText(160),
    managerName: optionalText(160),
    budget: amount,
    currency,
    fundsConfirmed: amount.optional(),
    targetAt: isoDate.optional().nullable(),
    note: optionalText(300),
  })
  .strict();

// R45-C (2026-12-15): the project file — the model, the mode, the tools chosen in their order of priority, and the
// work of each tool (SWOT, SMART, BMC, chronogram, checklist, indicators). Bounded: a file is a working document.
const dossierId = z.string().trim().min(1).max(12);
const score = z.number().int().min(1).max(5);
const dossierDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable();
const measureValue = z.number().finite().min(-1e12).max(1e12).optional().nullable();
const forecastAmount = z.number().finite().min(0).max(1e12);
// A scenario moves the volumes and the costs of the central one (« prudent » 0.8 / 1.1, « favorable » 1.2 / 0.95 by default).
const forecastFactors = z.object({ volume: z.number().finite().min(0.1).max(5), cost: z.number().finite().min(0.1).max(5) }).strict();
// V2-F (2026-12-23): a SWOT factor carries its confidence, source, date and owner; a proposed factor is not a proof, and a
// confirmed one needs its proof; it is linked to objectives, risks, BMC blocks and tasks (many to many); an imperative
// constraint stays above the score.
const swotLink = z.object({ kind: z.enum(['objective', 'risk', 'bmc', 'task']), ref: z.string().trim().min(1).max(60) }).strict();
const swotItem = z
  .object({
    id: dossierId,
    category: z.enum(SWOT_CATEGORIES),
    label: shortText(300),
    proof: optionalText(300),
    impact: score,
    urgency: score,
    confirmed: z.boolean(),
    confidence: z.enum(['low', 'medium', 'high']).optional(),
    source: optionalText(200),
    observedAt: dossierDay,
    ownerName: optionalText(160),
    proposed: z.boolean().optional(),
    imperative: z.boolean().optional(),
    links: z.array(swotLink).max(30).optional(),
  })
  .strict()
  .superRefine((item, ctx) => {
    // A factor saved before the proof existed stays valid; one that carries the new fields (confidence, source, date) is held to it.
    if (item.confirmed && !(item.proof ?? '').trim() && (item.confidence || item.source || item.observedAt)) ctx.addIssue({ code: 'custom', path: ['proof'], message: 'A confirmed factor needs its proof' });
    // SOC-F014 (2026-12-23): a confirmed factor with its proof says how sure it is (explicit confidence).
    if (item.confirmed && (item.proof ?? '').trim() && !item.confidence && (item.source || item.observedAt)) ctx.addIssue({ code: 'custom', path: ['confidence'], message: 'A confirmed factor states its confidence' });
  });
// V2-L (2026-12-23): a hypothesis of the Canvas and the test that settles it. The decision needs its proof, a test its method.
const hypothesisSchema = z
  .object({
    id: z.string().trim().min(1).max(16),
    block: z.enum(BMC_BLOCKS),
    text: z.string().trim().min(1).max(400),
    criticality: z.enum(HYPOTHESIS_LEVELS).optional(),
    confidence: z.enum(HYPOTHESIS_LEVELS).optional(),
    threshold: z.string().trim().max(200).nullable().optional(),
    method: z.string().trim().max(200).nullable().optional(),
    cost: z.number().int().min(0).max(1e13).nullable().optional(),
    owner: z.string().trim().max(120).nullable().optional(),
    dueAt: dossierDay,
    evidence: z.string().trim().max(300).nullable().optional(),
    result: z.string().trim().max(400).nullable().optional(),
    decision: z.enum(HYPOTHESIS_DECISIONS).optional(),
    // GP-F14: the hypothesis of an approved Canvas it was taken from (quoted, never a proof here).
    origine: z.object({ projectId: z.string().max(64), id: z.string().max(16), decision: z.enum(HYPOTHESIS_DECISIONS), resultat: z.string().max(400).optional() }).strict().optional(),
  })
  .strict()
  .superRefine((h, ctx) => {
    const problem = hypothesisProblem(h);
    if (problem) ctx.addIssue({ code: 'custom', path: [problem.missing[0]], message: `${problem.reason}: ${problem.missing.join(', ')}` });
  });
export const projectDossierSchema = z
  .object({
    model: z.enum(PROJECT_MODELS),
    // test.txt B4: the models combined with the main one, and the extensions chosen.
    models: z.array(z.enum(PROJECT_MODELS)).max(MAX_COMBINED_MODELS).refine((list) => new Set(list).size === list.length, { message: 'Each model once' }).default([]),
    extensions: z.array(z.enum(PROJECT_EXTENSIONS)).max(PROJECT_EXTENSIONS.length).refine((list) => new Set(list).size === list.length, { message: 'Each extension once' }).default([]),
    // TR05, GP-F05, MOD19 (2026-12-23): a secondary model is added only on the person's explicit confirmation.
    confirmModels: z.boolean().optional(),
    mode: z.enum(PROJECT_MODES),
    tools: z.array(z.enum(PROJECT_TOOLS)).max(PROJECT_TOOLS.length).refine((list) => new Set(list).size === list.length, { message: 'Each tool once' }),
    swot: z.array(swotItem).max(60),
    // 22/12 (DATA-25): a TOWS strategy may name the SWOT factors it crosses, its decision and the reason of the decision.
    strategies: z
      .array(
        z
          .object({ id: dossierId, kind: z.enum(TOWS_KINDS), label: shortText(300), factorIds: z.array(dossierId).max(10).optional(), decision: z.enum(['a_decider', 'retenue', 'ecartee']).optional(), reason: optionalText(300) })
          .strict()
          .refine((s) => !['retenue', 'ecartee'].includes(s.decision) || (s.reason ?? '').trim().length > 0, { message: 'A decided strategy says why', path: ['reason'] }),
      )
      .max(20),
    templateVersion: z.string().trim().max(20).optional().nullable(),
    smart: z
      .array(
        z
          .object({
            id: dossierId,
            label: shortText(400),
            indicator: optionalText(200),
            base: measureValue,
            target: measureValue,
            operator: z.enum(SMART_OPERATORS),
            unit: optionalText(30),
            dueAt: dossierDay,
            owner: optionalText(120),
            // DATA-29 (2026-12-23): the owner as a member of the organisation (its user id); the name stays for an outside person.
            ownerId: z.string().uuid().optional().nullable(),
            status: z.enum(SMART_STATUSES),
            measure: measureValue,
            // V2-G: the interval, the unit of the base, the date of the base, the means, and the measure with its date, source and proof.
            targetMax: measureValue,
            baseUnit: optionalText(30),
            baseDate: dossierDay,
            frequency: optionalText(60),
            resources: optionalText(300),
            relevance: optionalText(300),
            measuredAt: dossierDay,
            measureSource: optionalText(200),
            proofRef: optionalText(200),
            // V2-K: the due date relative to T0 from the model's library (S4 = end of week 4, M2 = end of month 2), and the proof expected.
            dueRelative: z.string().regex(/^[SM]\d{1,3}$/).optional().nullable(),
            expectedProof: optionalText(200),
            // SOC-F017 (2026-12-23): the earlier measures, one per month — kept by the server, never rewritten by the screen.
            history: z.array(z.object({ period: z.string().regex(/^\d{4}-\d{2}$/), value: z.number().finite(), measuredAt: dossierDay, source: optionalText(200) }).strict()).max(60).optional(),
          })
          .strict()
          .superRefine((o, ctx) => {
            const bad = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
            if (o.operator === 'between') {
              if (o.target === null || o.target === undefined || o.targetMax === null || o.targetMax === undefined) bad('targetMax', 'An interval needs both ends');
              else if (o.targetMax < o.target) bad('targetMax', 'The upper end must not be below the lower one');
            } else if (o.targetMax !== null && o.targetMax !== undefined) bad('targetMax', 'Only an interval has an upper end');
            if (o.baseUnit && o.unit && o.baseUnit !== o.unit) bad('baseUnit', 'The base and the target share one unit');
            // A measure entered before the date and the source existed stays valid; as soon as one is given, both are.
            if ((o.measuredAt || o.measureSource) && !(o.measuredAt && o.measureSource)) bad('measure', 'A measure needs its date and its source');
            if (['valide', 'en_cours', 'atteint', 'non_atteint'].includes(o.status) && (o.target === null || o.target === undefined || !o.unit || !(o.dueAt || o.dueRelative) || !(o.owner || o.ownerId))) bad('status', 'A validated objective needs a target, a unit, a date and an owner');
          }),
      )
      .max(30),
    bmc: z.object(Object.fromEntries(BMC_BLOCKS.map((key) => [key, z.string().trim().max(1000)]))).strict(),
    hypotheses: z.array(hypothesisSchema).max(150).optional(),
    // GP-F14: the approved Canvas this one was taken from; written by the server, sent back as it is (the server keeps its own).
    // DATA-31: sent back by the screen, always replaced by the server's count.
    bmcVersion: z.number().int().min(1).optional(),
    bmcSource: z.object({ projectId: z.string().max(64), nom: z.string().max(160), versionReference: z.number().int().min(1), figeLe: z.string().max(40).nullable(), reprisLe: z.string().max(40), par: z.string().max(64), hypothesesReprises: z.number().int().min(0) }).strict().optional().nullable(),
    // V2-F: where the SWOT was revised (J2, J3, J6); written by the life cycle, sent back as it is.
    swotRevision: z.array(z.object({ phase: z.string().max(12), at: z.string().max(40) }).strict()).max(10).optional(),
    chrono: z
      .object({
        startAt: dossierDay,
        // R05 (2026-12-23): a later start once approved; it moves the revised dates only, never the reference T0.
        revisedStartAt: dossierDay,
        unit: z.enum(CHRONO_UNITS),
        // V2-H: the working calendar (0 = Sunday) and the days off; without it, Sunday to Thursday.
        calendar: z.object({ workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((d) => new Set(d).size === d.length, { message: 'Each day once' }), holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60).default([]) }).strict().optional(),
        // SOC-F023: the firm horizon in windows from today; beyond it a window is indicative.
        firmHorizon: z.number().int().min(1).max(730).optional().nullable(),
        items: z
          .array(z.object({ id: dossierId, label: shortText(200), from: z.number().int().min(1).max(730), to: z.number().int().min(1).max(730), prereq: optionalText(200), owner: optionalText(200), status: z.enum(CHRONO_STATUSES), after: z.array(dossierId).max(10).default([]),
            // DATA-21 (2026-12-23): the kind of each link, by predecessor; without it, end-to-start.
            linkTypes: z.record(dossierId, z.enum(['fd', 'dd', 'ff'])).optional(),
            // V2-H: the revised window, the actual dates with their proof, and an official due date the planning never moves.
            revisedFrom: z.number().int().min(1).max(730).optional().nullable(), revisedTo: z.number().int().min(1).max(730).optional().nullable(),
            actualStart: dossierDay, actualEnd: dossierDay, proofRef: optionalText(200), officialDue: dossierDay, officialSource: optionalText(200),
            // GP01-F015 to F019 (2026-12-23): the proof the model expects; such an activity is done only with its proof.
            expectedProof: optionalText(200) })
            .strict()
            .refine((item) => item.to >= item.from, { message: 'The end comes after the start' })
            .refine((item) => (item.revisedFrom ?? null) === null ? (item.revisedTo ?? null) === null : (item.revisedTo ?? null) !== null && item.revisedTo >= item.revisedFrom, { message: 'A revised window has both ends, the end after the start', path: ['revisedTo'] })
            .refine((item) => !item.actualEnd || (item.actualStart && item.actualEnd >= item.actualStart), { message: 'An actual end follows an actual start', path: ['actualEnd'] })
            .refine((item) => !item.actualEnd || (item.proofRef ?? '').trim().length > 0, { message: 'An actual end needs its proof', path: ['proofRef'] })
            .refine((item) => item.status !== 'fait' || !(item.expectedProof ?? '').trim() || (item.proofRef ?? '').trim().length > 0, { message: 'This activity is done with the proof it expects', path: ['proofRef'] })
            .refine((item) => !item.officialDue || (item.officialSource ?? '').trim().length > 0, { message: 'An official due date names its source', path: ['officialSource'] }))
          .max(60)
          // GP-T14: the activities waited for exist, and never wait for themselves, even through others.
          .refine((items) => chronoDependencyError(items) === null, { message: 'The dependencies form a cycle or name an unknown activity' })
          // GP01-F015 to F019: the next step waits — an activity is not done while one it waits for is still open.
          .refine((items) => items.every((i) => i.status !== 'fait' || (i.after ?? []).every((id) => { const p = items.find((x) => x.id === id)?.status; return i.linkTypes?.[id] === 'dd' ? p === 'en_cours' || p === 'fait' : p === 'fait'; })), { message: 'An activity is done only after the ones it waits for' })
          .refine((items) => items.every((i) => Object.keys(i.linkTypes ?? {}).every((id) => (i.after ?? []).includes(id))), { message: 'A link kind names an activity this one waits for' }),
      })
      .strict()
      // GP-F15: no window beyond the last one of the unit (730 days, 104 weeks or 104 months), nor a firm horizon past it.
      .refine((c) => { const max = CHRONO_WINDOW_MAX[c.unit]; return (c.firmHorizon ?? 1) <= max && c.items.every((i) => [i.from, i.to, i.revisedFrom, i.revisedTo].every((w) => (w ?? 1) <= max)); }, { message: 'A window goes beyond the last one of the unit', path: ['items'] }),
    // test.txt B2: a file started before has no steps yet.
    etapes: z
      .array(
        z
          .object({ id: dossierId, label: shortText(200), proof: optionalText(300), status: z.enum(STEP_STATUSES), reason: optionalText(300), source: z.string().regex(STEP_SOURCE).optional().nullable() })
          .strict()
          .refine((step) => step.status !== 'sans_objet' || (step.reason ?? '').trim().length > 0, { message: 'A step without object says why', path: ['reason'] }),
      )
      .max(30)
      .default([]),
    checklist: z.array(z.object({ id: dossierId, label: shortText(300), done: z.boolean() }).strict()).max(60),
    indicators: z.array(z.object({ id: dossierId, label: shortText(200), value: optionalText(100) }).strict()).max(30),
    // test.txt B5: the hypotheses of the forecast (amounts in the project's currency units, not cents). Hypotheses,
    // never facts: nothing here creates an entry, a sale or a payment.
    forecast: z
      .object({
        horizon: z.number().int().min(1).max(FORECAST_MAX_MONTHS),
        startAt: dossierDay,
        openingCash: forecastAmount,
        minCash: forecastAmount,
        price: forecastAmount,
        quantity: forecastAmount,
        growth: z.number().finite().min(-50).max(100),
        variableCost: forecastAmount,
        fixedCosts: forecastAmount,
        capex: forecastAmount,
        funding: forecastAmount,
        collectionDelay: z.number().int().min(0).max(3),
        paymentDelay: z.number().int().min(0).max(3),
        scenarios: z.object({ prudent: forecastFactors, favorable: forecastFactors }).strict(),
      })
      .strict()
      .nullable()
      .default(null),
  })
  .strict()
  .refine((dossier) => !dossier.models.includes(dossier.model), { message: 'The main model is not combined with itself', path: ['models'] })
  // DATA-25: the factors a strategy crosses exist in the SWOT and match its kind (SO crosses strengths and opportunities…).
  .refine(
    (dossier) => {
      const categoryOf = new Map(dossier.swot.map((f) => [f.id, f.category]));
      return dossier.strategies.every((s) => (s.factorIds ?? []).every((id) => categoryOf.has(id) && s.kind.includes(categoryOf.get(id))));
    },
    { message: 'A strategy crosses factors of the SWOT that match its kind', path: ['strategies'] },
  );

export const updateProjectSchema = z
  .object({
    name: shortText(160).optional(),
    nature: z.enum(PROJECT_NATURES).optional(),
    ...projectSpaceFields,
    location: optionalText(160),
    managerName: optionalText(160),
    budget: amount.optional(),
    fundsConfirmed: amount.optional(),
    targetAt: isoDate.optional().nullable(),
    status: z.enum(PROJECT_STATUSES).optional(),
    note: optionalText(300),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

// test.txt D2 (2026-12-20): a source of the project's financing plan.
const FUNDING_KINDS = ['apport_devises', 'apport_dinars', 'associe', 'credit', 'islamique', 'leasing', 'aide_publique', 'autre'];
const fundingFields = {
  kind: z.enum(FUNDING_KINDS),
  label: shortText(160),
  amount: amount.refine((v) => v > 0, 'A source is a positive amount'),
  currency,
  ...rateFields,
  status: z.enum(['planned', 'confirmed', 'received']),
  expectedAt: dayDate.optional().nullable(),
  annualCostRate: z.number().min(0).max(1).optional().nullable(),
  durationMonths: z.number().int().min(1).max(360).optional().nullable(),
  note: optionalText(300),
};
export const projectFundingSchema = z.object(fundingFields).strict();
export const updateProjectFundingSchema = z
  .object(Object.fromEntries(Object.entries(fundingFields).map(([k, v]) => [k, v.optional()])))
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

// TST-00174: an engagement after the funding (default rules, to be confirmed).
const FOLLOWUP_KINDS = ['report', 'covenant', 'use_of_funds', 'repayment', 'other'];
export const fundingFollowupSchema = z.object({ kind: z.enum(FOLLOWUP_KINDS), label: shortText(200), dueAt: dayDate }).strict();
export const fundingFollowupUpdateSchema = z
  .object({ label: shortText(200).optional(), dueAt: dayDate.optional(), status: z.enum(['open', 'done', 'waived']).optional(), doneAt: dayDate.optional(), evidence: optionalText(300) })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

// TST-00084: tie an issued invoice to a mission (and its milestone).
export const missionInvoiceSchema = z.object({ documentId: z.string().uuid(), milestoneId: z.string().uuid().optional().nullable() }).strict();
export const createMilestoneSchema = z.object({ label: shortText(200), weight: z.number().int().min(1).max(100), dueAt: dayDate.optional().nullable(), hypothesisId: z.string().uuid().optional().nullable() }).strict();

// The body of a step: a proof, a note, a payment date — each step reads what it needs.
export const stepBodySchema = z.object({ proofRef: optionalText(160), note: optionalText(300), paidAt: isoDate.optional() }).strict();

export const createExpenseSchema = z.object({ label: shortText(200), supplier: optionalText(160), amount, currency, ...rateFields, spentAt: isoDate, proofRef: optionalText(160), stage: z.enum(EXPENSE_STAGES).optional() }).strict();

export const projectShareSchema = z.object({ memberId: z.string().uuid(), access: z.enum(SHARE_ACCESS), purpose: shortText(200), endsAt: futureDate.optional().nullable() }).strict();

export const holdingValueSchema = z.object({ value: amount, valuedAt: isoDate, mode: z.enum(VALUATION_MODES), ...rateFields, proofRef: optionalText(160) }).strict();

export const createHoldingSchema = z
  .object({
    kind: z.enum(HOLDING_KINDS),
    category: z.enum(HOLDING_CATEGORIES),
    label: shortText(160),
    country: z.string().regex(/^[A-Z]{2}$/),
    currency,
    value: amount,
    valuedAt: isoDate,
    mode: z.enum(VALUATION_MODES),
    ...rateFields,
    proofRef: optionalText(160),
  })
  .strict();

// ---- lot F (P13-05) : simulateurs, recherche, copilote -------------------------------

// The inputs of a simulator: numbers only, by name; the simulator says which it needs.
export const simulationSchema = z.object({ inputs: z.record(z.string().max(40), z.number().finite().nullable()).refine((r) => Object.keys(r).length <= 20, { message: 'Too many inputs' }) }).strict();

// test.txt D3 (CMP-062): the same horizon for the three sources; every figure optional but the amount and the horizon.
const money = z.number().int().min(0).max(100_000_000_000_000);
const rate = z.number().min(0).max(5);
export const fundingChoiceSchema = z
  .object({
    amount: money,
    months: z.number().int().min(1).max(600),
    own: z.object({ opportunityRate: rate.nullish(), dilution: z.number().min(0).max(1).nullish(), valuation: money.nullish() }).strict().optional(),
    loan: z.object({ annualRate: rate.nullish(), feesRate: rate.nullish(), insuranceRate: rate.nullish(), guarantee: money.nullish() }).strict().optional(),
    grant: z.object({ grantShare: z.number().min(0).max(1).nullish(), delayMonths: z.number().int().min(0).max(120).nullish(), reportingMonths: z.number().int().min(0).max(240).nullish() }).strict().optional(),
  })
  .strict();

// test.txt D4 (CMP-089 / RGL-0153): the same amount, day and recipient for two to five documented channels.
const transferDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const transferChannel = z
  .object({
    label: z.string().trim().min(1).max(80),
    kind: z.enum(['bank', 'postal', 'operator', 'other']),
    feeFixed: money.nullish(),
    feeRate: z.number().min(0).max(1).nullish(),
    rate: z.number().positive().max(1_000_000).nullish(),
    rateDate: transferDay.nullish(),
    rateSource: z.string().trim().max(200).nullish(),
    delayDays: z.number().int().min(0).max(365).nullish(),
    maxAmount: money.nullish(),
    restrictions: z.string().trim().max(300).nullish(),
    source: z.string().trim().max(300).nullish(),
  })
  .strict();
export const transferChoiceSchema = z
  .object({
    amount: money,
    sendCurrency: z.string().regex(/^[A-Z]{3}$/),
    receiveCurrency: z.string().regex(/^[A-Z]{3}$/),
    transferDate: transferDay,
    referenceRate: z.number().positive().max(1_000_000).nullish(),
    referenceRateDate: transferDay.nullish(),
    channels: z.array(transferChannel).min(1).max(5),
  })
  .strict()
  .refine((body) => body.sendCurrency !== body.receiveCurrency, { message: 'Two different currencies', path: ['receiveCurrency'] });

// test.txt D5 (CMP-088): one to four ways of carrying out the same project, each with its documented quote.
const projectScenario = z
  .object({
    label: z.string().trim().min(1).max(80),
    mode: z.enum(['direct', 'turnkey', 'delegated', 'other']),
    provider: z.string().trim().max(120).nullish(),
    quoteAmount: money,
    quoteCurrency: z.string().regex(/^[A-Z]{3}$/).nullish(),
    rate: z.number().positive().max(1_000_000).nullish(),
    rateDate: transferDay.nullish(),
    rateSource: z.string().trim().max(200).nullish(),
    quoteRef: z.string().trim().max(80).nullish(),
    quoteDate: transferDay.nullish(),
    quoteValidUntil: transferDay.nullish(),
    supervisionRate: rate.nullish(),
    contingencyRate: rate.nullish(),
    otherCosts: money.nullish(),
    durationMonths: z.number().int().min(1).max(240),
    advanceRate: z.number().min(0).max(1).nullish(),
    retentionRate: z.number().min(0).max(1).nullish(),
    guaranteeRate: z.number().min(0).max(1).nullish(),
  })
  .strict();
// test.txt E10: the inputs of a calculation formula — numbers, dates (text), lists of numbers, of texts or of small records.
const formulaValue = z.union([
  z.number(),
  z.string().max(60),
  z.boolean(),
  z.array(z.union([z.number(), z.string().max(60), z.record(z.string().max(40), z.union([z.number(), z.string().max(60), z.null()]))])).max(500),
]);
export const formulaSchema = z.object({ entrees: z.record(z.string().max(40), formulaValue).refine((o) => Object.keys(o).length <= 40, 'Too many inputs') }).strict();

export const projectModesSchema = z
  .object({
    currency: z.string().regex(/^[A-Z]{3}$/),
    budget: money.nullish(),
    startDate: transferDay,
    checkMonth: z.number().int().min(0).max(240).nullish(),
    scenarios: z.array(projectScenario).min(1).max(4),
  })
  .strict();

// test.txt E2 (2026-12-22): the offers the person documents herself, and FIFO against CMUP. Nothing is stored.
const offerRow = z
  .object({
    label: z.string().trim().min(1).max(120),
    setupCost: money.nullish(),
    monthlyCost: money.nullish(),
    unitCost: z.number().min(0).max(100_000_000_000_000).nullish(),
    commissionRate: rate.nullish(),
    commitmentMonths: z.number().int().min(0).max(600).nullish(),
    source: z.string().trim().min(1).max(160).nullish(),
    sourceDate: transferDay.nullish(),
  })
  .strict();
export const offersCompareSchema = z
  .object({
    kind: z.enum(['payment', 'financing', 'training', 'invoicing', 'software', 'erp', 'crowdfunding', 'brokers', 'rates', 'pricing', 'acquisition', 'logistics']),
    currency: z.string().regex(/^[A-Z]{3}$/),
    horizonMonths: z.number().int().min(1).max(120),
    units: z.number().min(0).max(1_000_000_000).nullish(),
    volumeAmount: money.nullish(),
    // MES-0605 (R60-59): the person's own limits, all optional.
    constraints: z.object({ maxPerMonth: money.nullish(), maxSetup: money.nullish(), maxCommitmentMonths: z.number().int().min(0).max(600).nullish() }).strict().optional(),
    offers: z.array(offerRow).min(2).max(4),
  })
  .strict();
const stockMove = z
  .object({ type: z.enum(['in', 'out']), quantity: z.number().positive().max(1_000_000_000), unitCost: z.number().min(0).max(100_000_000_000_000).optional() })
  .strict()
  .refine((m) => m.type === 'out' || m.unitCost !== undefined, { message: 'An entry needs its unit cost' });
export const stockMethodsSchema = z
  .object({
    currency: z.string().regex(/^[A-Z]{3}$/),
    openingQty: z.number().min(0).max(1_000_000_000).nullish(),
    openingUnitCost: z.number().min(0).max(100_000_000_000_000).nullish(),
    movements: z.array(stockMove).min(1).max(40),
  })
  .strict();

// test.txt CMP-055: ways of holding the same stock, from what the person documents. Nothing is stored.
const stockLayoutScenario = z
  .object({
    label: z.string().trim().min(1).max(120),
    layout: z.enum(['central', 'perSite', 'supplierHeld', 'other']),
    sites: z.number().int().min(1).max(500).nullish(),
    stockLevel: z.number().min(0).max(1_000_000_000).nullish(),
    unitCost: money.nullish(),
    holdingRate: rate.nullish(),
    leadTimeDays: z.number().min(0).max(3650).nullish(),
    suppliers: z.number().int().min(0).max(1000).nullish(),
    orderQuantity: z.number().min(0).max(1_000_000_000).nullish(),
    orderCost: money.nullish(),
    transportPerOrder: money.nullish(),
    fixedAnnualCost: money.nullish(),
    source: z.string().trim().min(1).max(160).nullish(),
    sourceDate: transferDay.nullish(),
  })
  .strict();
export const stockLayoutSchema = z
  .object({
    currency: z.string().regex(/^[A-Z]{3}$/),
    annualDemand: z.number().min(0).max(1_000_000_000_000),
    scenarios: z.array(stockLayoutScenario).min(1).max(4),
  })
  .strict();

// test.txt D6 (ECR-0018) and D7 (ECR-0184): the orientation of a financing need, and the comparison of up to three
// documented schemes. Nothing is stored.
const docKey = z.enum(['identityAndStatus', 'financialStatements', 'businessPlan', 'quotations', 'invoicesIssued', 'stockInventory', 'bankStatements', 'taxClearance', 'guaranteeDeeds', 'originOfFunds', 'eligibilityFile']);
export const needOrientationSchema = z
  .object({
    need: z.enum(['receivable', 'stock', 'capex', 'growth', 'cashGap']).nullish(),
    amount: money.nullish(),
    months: z.number().int().min(1).max(600).nullish(),
    annualRate: rate.nullish(),
    available: z.array(docKey).max(11).optional(),
    // MES-0593 (R60-59): a guarantee the person can give (unknown when absent) and the own funds she has.
    guaranteeAvailable: z.boolean().nullish(),
    ownFunds: money.nullish(),
  })
  .strict();
const publicScheme = z
  .object({
    label: z.string().trim().min(1).max(80),
    organism: z.enum(['anade', 'angem', 'cnac', 'aapi', 'bank', 'other']),
    source: z.string().trim().max(200).nullish(),
    sourceDate: transferDay.nullish(),
    ceiling: money.nullish(),
    personalShareRate: z.number().min(0).max(1).nullish(),
    annualRate: rate.nullish(),
    feesRate: z.number().min(0).max(1).nullish(),
    guarantee: z.string().trim().max(200).nullish(),
    delayDays: z.number().int().min(0).max(1000).nullish(),
    conditions: z.string().trim().max(600).nullish(),
    documents: z.string().trim().max(600).nullish(),
    eligibilityConfirmed: z.boolean().optional(),
  })
  .strict();
export const publicSchemesSchema = z
  .object({
    amount: money,
    months: z.number().int().min(1).max(600).nullish(),
    today: transferDay,
    schemes: z.array(publicScheme).min(1).max(3),
  })
  .strict();

// test.txt D8 (CMP-017 / CMP-061): conventional credit against Murabaha and Ijara, same asset, same horizon.
export const islamicCompareSchema = z
  .object({
    amount: money,
    months: z.number().int().min(1).max(600),
    contribution: money.nullish(),
    conventional: z.object({ annualRate: rate.nullish(), feesRate: z.number().min(0).max(1).nullish(), insuranceRate: rate.nullish() }).strict().optional(),
    murabaha: z.object({ margin: money.nullish(), feesRate: z.number().min(0).max(1).nullish() }).strict().optional(),
    ijara: z.object({ monthlyRent: money.nullish(), purchasePrice: money.nullish(), feesRate: z.number().min(0).max(1).nullish() }).strict().optional(),
  })
  .strict();

// test.txt D9 (PRT-032 / PRT-019): the guest of a project, from the owner's side; and what the guest sends.
export const projectGuestSchema = z
  .object({
    role: z.enum(['controller', 'financer']),
    name: z.string().trim().min(2).max(160),
    organisation: z.string().trim().max(160).nullish(),
    email: z.string().trim().email().max(190).nullish(),
    purpose: z.string().trim().min(3).max(200),
    validityDays: z.number().int().min(1).max(180),
    consent: z.boolean(),
  })
  .strict();
export const guestIndependenceSchema = z.object({ declaration: z.string().trim().min(20).max(600) }).strict();
export const guestDecisionSchema = z.object({ expenseId: z.string().uuid(), decision: z.enum(['accept', 'reject', 'correction']), note: z.string().trim().min(3).max(500).nullish() }).strict();
export const guestReportSchema = z.object({ status: z.enum(['conform', 'reserves', 'nonconform']), note: z.string().trim().max(500).nullish() }).strict();
export const guestStatusSchema = z.object({ status: z.enum(['received', 'in_review', 'more_info', 'decided_outside']), note: z.string().trim().max(500).nullish() }).strict();

// REC (2026-12-22): « type_objet » of the generic search contract — the kinds are the ones searchBusiness returns.
export const SEARCH_TYPES = ['document', 'contact', 'operation', 'item', 'purchaseOrder', 'salesOrder', 'risk', 'action', 'payment', 'journalEntry', 'vaultDoc', 'workOrder', 'bom', 'hypothesis', 'member', 'formula', 'simulator', 'instrument', 'financing', 'rule', 'project', 'holding', 'projectLot', 'projectTask', 'projectMilestone', 'projectPiece', 'projectChange', 'projectReview', 'projectObligation', 'ledgerPeriod', 'payrollRun', 'report', 'campaign', 'projectExpense', 'projectFunding', 'position', 'training', 'vacancy', 'stockLot', 'reception', 'delivery', 'productionSite', 'qualityCheck', 'startupMilestone', 'financingRequest'];
export const searchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(80),
    type: z.enum(SEARCH_TYPES).optional(),
    // R60-29: the generic contract — a module, a period (AAAA or AAAA-MM), a page and its size.
    module: z.enum(Object.keys(SEARCH_MODULES)).optional(),
    periode: z.string().regex(/^\d{4}(-\d{2})?$/).optional(),
    statut: z.string().trim().min(1).max(40).optional(),
    // R60-58: an amount range in minor units of the organisation's currency, and the order of the results.
    montantMin: z.coerce.number().int().min(0).max(1e15).optional(),
    montantMax: z.coerce.number().int().min(0).max(1e15).optional(),
    // REC-007: the duration (months) a financing offer must reach.
    duree: z.coerce.number().int().min(1).max(600).optional(),
    tri: z.enum(['pertinence', 'recent', 'montant']).optional(),
    page: z.coerce.number().int().min(1).max(1000).default(1),
    taille: z.coerce.number().int().min(1).max(100).default(30),
  })
  .strict();

// R61-7 (REC-164 to 166): the search of an accounting firm.
export const firmSearchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(80),
    type: z.enum(['client', 'piece', 'anomalie', 'revue', 'import', 'correspondance', 'cloture']).optional(),
    periode: z.string().regex(/^\d{4}(-\d{2})?$/).optional(),
    statut: z.string().trim().min(1).max(20).optional(),
  })
  .strict();

export const copilotSchema = z
  .object({
    question: z.string().trim().max(300).optional(),
    intent: z.string().max(40).optional(),
    params: z
      .object({ clientId: z.string().uuid().optional(), number: z.string().max(40).optional() })
      .strict()
      .optional(),
  })
  .strict()
  .refine((body) => body.question || body.intent, { message: 'A question or an intent' });

// ---- lot G (P13-05) : partenaires, personnel, financement participatif, forum ---------

export const offerQuerySchema = z.object({ type: z.enum(PARTNER_TYPES).optional(), wilaya: z.string().trim().max(60).optional() }).strict();

export const partnerRequestSchema = z
  .object({
    offerId: z.string().uuid(),
    motive: shortText(300),
    amount: amount.optional().nullable(),
    message: z.string().trim().max(3000).optional().nullable(),
    sharedItems: z.array(z.enum(SHAREABLE_ITEMS)).max(SHAREABLE_ITEMS.length).optional(),
    // ECR-0161: sent only after confirmation, with consent.
    consent: z.literal(true),
  })
  .strict();

// complement 3, 02: the individual file of an employee (every field optional; null clears it).
const dayText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const employeeDossierSchema = z
  .object({
    birthDate: dayText.nullable().optional(),
    address: optionalText(300),
    phone: optionalText(40),
    nationality: optionalText(80),
    cddReason: optionalText(200),
    cddEndsAt: dayText.nullable().optional(),
    trialEndsAt: dayText.nullable().optional(),
    classification: optionalText(80),
    weeklyHours: z.number().min(0).max(80).nullable().optional(),
    affiliatedAt: dayText.nullable().optional(),
    affiliationProof: optionalText(120),
    site: optionalText(120),
    service: optionalText(120),
    costCentre: optionalText(60),
    bankName: optionalText(120),
    rib: z.string().trim().regex(/^[0-9 ]{20,30}$/).nullable().optional(),
    medicalAt: dayText.nullable().optional(),
    safetyTrainingAt: dayText.nullable().optional(),
    equipmentAt: dayText.nullable().optional(),
    rulesAt: dayText.nullable().optional(),
    exitReason: z.enum(['demission', 'fin_cdd', 'licenciement', 'rupture', 'retraite', 'deces', 'autre']).nullable().optional(),
    noticeDays: z.number().int().min(0).max(365).nullable().optional(),
    finalPayAt: dayText.nullable().optional(),
    certificateAt: dayText.nullable().optional(),
    socialExitAt: dayText.nullable().optional(),
  })
  .strict();

// complement 3, 01: the employer file.
export const employerFileSchema = z
  .object({
    version: z.number().int().min(0),
    cnasNumber: optionalText(40),
    cnasAgency: optionalText(120),
    cnasSince: dayText.nullable().optional(),
    affiliationProof: optionalText(120),
    convention: optionalText(200),
    establishment: optionalText(160),
    managerStatus: z.enum(['cnas', 'casnos', 'a_qualifier']).nullable().optional(),
    managerMandate: optionalText(300),
    rightToEmploy: z.boolean().nullable().optional(),
    // complement 3: the premiums of the collective agreement, in % of the hourly rate (none is set by law).
    nightPremium: z.number().min(0).max(300).nullable().optional(),
    holidayPremium: z.number().min(0).max(300).nullable().optional(),
  })
  .strict();

export const hrDashboardQuerySchema = z.object({ from: isoDate.optional(), to: isoDate.optional(), site: z.string().trim().min(1).max(120).optional() }).strict();

export const employeeSchema = z
  .object({
    fullName: shortText(160),
    position: shortText(120),
    department: optionalText(120),
    contract: z.enum(CONTRACTS),
    managerName: optionalText(160),
    startedAt: isoDate,
    endedAt: isoDate.optional().nullable(),
    leaveRightsPerYear: z.number().min(0).max(366).optional(),
    leaveCarryOver: z.number().min(0).max(366).optional(),
    // Lot G, second part: the payroll conditions (ECR-0265).
    employeeNumber: optionalText(30),
    baseSalary: amount.optional().nullable(),
    partTime: z.boolean().optional(),
    dossier: employeeDossierSchema.optional(),
  })
  .strict();

// complement 3, « Paie et RH » (dossier salarié): a change of the contract may be an amendment (« avenant »),
// signed on a date with its subject; it is kept in the employee's contract history with the fields it changed.
export const updateEmployeeSchema = employeeSchema
  .extend({ amendment: z.object({ signedAt: dayText, subject: shortText(200) }).strict().optional() })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const hrQuerySchema = z.object({ from: isoDate.optional(), to: isoDate.optional() }).strict();

export const absenceSchema = z.object({ kind: z.enum(ABSENCE_KINDS), startsAt: isoDate, endsAt: isoDate, days: z.number().positive().max(366), note: optionalText(300) }).strict();

export const campaignSchema = z
  .object({
    name: shortText(160),
    instrument: z.enum(CAMPAIGN_INSTRUMENTS),
    target: positiveAmount,
    currency,
    preMoney: amount.optional().nullable(),
    startsAt: isoDate.optional().nullable(),
    endsAt: isoDate.optional().nullable(),
    platformName: optionalText(160),
    risks: z.string().trim().max(3000).optional().nullable(),
  })
  .strict();

// Point 4 of the client: a step of the crowdfunding path.
export const campaignJourneyStepSchema = z
  .object({ statut: z.enum(['todo', 'in_progress', 'done']), pieceId: z.string().uuid().nullable().optional(), date: isoDate.nullable().optional(), note: z.string().trim().max(300).nullable().optional() })
  .strict();
export const updateCampaignSchema = z
  .object({
    name: shortText(160).optional(),
    target: positiveAmount.optional(),
    preMoney: amount.optional().nullable(),
    startsAt: isoDate.optional().nullable(),
    endsAt: isoDate.optional().nullable(),
    platformName: optionalText(160),
    platformAuthorization: optionalText(160),
    platformChecked: z.boolean().optional(),
    risks: z.string().trim().max(3000).optional().nullable(),
    status: z.enum(CAMPAIGN_STATUSES).optional(),
    check: z
      .object({ key: z.enum(CAMPAIGN_CHECKS), done: z.boolean() })
      .strict()
      .optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const commitmentSchema = z.object({ amount: positiveAmount, declaredAt: isoDate, source: shortText(160) }).strict();

export const forumQuerySchema = z.object({ category: z.enum(FORUM_CATEGORIES).optional(), q: z.string().trim().max(80).optional() }).strict();

export const forumThreadSchema = z.object({ category: z.enum(FORUM_CATEGORIES), title: shortText(200), body: z.string().trim().min(10).max(5000), consent: z.literal(true) }).strict();

export const forumReplySchema = z.object({ body: z.string().trim().min(2).max(5000) }).strict();

export const forumReportSchema = z.object({ threadId: z.string().uuid().optional(), postId: z.string().uuid().optional(), reason: z.enum(REPORT_REASONS), note: optionalText(300) }).strict();

export const partnerOfferSchema = z
  .object({
    partnerName: shortText(160),
    partnerType: z.enum(PARTNER_TYPES),
    title: shortText(200),
    description: z.string().trim().min(1).max(5000),
    authorization: optionalText(160),
    verifiedAt: isoDate.optional().nullable(),
    wilayas: z.array(z.string().trim().min(1).max(60)).max(58).optional(),
    publics: z.array(z.enum(ORGANIZATION_PUBLICS)).max(10).optional(),
    conditions: z.string().trim().max(5000).optional().nullable(),
    fees: optionalText(300),
    sourceUrl: z.string().trim().url().max(300).optional().nullable(),
    contactEmail: z.string().trim().email().max(254).optional().nullable(),
    // Lot I: the financer's space that answers the requests.
    spaceId: z.string().uuid().optional().nullable(),
    validUntil: dayDate.optional().nullable(),
    active: z.boolean().optional(),
    // REC-007: the declared range and duration, used by the search filters (never a promise of the partner).
    amountMin: z.number().int().min(0).max(1e15).optional().nullable(),
    amountMax: z.number().int().min(0).max(1e15).optional().nullable(),
    currency: z.string().trim().regex(/^[A-Z]{3}$/).optional().nullable(),
    durationMaxMonths: z.number().int().min(1).max(600).optional().nullable(),
  })
  .strict();

export const updatePartnerOfferSchema = partnerOfferSchema.partial().strict();

export const partnerRequestStatusSchema = z.object({ status: z.enum(PARTNER_REQUEST_STATUSES), note: optionalText(300) }).strict();

export const forumDecisionSchema = z.object({ decision: z.enum(['kept', 'removed']), note: optionalText(300) }).strict();
export const forumHeldSchema = z.object({ publish: z.boolean() }).strict();

// ---- lot G, second part: payroll and accounting ----------------------------------------------
const period = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
const payVariables = { baseSalary: amount.optional(), overtime: amount.optional(), bonuses: amount.optional(), nonContributable: amount.optional(), absenceDeduction: amount.optional(), netDeductions: amount.optional(), irregularBonuses: amount.optional() };
export const payslipSchema = z.object({ ...payVariables, partTime: z.boolean().optional() }).strict();
export const payslipUpdateSchema = z
  .object({ ...payVariables, note: optionalText(300) })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
// MES-0551 (24/12): the correction of a validated bulletin — a reason and the variables that change.
export const payslipCorrectionSchema = z.object({ ...payVariables, reason: shortText(300) }).strict();
// SRV-0039: the employee asks to rectify a bulletin; a payroll manager treats or refuses it.
export const payslipRectifySchema = z.object({ motif: z.string().trim().min(5).max(500) }).strict();
export const payslipRectifyAnswerSchema = z.object({ reponse: z.string().trim().min(1).max(500).optional() }).strict();
export const payslipRectifyQuerySchema = z.object({ status: z.enum(['open', 'treated', 'refused']).optional() }).strict();
export const payrollConditionsSchema = z
  .object({ employeeNumber: optionalText(30), socialNumber: optionalText(30), baseSalary: amount.nullable().optional(), partTime: z.boolean().optional() })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
export const payrollRunSchema = z.object({ period }).strict();
// complement 3: a step of the run, with the controller's note (« écarts justifiés »); an empty body is accepted.
export const payrollStepSchema = z.preprocess((v) => v ?? {}, z.object({ note: optionalText(300) }).strict());

const accountCode = z
  .string()
  .trim()
  .regex(/^[1-7][0-9]{1,9}$/);
const ledgerLine = z.object({ account: accountCode, label: optionalText(200), debit: amount.optional(), credit: amount.optional() }).strict();
export const ledgerEntrySchema = z.object({ journal: z.enum(LEDGER_JOURNALS), number: optionalText(40), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), label: shortText(200), lines: z.array(ledgerLine).min(2).max(200), projectId: z.string().uuid().optional().nullable() }).strict();
export const ledgerEntryUpdateSchema = ledgerEntrySchema.partial().strict();
export const ledgerQuerySchema = z
  .object({
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    journal: z.enum(LEDGER_JOURNALS).optional(),
    status: z.enum(['draft', 'validated']).optional(),
    account: z
      .string()
      .regex(/^[1-7][0-9]{0,9}$/)
      .optional(),
  })
  .strict();
const fileContent = z.string().min(1).max(2_000_000);
export const ledgerImportSchema = z.object({ content: fileContent, apply: z.boolean().optional() }).strict();
export const ledgerChartSchema = z.object({ content: fileContent }).strict();
export const ledgerAccountSchema = z.object({ code: accountCode, label: shortText(160) }).strict();
export const ledgerMappingSchema = z.object({ account: accountCode.nullable().or(z.literal('')) }).strict();
export const ledgerPeriodSchema = z.object({ reason: optionalText(300) }).strict();
// AE correctifs T11: the auto-entrepreneur closes its year after confirming it, reopens it with a reason.
export const aeClosingSchema = z.object({ confirm: z.literal(true).optional(), reason: z.string().trim().min(3).max(300).optional() }).strict();
export const ledgerBankCheckSchema = z.object({ account: accountCode, checkedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), statementBalance: z.number().int().min(-MAX_STORED_AMOUNT).max(MAX_STORED_AMOUNT), note: optionalText(300) }).strict();

// ---- lot H: payroll access, HR, fixed assets, bank ----------------------------------------------
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}/);
export const payrollAccessSchema = z.object({ email: z.string().trim().email().max(254).nullable() }).strict();
// R24: the tax side. A period is a year, a month (2026-03), a quarter (2026-T1) or (R45) a half-year (2026-S1).
export const taxQuerySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional(), format: z.enum(['json', 'csv']).optional() }).strict();
// AE correctifs (2026-12-20): the register of a year, its management figures over a chosen period (from … to, both given).
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const registerQuerySchema = z
  .object({ year: z.coerce.number().int().min(2000).max(2100).optional(), format: z.enum(['json', 'csv']).optional(), from: ymd.optional(), to: ymd.optional() })
  .strict()
  .refine((q) => (q.from === undefined) === (q.to === undefined) && (!q.from || q.from <= q.to), { message: 'from and to go together, from first' });
// 2026-12-20: the owner's own money in and out of the activity, and its professional account.
export const ownerMoveSchema = z
  .object({
    kind: z.enum(['solde_initial', 'apport', 'retrait', 'emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation', 'vers_caisse', 'vers_banque']),
    value: z.number().int().positive().max(MAX_STORED_AMOUNT),
    currency: z.string().regex(/^[A-Z]{3}$/),
    movedAt: dayDate,
    method: z.enum(['cash', 'bank', 'ccp', 'cheque', 'other']).optional(),
    note: z.string().trim().max(200).optional(),
  })
  .strict();
export const ownerMoveQuerySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() }).strict();
export const proAccountSchema = z
  .object({ proAccountBank: z.string().trim().max(120).nullable().optional(), proAccountRef: z.string().trim().max(40).nullable().optional() })
  .strict();
export const taxRegimeSchema = z.object({ regime: z.enum(['ifu', 'bnc', 'irg', 'reel']).nullable(), ibsActivity: z.enum(['production', 'btph_tourisme', 'autres']).nullable().optional() }).strict();
// R45: the day the activity started (the G8 is due 30 days after it), null removes it.
export const activityStartSchema = z.object({ startedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable() }).strict();
// R45-E: the label Startup — the day it was obtained (null removes it) and whether it was renewed.
export const startupLabelSchema = z.object({ obtainedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), renewed: z.boolean().optional() }).strict();
export const taxFilingSchema = z
  .object({
    obligation: z.string().trim().regex(/^[A-Z0-9-]{2,20}$/),
    period: z.string().trim().regex(/^\d{4}(-(0[1-9]|1[0-2]|T[1-4]|S[12]))?$/),
    filedAt: day.optional(),
    reference: optionalText(80),
    note: optionalText(500),
  })
  .strict();
// IND-0389: a restatement of the EBE, declared with its reason (centimes are not used: the amount is in the organisation's currency).
export const ebeAdjustmentSchema = z
  .object({
    year: z.number().int().min(2000).max(2100),
    label: z.string().trim().min(2).max(160),
    // In the minor units of the organisation's currency, like the books; negative for a deduction.
    amount: z.number().int().min(-1e13).max(1e13).refine((v) => v !== 0, { message: 'zero' }),
    justification: z.string().trim().min(5).max(400),
    proofRef: z.string().trim().min(1).max(160).optional(),
  })
  .strict();
export const ebeDecisionSchema = z.object({ decision: z.enum(['approve', 'reject']) }).strict();
export const yearQuerySchema = z.object({ year: z.coerce.number().int().min(2000).max(2100).optional() }).strict();
// test.txt C2 (2026-12-16): the closing inventory of a small entity (centimes; the bank and the corrections signed).
const cents = z.number().int().min(-1e13).max(1e13);
const positiveCents = z.number().int().min(0).max(1e13);
export const smallEntityClosingSchema = z
  .object({
    annee: z.number().int().min(2000).max(2100),
    version: z.number().int().min(1).optional(),
    nature: z.enum(['commerce', 'production', 'services']).optional(),
    effectif: z.number().int().min(0).max(100000).optional(),
    caisseOuverture: positiveCents.optional(),
    banqueOuverture: cents.optional(),
    caisseCloture: positiveCents.optional(),
    banqueCloture: cents.optional(),
    stocksOuverture: positiveCents.optional(),
    stocksCloture: positiveCents.optional(),
    immobilisationsCloture: positiveCents.optional(),
    dotations: positiveCents.optional(),
    plusMoinsValues: cents.optional(),
    empruntsCloture: positiveCents.optional(),
    correctionsEmprunts: cents.optional(),
    apportsNets: cents.optional(),
    autresRecettes: positiveCents.optional(),
    autresDepenses: positiveCents.optional(),
    autresMouvements: cents.optional(),
  })
  .strict();
export const staffQuerySchema = z.object({ month: period.optional() }).strict();
export const payrollSealSchema = z.object({ seal: z.string().regex(/^[0-9a-f]{64}$/) }).strict();
export const timesheetSchema = z
  .object({ workedOn: day, hours: z.number().min(0).max(24), overtimeHours: z.number().min(0).max(24).optional(), nightHours: z.number().min(0).max(24).optional(), holidayHours: z.number().min(0).max(24).optional(), note: optionalText(300) })
  .strict();
export const skillSchema = z.object({ skill: shortText(120), level: z.number().int().min(1).max(4) }).strict();
// R61-3: what a position requires — the level as an employee's skill, a weight in the competence index (1 when not given).
export const requirementSchema = z.object({ position: shortText(120), skill: shortText(120), level: z.number().int().min(1).max(4), weight: z.number().positive().max(100).optional() }).strict();
export const trainingSchema = z.object({ title: shortText(160), provider: optionalText(160), employeeId: z.string().uuid().optional().nullable(), plannedAt: day, cost: amount.optional().nullable() }).strict();
export const trainingStatusSchema = z.object({ status: z.enum(TRAINING_STATUSES) }).strict();
export const vacancySchema = z.object({ title: shortText(160), department: optionalText(120), contract: z.enum(CONTRACTS), openedAt: day }).strict();
export const vacancyStatusSchema = z.object({ status: z.enum(VACANCY_STATUSES) }).strict();
export const candidateSchema = z.object({ fullName: shortText(160), note: optionalText(300) }).strict();
export const candidateStageSchema = z.object({ stage: z.enum(CANDIDATE_STAGES), note: optionalText(300) }).strict();
export const assetSchema = z
  .object({ label: shortText(160), category: z.enum(Object.keys(ASSET_CATEGORIES)), account: accountCode.optional(), acquiredAt: day, cost: positiveAmount, durationMonths: z.number().int().min(1).max(1200).optional() })
  .strict();
export const assetDisposalSchema = z.object({ disposedAt: day }).strict();
export const bankQuerySchema = z.object({ account: accountCode.optional() }).strict();
export const bankStatementSchema = z.object({ account: accountCode, content: fileContent }).strict();
export const hrSearchQuerySchema = z
  .object({
    q: z.string().trim().min(2).max(100),
    type: z.enum(['employee', 'contract', 'absence', 'timesheet', 'skill', 'training', 'payslip', 'variable']).optional(),
    page: z.coerce.number().int().min(1).max(1000).optional(),
    taille: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();
export const exportJobSchema = z.object({ kind: z.enum(['documents', 'clients', 'tresorerie', 'coffre']), format: z.enum(['csv', 'pdf']).optional(), query: z.record(z.string().max(40), z.string().max(100)).optional() }).strict();
// ECR-0016 « Planifier » (24/12).
export const exportScheduleSchema = z.object({ kind: z.enum(['documents', 'clients', 'tresorerie', 'coffre']), format: z.enum(['csv', 'pdf']).optional(), frequency: z.enum(['hebdomadaire', 'mensuel']), firstRunAt: z.string().datetime().optional(), query: z.record(z.string().max(40), z.string().max(100)).optional() }).strict();
export const exportLinkSchema = z.object({ jours: z.number().int().min(1).max(7).optional() }).strict();
export const bankPaymentMatchSchema = z.object({ paymentId: z.string().uuid().nullable() }).strict();
export const bankMatchSchema = z.object({ lineId: z.string().uuid().nullable() }).strict();

// ---- lot I: partners' space, crowdfunding report ------------------------------------------------
const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const partnerSpaceSchema = z.object({ name: shortText(160), kind: z.enum(SPACE_KINDS), licences: z.number().int().min(0).max(1_000_000).optional(), anonymityThreshold: z.number().int().min(1).max(100).optional() }).strict();
export const partnerSpaceUpdateSchema = z.object({ name: shortText(160).optional(), licences: z.number().int().min(0).max(1_000_000).optional(), anonymityThreshold: z.number().int().min(1).max(100).optional(), active: z.boolean().optional() }).strict();
export const partnerSpaceMemberSchema = z.object({ email: z.string().trim().email().max(254), role: z.enum(['manager', 'controller', 'member', 'expert', 'auditor', 'trainer']).optional() }).strict();
export const platformLinkSchema = z.object({ spaceId: z.string().uuid().nullable() }).strict();
export const campaignReportSchema = z.object({ from: isoDay, to: isoDay }).strict();
export const partnerAnswerSchema = z.object({ body: z.string().trim().min(1).max(3000), replyToId: z.string().uuid().optional().nullable(), vaultDocId: z.string().uuid().optional().nullable() }).strict();
// R60-3 (ECR-0135): two months to compare, AAAA-MM.
const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const financerCompareQuerySchema = z.object({ a: yearMonth, b: yearMonth }).strict();
export const partnerFileStatusSchema = z.object({ status: z.enum(['received', 'in_review', 'answered', 'closed']), note: optionalText(300) }).strict();
export const partnerMessageSchema = z.object({ kind: z.enum(['piece', 'comment']), body: z.string().trim().min(1).max(3000), dueAt: isoDay.optional().nullable() }).strict();
export const programSchema = z
  .object({ name: shortText(160), audience: optionalText(160), objective: z.string().trim().max(3000).optional().nullable(), startsAt: isoDay, endsAt: isoDay.optional().nullable(), budget: amount.optional().nullable(), currency: currency.optional(), milestones: z.array(shortText(160)).max(50).optional() })
  .strict();
export const programUpdateSchema = z.object({ addMilestone: shortText(160).optional(), milestone: z.object({ index: z.number().int().min(0), done: z.boolean() }).strict().optional() }).strict();
export const cohortSchema = z.object({ name: shortText(160) }).strict();
export const cohortFormationSchema = z.object({ formationId: z.string().uuid(), dueAt: isoDay.optional().nullable() }).strict();
// SRV-0058 (2026-12-24): the search in the regulatory watch, done by the server.
export const regWatchQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    theme: z.enum(['fiscal', 'social', 'douane', 'change', 'commercial', 'bancaire', 'donnees', 'autre']).optional(),
    state: z.enum(['inForce', 'upcoming', 'expired']).optional(),
    nonLues: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
    du: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    au: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();
// SRV-0142 (2026-12-24): a cohort opened to an employer, named by the address of one of its representatives.
export const cohortEmployerAccessSchema = z.object({ email: z.string().trim().email().max(254), organisationId: z.string().uuid().optional() }).strict();
export const cohortInviteSchema = z.object({ emails: z.array(z.string().trim().email().max(254)).min(1).max(500) }).strict();

// ---- lot D bis : registre des risques (ECR-0370), change d'un projet (ECR-0378) ----

const scale = z.number().int().min(1).max(5);
const currencyCode = z.string().regex(/^[A-Z]{3}$/);
export const createRiskSchema = z
  .object({
    category: z.enum(RISK_CATEGORIES),
    operationId: z.string().uuid().optional().nullable(),
    country: optionalText(80),
    counterparty: shortText(255),
    description: optionalText(500),
    probability: scale,
    impact: scale,
    exposure: amount.optional().nullable(),
    guaranteedAmount: amount.optional().nullable(),
    currency: currencyCode.optional().nullable(),
    guarantee: optionalText(255),
    evidenceRef: optionalText(255),
    reviewAt: isoDate,
  })
  .strict();

export const reassessRiskSchema = z
  .object({
    probability: scale.optional(),
    impact: scale.optional(),
    exposure: amount.optional().nullable(),
    guaranteedAmount: amount.optional().nullable(),
    currency: currencyCode.optional().nullable(),
    guarantee: optionalText(255),
    evidenceRef: optionalText(255),
    reviewAt: isoDate.optional(),
    note: optionalText(300),
    close: z.boolean().optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Nothing to change' });

export const riskActionSchema = z.object({ label: shortText(255), ownerName: shortText(160), dueAt: dayDate.optional().nullable() }).strict();

const fxBase = {
  amount: z.number().int().positive().max(MAX_STORED_AMOUNT),
  from: currencyCode,
  to: currencyCode,
  referenceRate: z.number().positive().max(1_000_000),
  referenceDate: isoDate,
  rateSource: optionalText(120),
  rates: z.array(z.number().positive().max(1_000_000)).max(5).optional(),
};
export const projectFxSimulationSchema = z.object({ ...fxBase, variations: z.boolean().optional() }).strict();
export const projectFxScenarioSchema = z.object({ ...fxBase, label: shortText(160) }).strict();

// ---- lot F bis : passeport financier (FAC-010), créances à financer (FAC-011) ----

export const passportSchema = z
  .object({ from: isoDate, to: isoDate, items: z.array(z.enum(PASSPORT_ITEMS)).max(PASSPORT_ITEMS.length) })
  .strict();
export const consentSchema = z.object({ consent: z.literal(true) }).strict();
// MOD06 (2026-12-23): the filters of the board of the tasks of every project.
export const crossTasksQuerySchema = z.object({ owner: z.string().trim().min(1).max(160).optional(), projectId: z.string().uuid().optional() }).strict();
export const disputeSchema = z.object({ disputed: z.boolean(), note: optionalText(300) }).strict();
const rate01 = z.coerce.number().min(0).max(1);
export const financingQuerySchema = z.object({ minAmount: z.coerce.number().int().min(0).max(MAX_STORED_AMOUNT).optional(), advanceRate: rate01.optional(), feeRate: rate01.optional() }).strict();
export const batchSchema = z
  .object({
    label: shortText(160),
    documentIds: z.array(z.string().uuid()).min(1).max(200),
    advanceRate: z.number().gt(0).max(1),
    feeRate: z.number().min(0).lt(1),
  })
  .strict();
export const shareSchema = z
  .object({ kind: z.enum(['passport', 'batch']), id: z.string().uuid(), spaceId: z.string().uuid(), expiresAt: isoDate, consent: z.literal(true) })
  .strict();

// ---- lot I bis : formations et sessions propres à une institution (ECR-0294) ----

export const ownFormationSchema = z.object({ title: shortText(150), description: shortText(3000) }).strict();
export const ownLessonSchema = z.object({ title: shortText(190), text: shortText(20000), minutes: z.number().int().min(1).max(600).optional() }).strict();
export const ownQuizSchema = z
  .object({
    passingScore: z.number().int().min(1).max(100),
    questions: z
      .array(
        z
          .object({
            prompt: shortText(1000),
            choices: z.array(shortText(300)).min(2).max(6),
            correct: z.number().int().min(0).max(5),
            explanation: optionalText(1000),
            critical: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
export const ownPublishSchema = z.object({ publish: z.boolean() }).strict();
export const sessionSchema = z
  .object({ cohortId: z.string().uuid(), formationId: z.string().uuid().optional().nullable(), title: shortText(160), trainerName: shortText(160), trainerUserId: z.string().uuid().optional().nullable(), startsAt: isoDate, endsAt: isoDate, location: optionalText(200) })
  .strict();
export const sessionStatusSchema = z.object({ status: z.enum(['planned', 'done', 'cancelled']) }).strict();
export const attendanceSchema = z.object({ memberId: z.string().uuid(), present: z.boolean() }).strict();


// ---- R23 (2026-11-30): accounting firms (ECR-0129 to 0133) -------------------------------------
const firmPeriod = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const firmMandateSchema = z
  .object({
    spaceId: z.string().uuid(),
    documents: z.boolean(),
    finance: z.boolean(),
    financing: z.boolean(),
    payroll: z.boolean().optional(),
    filing: z.boolean().optional(),
    purpose: shortText(240),
    startsAt: isoDay.optional(),
    endsAt: isoDay.nullable().optional(),
    consent: z.literal(true),
  })
  .strict();
export const firmPieceAnswerSchema = z.object({ answer: z.string().trim().min(1).max(2000) }).strict();
// 2026-12-20: the client's files (multipart text fields) and the thread, the firm's invitations.
const duplicateReason = z.string().trim().min(3).max(300).optional();
// C4: what identifies the document itself (multipart text fields, so the amount arrives as text).
const pieceIdentity = {
  reference: z.string().trim().min(1).max(80).optional(),
  amount: z.coerce.number().int().min(0).max(1e13).optional(),
  documentDate: isoDay.optional(),
};
export const firmPieceFileFieldsSchema = z.object({ answer: z.string().trim().max(2000).optional(), duplicateReason, ...pieceIdentity }).strict();
export const firmDepositFieldsSchema = z.object({ period: firmPeriod, kind: z.enum(['invoice', 'receipt', 'bank', 'payroll', 'tax', 'other']), label: shortText(200), duplicateReason, ...pieceIdentity }).strict();
export const closingProofFieldsSchema = z.object({ kind: z.enum(['depot', 'paiement']), label: z.string().trim().max(160).optional() }).strict();
// C5: link a validated piece to the entry it justifies (`number: null` unlinks it), and/or flag an entry « justificatif requis ».
export const firmProofLinkSchema = z
  .object({ pieceId: z.string().uuid().optional(), number: z.string().trim().min(1).max(40).nullable().optional(), requis: z.boolean().optional() })
  .strict()
  .refine((b) => (b.pieceId && b.number !== undefined) || (typeof b.number === 'string' && b.requis !== undefined), { message: 'A piece and an entry number, or an entry number and the flag' });
export const firmMessageSchema = z.object({ body: z.string().trim().min(1).max(4000), pieceId: z.string().uuid().nullable().optional() }).strict();
export const firmInvitationSchema = z
  .object({ email: z.string().trim().toLowerCase().email().max(254), entityName: shortText(160), contactName: z.string().trim().min(1).max(120).nullable().optional(), mission: shortText(240) })
  .strict();
// Accepting an invitation gives the mandate: the same scopes, dates and consent as a mandate, the firm being the one that invited.
export const firmInvitationAnswerSchema = z
  .object({
    documents: z.boolean().optional(),
    finance: z.boolean().optional(),
    financing: z.boolean().optional(),
    payroll: z.boolean().optional(),
    filing: z.boolean().optional(),
    purpose: shortText(240).optional(),
    startsAt: isoDay.optional(),
    endsAt: isoDay.nullable().optional(),
    consent: z.literal(true).optional(),
  })
  .strict();
export const firmEndSchema = z.object({ note: z.string().trim().max(300).nullable().optional() }).strict();
export const firmDossierSchema = z
  .object({
    dossierStatus: z.enum(['to_start', 'in_progress', 'review', 'done']).optional(),
    assignedMemberId: z.string().uuid().nullable().optional(),
    leadMemberId: z.string().uuid().nullable().optional(),
    reviewerMemberId: z.string().uuid().nullable().optional(),
    expertMemberId: z.string().uuid().nullable().optional(),
    backupMemberId: z.string().uuid().nullable().optional(),
    confirmedRegime: z.enum(['ifu', 'bnc', 'irg', 'reel']).nullable().optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((v) => v !== undefined), { message: 'Nothing to change' });
const FIRM_ROLES = ['manager', 'controller', 'member', 'expert', 'auditor'];
export const firmMemberRoleSchema = z.object({ role: z.enum(FIRM_ROLES) }).strict();
export const firmMemberAddSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254), role: z.enum(FIRM_ROLES) }).strict();
// complement 3 (2026-12-19), 02 « Espace cabinet » and 03 « Circuit de validation ».
export const firmBooksSchema = z.object({ businessId: z.string().uuid().nullable() }).strict();
export const firmMfaSchema = z.object({ requireMfa: z.boolean() }).strict();
export const firmQualitySchema = z.object({ quality: z.enum(['comptable', 'expert_comptable', 'cac']), ref: shortText(80) }).strict();
export const firmQualityDecisionSchema = z.object({ approve: z.boolean() }).strict();
const missionTask = z.object({ id: z.string().max(20).optional(), title: shortText(200), dueAt: isoDay.nullable().optional(), assigneeId: z.string().uuid().nullable().optional(), plannedHours: z.number().min(0).max(10000).nullable().optional(), done: z.boolean().optional() }).strict();
export const firmMissionSchema = z
  .object({
    mandateId: z.string().uuid(),
    kind: z.enum(['tenue', 'revision', 'comptes', 'fiscalite', 'paie', 'conseil', 'audit']),
    title: shortText(160),
    startsAt: isoDay.nullable().optional(),
    endsAt: isoDay.nullable().optional(),
    leadMemberId: z.string().uuid().nullable().optional(),
    feeMode: z.enum(['forfait', 'temps']),
    feeAmount: amount.nullable().optional(),
    hourlyRate: amount.nullable().optional(),
    tasks: z.array(missionTask).max(100).optional(),
  })
  .strict();
export const firmMissionUpdateSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    title: shortText(160).optional(),
    startsAt: isoDay.nullable().optional(),
    endsAt: isoDay.nullable().optional(),
    leadMemberId: z.string().uuid().nullable().optional(),
    feeMode: z.enum(['forfait', 'temps']).optional(),
    feeAmount: amount.nullable().optional(),
    hourlyRate: amount.nullable().optional(),
    tasks: z.array(missionTask).max(100).optional(),
    status: z.enum(['planned', 'in_progress', 'review', 'delivered', 'closed']).optional(),
    closingNote: z.string().trim().min(3).max(2000).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).some((k) => k !== 'version'), { message: 'Nothing to change' });
export const firmTimeSchema = z.object({ day: isoDay, hours: z.number().positive().max(24), activity: shortText(200) }).strict();
export const closingStepSchema = z.preprocess(
  (v) => v ?? {},
  z
    .object({
      version: z.number().int().min(0).optional(),
      key: z.enum(['achats', 'ventes', 'stocks', 'immobilisations', 'tresorerie', 'paie', 'capitaux']).optional(),
      state: z.enum(['a_faire', 'fait', 'sans_objet']).optional(),
      responsable: z.string().trim().max(120).nullable().optional(),
      conclusion: z.string().trim().max(2000).nullable().optional(),
      comment: z.string().trim().max(500).optional(),
      reason: z.string().trim().min(3).max(500).optional(),
      reference: z.string().trim().min(1).max(80).optional(),
      declaration: z.enum(['G1', 'G4', 'G11', 'G12', 'G12bis', 'G13']).optional(),
      proof: z.string().trim().min(1).max(300).optional(),
      filedAt: isoDay.optional(),
      dueAmount: amount.nullable().optional(),
      amount: z.number().int().positive().max(MAX_STORED_AMOUNT).optional(),
      paidAt: isoDay.optional(),
    })
    .strict(),
);
export const firmPieceSchema = z
  .object({ mandateId: z.string().uuid(), period: firmPeriod, kind: z.enum(['invoice', 'receipt', 'bank', 'payroll', 'tax', 'other']), label: shortText(200), dueAt: isoDay.nullable().optional() })
  .strict();
export const firmPieceDecisionSchema = z.object({ decision: z.enum(['validated', 'anomaly']), note: z.string().trim().max(2000).optional() }).strict();
export const firmAssignSchema = z.object({ memberId: z.string().uuid() }).strict();
export const firmCloseSchema = z.object({ note: z.string().trim().min(3).max(2000) }).strict();
export const firmReviewSchema = z.object({ period: firmPeriod, note: z.string().trim().min(3).max(5000) }).strict();

// R25-04: the invoice of a down payment on an accepted quote or pro forma.
export const depositSchema = z
  .object({
    amountExcl: z.number().int().positive(),
    taxAmount: z.number().int().min(0).optional(),
    issuedAt: z.coerce.date().optional(),
    dueAt: z.coerce.date().optional().nullable(),
  })
  .strict();

// R42-04 (2026-12-10): the auto-entrepreneur's formalities (ECR-0036 to ECR-0038, ECR-0201).
export const aeFormalitiesSchema = z
  .object({
    residence: z.enum(AE_RESIDENCES).optional().nullable(),
    debutLe: isoDate.optional().nullable(),
    activite: z.object({ code: optionalText(20), intitule: shortText(200), domaine: optionalText(120) }).strict().optional().nullable(),
    carte: z.object({ delivreeLe: isoDate.optional().nullable(), expireLe: isoDate.optional().nullable() }).strict().optional().nullable(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
export const aeStepSchema = z.object({ done: z.boolean() }).strict();
// R44-07: the publics of the référentiel retained, and the state of one action of its checklists.
export const checklistPublicsSchema = z.object({ publics: z.array(z.enum(REFERENTIEL_PUBLICS)).min(1).max(MAX_CHECKLIST_PUBLICS) }).strict();
// test.txt D1 (2026-12-20): ECR-0379 « Investir en Algérie » — its entries (CHP-03447 to CHP-03452, CHP-03558).
export const investEntriesSchema = z
  .object({
    typeProjet: z.enum(['construction', 'immobilier', 'agriculture', 'commerce', 'industrie', 'services', 'autre']),
    statut: z.enum(['idee', 'preparation', 'en_cours', 'realise']),
    region: z.string().trim().min(1).max(160),
    apport: z.number().int().min(0).max(MAX_STORED_AMOUNT),
    devise: z.string().regex(/^[A-Z]{3}$/),
    paysResidence: z.string().regex(/^[A-Z]{2}$/),
    forme: z.string().regex(/^J\d{2}$/).optional().nullable(),
    avantages: z.boolean().optional(),
    // Audit 26/12 (I01, I02): the capital held by national residents and the outside financing, in %.
    secteurRestreint: z.boolean().optional(),
    capitalNationalPct: z.number().min(0).max(100).optional().nullable(),
    garantieTransfert: z.boolean().optional(),
    financementExterieurPct: z.number().min(0).max(100).optional().nullable(),
  })
  .strict();
export const investPieceSchema = z.object({ obtenue: z.boolean() }).strict();
export const checklistFormSchema = z.object({ forme: z.enum(REFERENTIEL_FORMS).nullable() }).strict();
// test.txt « partiel » (2026-12-19): a task of the organisation.
export const orgTaskSchema = z
  .object({ title: z.string().trim().min(1).max(200), origin: z.string().max(40).optional().nullable(), owner: optionalText(120), dueAt: z.coerce.date().optional().nullable(), note: optionalText(500) })
  .strict();
export const orgTaskUpdateSchema = z
  .object({ version: z.number().int().min(1), title: z.string().trim().min(1).max(200).optional(), owner: optionalText(120), dueAt: z.coerce.date().optional().nullable(), note: optionalText(500), status: z.enum(['todo', 'doing', 'done']).optional() })
  .strict();
export const checklistActionSchema = z.object({ etat: z.enum(CHECKLIST_STATES), note: optionalText(300) }).strict();


// complement 3, espace cabinet partie 06: API tokens, webhooks, and the calls of a firm's software.
const API_SCOPE_LIST = ['entities', 'accounts', 'entries.read', 'entries.write', 'invoices', 'trial-balance', 'statements', 'declarations', 'documents', 'periods'];
const WEBHOOK_EVENT_LIST = ['entry.created', 'entry.validated', 'period.closed', 'declaration.visa_2', 'regulation.updated'];
export const firmApiTokenSchema = z.object({ name: shortText(80), scopes: z.array(z.enum(API_SCOPE_LIST)).min(1).max(API_SCOPE_LIST.length), days: z.number().int().min(1).max(730).nullable().optional() }).strict();
export const firmWebhookSchema = z.object({ url: z.string().trim().url().max(500), events: z.array(z.enum(WEBHOOK_EVENT_LIST)).min(1).max(WEBHOOK_EVENT_LIST.length) }).strict();
export const firmWebhookUpdateSchema = z.object({ active: z.boolean().optional(), events: z.array(z.enum(WEBHOOK_EVENT_LIST)).min(1).max(WEBHOOK_EVENT_LIST.length).optional() }).strict();
const apiDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const apiRangeQuerySchema = z.object({ from: apiDay.optional(), to: apiDay.optional(), status: z.enum(['draft', 'validated']).optional(), journal: z.enum(LEDGER_JOURNALS).optional(), year: z.coerce.number().int().min(2000).max(2100).optional() }).strict();
// An entry sent by a software: the screen's entry, plus its own reference to refuse a second import of it.
export const apiEntrySchema = ledgerEntrySchema.extend({ externalId: optionalText(80) });

// 2026-12-19: simple electronic signatures.
const signable = z.enum(['document', 'bulletin', 'rapport', 'periode']);
export const signatureQuerySchema = z.object({ objet: signable, id: z.string().uuid() }).strict();
export const signatureSchema = z
  .object({
    objet: signable,
    id: z.string().uuid(),
    mode: z.enum(['trace', 'nom']),
    trace: z.string().max(200_000).optional(),
    nom: z.string().trim().min(2).max(160).optional(),
    password: z.string().min(1).max(200),
    code: z.string().regex(/^\d{6}$/).optional(),
  })
  .strict()
  .refine((b) => (b.mode === 'trace' ? Boolean(b.trace) : Boolean(b.nom)), { message: 'The drawn signature or the typed name', path: ['mode'] });

// ---- test.txt F2 (2026-12-22): the statutory auditors' space --------------------------------------------------------
const auditDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const auditAppointSchema = z.object({ spaceId: z.string().min(1).max(191), assemblyAt: auditDay, years: z.literal(3).optional() }).strict();
export const auditRevokeSchema = z.object({ reason: shortText(240).min(3) }).strict();
export const auditRespondSchema = z.object({ accept: z.boolean() }).strict();
export const auditQualitySchema = z.object({ ref: shortText(80).min(2) }).strict();
// The multipart text fields of the auditor's file and of the client's answer.
export const auditItemFieldsSchema = z.object({ kind: z.enum(['program', 'finding', 'request', 'conclusion', 'report']), title: shortText(200).min(2), body: z.string().max(8000).optional() }).strict();
export const auditAnswerFieldsSchema = z.object({ response: z.string().min(2).max(4000) }).strict();
// 2026-12-25: these routes take JSON or a form with its file; before the upload middleware the fields of a form are not
// read yet, so the route checks what is there (each field optional, nothing unknown) and the handler requires the full set.
export const auditItemBodySchema = auditItemFieldsSchema.partial().optional();
export const auditAnswerBodySchema = auditAnswerFieldsSchema.partial().optional();

// ---- test.txt F3 (2026-12-22): the carriers' and the insurers' light functions -------------------------------------------
const partnerDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
// The multipart fields of a policy arrive as text: numbers are coerced, empty fields are simply not sent.
export const insuranceFieldsSchema = z
  .object({
    insurer: shortText(160),
    policyNumber: shortText(80),
    coverage: shortText(300),
    insuredAmount: z.coerce.number().positive().max(1e13).optional(),
    currency: z.string().trim().length(3).optional(),
    startsAt: partnerDay.optional(),
    expiresAt: partnerDay,
  })
  .strict();
// 2026-12-24: the route takes JSON or a form with its file. Before the upload middleware the fields of a form are not read
// yet, so the route checks what is there (every field optional, nothing unknown); the handler then requires the full set.
export const insuranceBodySchema = insuranceFieldsSchema.partial().optional();
export const insuranceUpdateSchema = z
  .object({
    expiresAt: partnerDay.optional(),
    claimStatus: z.enum(['none', 'declared', 'settled', 'rejected']).optional(),
    claimNote: z.string().trim().max(500).nullable().optional(),
    claimAmount: z.number().positive().max(1e13).nullable().optional(),
  })
  .strict();
export const insuranceCoverSchema = z
  .object({
    insurer: shortText(160),
    product: shortText(160),
    guarantees: z.array(shortText(200)).min(1).max(40),
    exclusions: z.array(shortText(200)).max(40).optional(),
    premiumRate: z.number().min(0).max(100).nullable().optional(),
    costNote: z.string().trim().max(300).nullable().optional(),
    source: shortText(200),
    sourceDate: partnerDay,
    active: z.boolean().optional(),
  })
  .strict();
export const insuranceCompareSchema = z.object({ coverIds: z.array(z.string().min(1).max(191)).min(2).max(3), insuredValue: z.number().positive().max(1e13).optional() }).strict();
export const insuranceQuoteSchema = z
  .object({ coverId: z.string().min(1).max(191), operationId: z.string().min(1).max(191).optional(), insuredValue: z.number().positive().max(1e13).optional(), currency: z.string().trim().length(3).optional(), note: z.string().trim().max(500).optional() })
  .strict();
export const carrierInviteSchema = z
  .object({ role: z.enum(['forwarder', 'carrier']), name: shortText(160).min(2), organisation: shortText(160).optional(), email: z.string().trim().email().max(190).optional(), validityDays: z.number().int().min(1).max(90), consent: z.boolean() })
  .strict();
export const carrierMilestoneSchema = z.object({ milestone: z.enum(['pickup', 'departed', 'transit', 'customs', 'arrived', 'delivered']), occurredAt: partnerDay, note: z.string().trim().max(300).optional() }).strict();
export const carrierProofFieldsSchema = z.object({ note: z.string().trim().max(300).optional() }).strict();

// R57-1: what one unit of a service costs directly and takes in time (ECR-0026, ECR-0197).
// Point 14 of the client: attach a purchase line to a service, or detach it.
export const purchaseLineServiceSchema = z.object({ serviceProfileId: z.string().uuid().nullable() }).strict();
export const serviceProfileSchema = z
  .object({
    label: z.string().trim().min(1).max(200),
    directCost: amount.nullable().optional(),
    minutesPerUnit: z.number().finite().min(0).max(100000).nullable().optional(),
    targetHourly: amount.nullable().optional(),
    note: z.string().trim().max(300).optional().nullable(),
  })
  .strict();

// R60-21 (MES-0044): the minimum rate of the services of a quote.
export const minimumRatesSchema = z
  .object({
    prestations: z.array(z.string().trim().min(1).max(200)).min(1).max(50),
    fraisIndirects: amount.nullable().optional(),
    contributionCible: amount.nullable().optional(),
    unites: z.number().finite().positive().max(1e9).nullable().optional(),
  })
  .strict();

// R57-3: how the financer ranks a consented file (null removes the ranking), and a private note on one of its figures.
export const partnerRankSchema = z.object({ ranking: z.enum(['prioritaire', 'a_etudier', 'en_attente', 'ecarte']).nullable() }).strict();
export const partnerAnnotationSchema = z.object({ target: z.string().trim().min(1).max(40), body: z.string().trim().min(1).max(500) }).strict();

// R57-5 (ECR-0358): the scenario of the cash an import needs — what is paid, what is expected and when (nothing is stored).
export const importCashSchema = z
  .object({
    purchase: amount.refine((v) => v > 0, { message: 'The purchase price is positive' }),
    costs: amount.optional(),
    storageDays: z.number().int().min(0).max(730).optional(),
    reserve: amount.optional(),
    sales: z.array(z.object({ days: z.number().int().min(0).max(730), amount: amount.refine((v) => v > 0, { message: 'A sale is positive' }) }).strict()).max(24).optional(),
  })
  .strict();

// V2-B (2026-12-23): one move of the life cycle of a project.
// test.txt GP01-F002 (2026-12-23): the missions of an auto-entrepreneur's project; amounts in centimes.
export const projectGp01MissionsSchema = z
  .object({
    availableHours: z.number().int().min(0).max(10_000).nullable(),
    minHourlyRate: z.number().int().min(0).max(1e12).nullable().optional(),
    missions: z
      .array(
        z
          .object({
            id: z.string().trim().min(1).max(12),
            client: z.string().trim().min(1).max(160),
            object: z.string().trim().min(1).max(300),
            priceNet: z.number().int().min(0).max(1e12).nullable(),
            days: z.number().int().min(0).max(3650).nullable().optional(),
            hours: z.number().min(0).max(10_000).nullable(),
            // GP01-F007: the hours really worked on the mission (the planned ones are `hours`).
            hoursDone: z.number().min(0).max(10_000).nullable().optional(),
            conditions: z.string().trim().max(500).nullable().optional(),
            orderRef: z.string().trim().max(80).nullable().optional(),
            testBudget: z.number().int().min(0).max(1e12).nullable().optional(),
          })
          .strict(),
      )
      .max(60),
  })
  .strict();

export const projectPhaseSchema = z
  .object({
    to: z.enum(['draft', 'framed', 'validating', 'approved', 'running', 'acceptance', 'closed', 'suspended', 'blocked', 'abandoned']),
    note: z.string().trim().max(300).optional(),
    // LAT1, LAT2, J6 (2026-12-23): the action and next review of a pause, the proof of an abandon, the lessons and who follows what stays open.
    action: z.string().trim().max(300).optional(),
    nextReviewAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    proofRef: z.string().trim().max(200).optional(),
    lessons: z.string().trim().max(2000).optional(),
    remainingOwner: z.string().trim().max(160).optional(),
  })
  .strict();

// V2-A and V2-C (2026-12-23): the qualification and the charter of a project. A field may be sent empty: it becomes unknown.
const maybe = (schema) => z.union([z.literal(''), schema]).optional().nullable();
export const projectQualificationSchema = z
  .object({
    statusKind: maybe(z.enum(['acquis', 'vise'])),
    status: maybe(z.string().trim().max(160)),
    activity: maybe(z.string().trim().max(200)),
    residence: maybe(z.enum(['algerie', 'etranger', 'mixte'])),
    // DATA-09 (2026-12-23): the legal form from a controlled list; DATA-10: the tax residence and the exchange residence
    // are two answers (a non-resident for the exchange may be tax resident, and the reverse).
    legalForm: maybe(z.enum(['auto_entrepreneur', 'personne_physique_ifu', 'personne_physique_reel', 'eurl', 'sarl', 'snc', 'spas', 'spa', 'association', 'cooperative', 'autre'])),
    fiscalResidence: maybe(z.enum(['algerie', 'etranger'])),
    exchangeResidence: maybe(z.enum(['resident', 'non_resident'])),
    partners: maybe(z.number().int().min(0).max(1000)),
    employees: maybe(z.number().int().min(0).max(100000)),
    context: maybe(z.enum(['creation', 'exploitation', 'croissance', 'changement_statut', 'international', 'financement', 'difficulte', 'cessation'])),
    objective: maybe(z.string().trim().max(300)),
    resources: maybe(z.string().trim().max(300)),
    currency: maybe(z.string().trim().length(3)),
    financingAsked: maybe(z.number().int().min(0)),
    financingConfirmed: maybe(z.number().int().min(0)),
    deadline: maybe(z.coerce.date()),
    // DATA-08 (2026-12-23): the date this answer of the qualification takes effect; today when left out.
    effectiveAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });

export const projectCharterSchema = z
  .object({
    objective: z.string().trim().min(3).max(300),
    scope: z.string().trim().max(600).optional(),
    exclusions: z.string().trim().max(600).optional(),
    beneficiary: z.string().trim().max(160).optional(),
    deliverables: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  })
  .strict();

// V2-D and V2-E (2026-12-23): work packages, tasks, pieces and obligations of a project.
const uuid = z.string().uuid();
const linkSchema = z.object({ kind: z.enum(['objective', 'bmc', 'risk', 'milestone', 'swot']), ref: z.string().trim().min(1).max(60) }).strict();
export const projectLotSchema = z
  .object({
    parentId: uuid.optional().nullable(),
    title: z.string().trim().min(1).max(160),
    deliverable: z.string().trim().max(300).optional().nullable(),
    ownerName: z.string().trim().max(160).optional().nullable(),
    // DATA-14: the owner as a member (its user id).
    ownerId: z.string().uuid().optional().nullable(),
    acceptance: z.string().trim().max(300).optional().nullable(),
    targetCost: z.number().int().min(0).optional().nullable(),
    position: z.number().int().min(0).max(10000).optional(),
  })
  .strict();
export const projectLotUpdateSchema = projectLotSchema.partial().strict().refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
const taskFields = {
  workPackageId: uuid.optional().nullable(),
  title: z.string().trim().min(1).max(200),
  ownerName: z.string().trim().max(160).optional().nullable(),
  validatorName: z.string().trim().max(160).optional().nullable(),
  // DATA-17, DATA-15: the owner and the validator as members; the one activity of the chronogram the task serves.
  ownerId: z.string().uuid().optional().nullable(),
  validatorId: z.string().uuid().optional().nullable(),
  activityId: z.string().trim().min(1).max(40).optional().nullable(),
  priority: z.enum(['low', 'normal', 'high', 'critical']).optional(),
  weight: z.number().min(0).max(1000).optional(),
  durationDays: z.number().min(0).max(10000).optional().nullable(),
  effortHours: z.number().min(0).max(100000).optional().nullable(),
  proofRef: z.string().trim().max(200).optional().nullable(),
  links: z.array(linkSchema).max(30).optional(),
  // GP-F09 (2026-12-23): the tasks this one waits for.
  dependsOn: z.array(uuid).max(20).optional(),
};
export const projectTaskSchema = z.object({ ...taskFields, recurrenceKey: z.string().trim().min(1).max(120).optional() }).strict();
export const projectTaskUpdateSchema = z.object({ ...Object.fromEntries(Object.entries(taskFields).map(([k, v]) => [k, v.optional()])), version: z.number().int().optional() }).strict().refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' });
export const projectTaskOrderSchema = z.object({ ids: z.array(uuid).min(1).max(500) }).strict();
export const projectTaskMoveSchema = z.object({ to: z.enum(['todo', 'doing', 'blocked', 'review', 'accepted', 'rejected']), note: z.string().trim().max(300).optional() }).strict();
export const projectPieceSchema = z
  .object({
    pieceKey: z.string().trim().min(1).max(120),
    label: z.string().trim().min(1).max(200),
    confidentiality: z.enum(['internal', 'restricted', 'shared']).optional(),
    proofRef: z.string().trim().max(200).optional().nullable(),
    note: z.string().trim().max(300).optional().nullable(),
  })
  .strict();
export const projectPieceMoveSchema = z.object({ to: z.enum(['draft', 'submitted', 'validated', 'rejected', 'acknowledged']), note: z.string().trim().max(300).optional() }).strict();
export const projectObligationSchema = z
  .object({
    ruleKey: z.string().trim().min(1).max(120),
    period: z.string().trim().min(1).max(20),
    trigger: z.string().trim().min(1).max(80),
    label: z.string().trim().min(1).max(200),
    dueAt: z.coerce.date().optional().nullable(),
  })
  .strict();
// DATA-47 (2026-12-23): the official status of an obligation, with its proof and date.
// GP-F03, SOC-F004 (2026-12-23): the composition previewed before the dossier is instantiated.
export const projectCompositionPreviewSchema = z
  .object({
    model: z.enum(PROJECT_MODELS),
    models: z.array(z.enum(PROJECT_MODELS)).max(MAX_COMBINED_MODELS).default([]),
    extensions: z.array(z.enum(PROJECT_EXTENSIONS)).max(PROJECT_EXTENSIONS.length).default([]),
    mode: z.enum(PROJECT_MODES),
    context: z.enum(['creation', 'exploitation', 'croissance', 'changement_statut', 'international', 'financement', 'difficulte', 'cessation']).optional(),
  })
  .strict();
export const projectObligationOfficialSchema = z.object({ status: z.enum(['non_filed', 'filed', 'accepted', 'rejected']), ref: z.string().trim().max(200).optional(), at: z.coerce.date().optional() }).strict();
export const projectObligationMoveSchema = z.object({ to: z.enum(['to_check', 'open', 'done', 'not_applicable']), note: z.string().trim().max(300).optional(), dueAt: z.coerce.date().optional(), pieceKey: z.string().trim().max(120).optional() }).strict();

/** test.txt V2-J GP11/GP12 (2026-12-23): the trade file of an import or export project. Every field optional: an unknown stays unknown. */
const tradeText = z.string().trim().max(300).nullable().optional();
export const projectTradeFileSchema = z
  .object({
    qualification: z
      .object({
        activity: tradeText,
        product: tradeText,
        destination: tradeText,
        tradeType: z.enum(['resale', 'inputs', 'equipment', 'services']).nullable().optional(),
        counterpart: tradeText,
        restrictions: z.enum(['none', 'yes', 'unknown']).nullable().optional(),
        authorization: z.enum(['none', 'required', 'obtained']).nullable().optional(),
        market: tradeText,
        certification: tradeText,
        clientRisk: tradeText,
      })
      .strict()
      .optional(),
    bank: z
      .object({
        method: z.enum(['transfer', 'documentary_credit', 'remittance', 'other']).nullable().optional(),
        agencyRef: tradeText,
        taxProof: tradeText,
        exemptionReason: tradeText,
      })
      .strict()
      .optional(),
    clearance: z.object({ required: z.boolean().optional(), proofRef: tradeText, closedAt: z.string().date().nullable().optional() }).strict().optional(),
    micro: z
      .object({
        holder: z.object({ authorizationRef: tradeText, authorizationExpiresAt: z.string().date().nullable().optional(), residence: tradeText, account: tradeText, activityType: tradeText }).strict().optional(),
        limit: z.object({ value: z.number().int().min(0).max(1e13).nullable().optional(), source: tradeText, ruleVersion: tradeText }).strict().optional(),
        voyages: z
          .array(
            z
              .object({
                id: z.string().trim().min(1).max(12),
                label: tradeText,
                destination: tradeText,
                startAt: z.string().date().nullable().optional(),
                endAt: z.string().date().nullable().optional(),
                period: z.string().trim().max(20).nullable().optional(),
                valueDeclared: z.number().int().min(0).max(1e13).nullable().optional(),
                ownFunds: z.number().int().min(0).max(1e13).nullable().optional(),
                budget: z.object({ purchase: z.number().int().min(0).max(1e13), fees: z.number().int().min(0).max(1e13), units: z.number().int().min(0).max(1e7) }).strict().optional(),
                products: z
                  .array(z.object({ ref: z.string().trim().min(1).max(60), label: tradeText, qty: z.number().int().min(0).max(1e7).nullable().optional(), supplier: tradeText, unitPrice: z.number().int().min(0).max(1e13).nullable().optional(), origin: tradeText, excluded: z.boolean().optional() }).strict())
                  .max(100)
                  .optional(),
                releaseProof: tradeText,
                units: z.object({ received: z.number().int().min(0).max(1e7).optional(), sold: z.number().int().min(0).max(1e7).optional(), returned: z.number().int().min(0).max(1e7).optional(), lost: z.number().int().min(0).max(1e7).optional() }).strict().optional(),
                closedAt: z.string().date().nullable().optional(),
                // GP02-F005 (2026-12-23): the customs pieces of the trip, by reference.
                customs: z.object({ invoiceRef: tradeText, paymentRef: tradeText, declarationRef: tradeText }).strict().optional(),
                // GP02-F007 / F008: the net sales of the lot, what was collected, the other costs given to it once, the planned unit price.
                sales: z.object({ revenueNet: z.number().int().min(0).max(1e13).nullable().optional(), collected: z.number().int().min(0).max(1e13).nullable().optional(), otherFees: z.number().int().min(0).max(1e13).nullable().optional(), plannedUnitPrice: z.number().int().min(0).max(1e13).nullable().optional() }).strict().optional(),
              })
              .strict(),
          )
          .max(50)
          .optional(),
      })
      .strict()
      .optional(),
    // GP11-F004, GP12-F002, F004 and F007 (2026-12-23).
    transport: z
      .object({ carrier: tradeText, insurance: tradeText, documents: tradeText, declarationRef: tradeText, duties: z.number().int().min(0).max(1e13).nullable().optional(), receivedAt: z.string().date().nullable().optional(), receptionProof: tradeText, serviceProof: tradeText, anomalies: tradeText })
      .strict()
      .optional(),
    contract: z
      .object({ client: tradeText, contractRef: tradeText, quantity: z.number().int().min(0).max(1e9).nullable().optional(), unitPrice: z.number().int().min(0).max(1e13).nullable().optional(), currency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(), incoterm: tradeText, dueDate: z.string().date().nullable().optional(), paymentTerms: tradeText, insurance: tradeText, signedAt: z.string().date().nullable().optional() })
      .strict()
      .optional(),
    delivery: z
      .object({ plannedQty: z.number().int().min(0).max(1e9).nullable().optional(), deliveredQty: z.number().int().min(0).max(1e9).nullable().optional(), invoiceRef: tradeText, deliveredAt: z.string().date().nullable().optional(), receptionProof: tradeText })
      .strict()
      .optional(),
    performance: z
      .object(Object.fromEntries(['netRevenue', 'transport', 'insurance', 'fees', 'otherCosts', 'plannedMargin'].map((k) => [k, z.number().int().min(0).max(1e13).nullable().optional()]).concat([['fxGap', z.number().int().min(-1e13).max(1e13).nullable().optional()]])))
      .strict()
      .optional(),
    repatriation: z
      .object({ generatingFact: tradeText, factDate: z.string().date().nullable().optional(), ruleVersion: tradeText, dueDate: z.string().date().nullable().optional(), dueSource: tradeText, proofRef: tradeText })
      .strict()
      .optional(),
  })
  .strict();

/** test.txt V2-J GP03 to GP10 (2026-12-23): the sections of the model; each field is checked by its type in the service. */
export const projectModelFileSchema = z.object({ data: z.record(z.string().max(20), z.unknown()) }).strict();

/** test.txt V2-M (2026-12-23): the budget plan — lines by lot, period and nature, scenarios, the owner's flows. */
const planId = z.string().trim().min(1).max(40);
const planPeriod = z.string().regex(/^\d{4}-\d{2}$/).optional().nullable();
export const projectBudgetPlanSchema = z
  .object({
    lines: z
      .array(
        z
          .object({
            id: planId,
            label: z.string().trim().min(1).max(160),
            lot: z.string().trim().max(120).optional().nullable(),
            period: planPeriod,
            nature: z.enum(['capex', 'opex']),
            currency: z.string().length(3),
            amount: z.number().min(0).max(1e13),
            rate: z.number().positive().max(1e9).optional().nullable(),
            rateDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
            rateSource: z.string().trim().max(120).optional().nullable(),
            // SOC-F028 (2026-12-23): direct or indirect cost, and its VAT, recoverable or not under the regime.
            costType: z.enum(['direct', 'indirect']).optional().nullable(),
            vat: z.number().min(0).max(1e13).optional().nullable(),
            vatRecoverable: z.boolean().optional().nullable(),
          })
          .strict(),
      )
      .max(400),
    scenarios: z
      .array(z.object({ id: planId, name: z.string().trim().min(1).max(80), capexPct: z.number().min(-100).max(1000).optional(), opexPct: z.number().min(-100).max(1000).optional(), note: z.string().trim().max(300).optional().nullable() }).strict())
      .max(10)
      .default([]),
    flows: z
      .array(
        z
          .object({
            id: planId,
            kind: z.enum(['contribution', 'withdrawal', 'transfer']),
            amount: z.number().positive().max(1e13),
            currency: z.string().length(3),
            date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
            from: z.string().trim().max(80).optional().nullable(),
            to: z.string().trim().max(80).optional().nullable(),
            note: z.string().trim().max(300).optional().nullable(),
            // SOC-F031, DATA-38 (2026-12-23): the real payment of the organisation this flow is, if recorded.
            paymentId: z.string().uuid().optional().nullable(),
            // DATA-37 (2026-12-23): the event of the source (a bank line, an import) and the key that makes it enter once.
            sourceEventId: z.string().trim().min(1).max(80).optional().nullable(),
            idempotencyKey: z.string().trim().min(1).max(80).optional().nullable(),
          })
          .strict(),
      )
      .max(400)
      .default([]),
  })
  .strict();

/** test.txt V2-O (2026-12-23): the internal thresholds of the centre of alerts and the state of each alert. */
export const projectAlertConfigSchema = z
  .object({
    thresholds: z
      .object({
        budgetPct: z.number().min(1).max(1000).optional(),
        riskThreshold: z.number().int().min(1).max(25).optional(),
        milestoneDays: z.array(z.number().int().min(0).max(365)).min(1).max(5).optional(),
        cashMin: z.number().min(-1e13).max(1e13).nullable().optional(),
        reviewDays: z.number().int().min(1).max(365).nullable().optional(),
      })
      .strict()
      .optional(),
    states: z
      .record(z.string().min(1).max(80), z.object({ status: z.enum(['open', 'acknowledged', 'resolved']), note: z.string().trim().max(300).optional().nullable() }).strict())
      .optional(),
  })
  .strict();

/** test.txt V2-Q (2026-12-23): a review and its decision. */
export const projectReviewSchema = z
  .object({
    kind: z.enum(['weekly', 'milestone', 'committee']),
    decision: z.enum(['continue', 'pivot', 'defer', 'stop']),
    reason: z.string().trim().min(3).max(600),
    evidence: z.string().trim().max(300).optional().nullable(),
    impacts: z.object({ cost: z.string().trim().max(300).optional(), delay: z.string().trim().max(300).optional(), quality: z.string().trim().max(300).optional(), compliance: z.string().trim().max(300).optional() }).strict().optional(),
    actions: z.array(z.object({ label: z.string().trim().min(1).max(200), owner: z.string().trim().max(160).optional().nullable(), dueAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable() }).strict()).max(20).optional(),
    decidedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    // DATA-42: the change request the review decides on.
    changeId: z.string().uuid().optional().nullable(),
  })
  .strict();

/** SOC-F038 (2026-12-23): the follow-up of one action of a review: done with its proof, or open again. */
export const projectReviewActionSchema = z.object({ done: z.boolean(), proof: z.string().trim().max(300).optional().nullable() }).strict();

/** test.txt V2-S (2026-12-23): a change request; V2-T: an import of allocations and the reversal of one. */
export const projectChangeSchema = z
  .object({
    title: z.string().trim().min(1).max(160),
    reason: z.string().trim().min(3).max(600),
    impacts: z.object({ cost: z.string().trim().max(300).optional(), delay: z.string().trim().max(300).optional(), quality: z.string().trim().max(300).optional(), compliance: z.string().trim().max(300).optional() }).strict().optional(),
    proposal: z
      .object({
        budget: z.number().positive().max(1e13).optional(),
        planning: z.array(z.object({ id: z.string().min(1).max(40), from: z.number().int().min(1).max(730).optional(), to: z.number().int().min(1).max(730).optional() }).strict()).max(60).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export const projectChangeDecisionSchema = z.object({ decision: z.enum(['approved', 'rejected']), note: z.string().trim().max(300).optional().nullable() }).strict();
// SOC-F036 (2026-12-23): the delegation of a project — each delegate's ceiling (rise of the budget in minor units, days the end
// moves); a ceiling left empty is no limit. The size of the committee of an advanced project, 2 to 7.
export const projectDelegationSchema = z
  .object({
    approvers: z.array(z.object({ userId: z.string().min(1).max(64), maxAmount: z.number().int().min(0).max(1e13).optional().nullable(), maxDelayDays: z.number().int().min(0).max(3650).optional().nullable() }).strict()).max(20),
    committeeSize: z.number().int().min(2).max(7).optional().nullable(),
  })
  .strict();
// GP-F14 (2026-12-23): the approved Canvas of another project, taken as the start of this one.
export const projectCanvasReuseSchema = z.object({ sourceId: z.string().min(1).max(64), withHypotheses: z.boolean().optional() }).strict();
export const projectAllocationImportSchema = z
  .object({
    rows: z
      .array(
        z
          .object({
            importKey: z.string().trim().min(1).max(80).optional(),
            sourceKind: z.enum(['document', 'payment']),
            sourceId: z.string().min(1).max(191),
            amount: z.number().positive().max(1e13),
            workPackageId: z.string().max(191).optional().nullable(),
            note: z.string().trim().max(300).optional().nullable(),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict();
export const projectAllocationReverseSchema = z.object({ reason: z.string().trim().min(3).max(300) }).strict();

// test.txt V2-U (2026-12-23): the hours a manager declares per person, and a read-only consolidation of projects.
export const projectCapacitySchema = z
  .object({ people: z.array(z.object({ name: z.string().trim().min(1).max(160), hours: z.number().min(0).max(100000) }).strict()).max(100) })
  .strict();

export const portfolioSchema = z
  .object({
    currency: z.string().length(3).optional(),
    rates: z.array(z.object({ currency: z.string().length(3), rate: z.number().positive().max(1e9), source: z.string().trim().min(2).max(160), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict()).max(20).default([]),
    commonCosts: z.array(z.object({ key: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(160), amount: z.number().int().min(0).max(1e13), projectIds: z.array(z.string().uuid()).min(1).max(100) }).strict()).max(50).default([]),
  })
  .strict();

// test.txt V2-V (2026-12-23): moving a project to another model; `apply` false only previews.
export const projectModelMigrationSchema = z
  .object({ to: z.string().min(1).max(10), apply: z.boolean().default(false), choices: z.record(z.string().max(40), z.string().max(60)).default({}), decision: z.string().trim().max(500).optional(), proofRef: z.string().trim().max(200).optional() })
  .strict();

// QUESTIONS_AU_CLIENT points 10 to 13 (validated 2026-12-22).
export const startupIndicatorsQuerySchema = z.object({ du: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), au: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict();
// GP03-F008, GP04-F007, GP06-F008, GP07-F008: the follow-on project.
export const projectFollowOnSchema = z.object({ name: z.string().trim().min(2).max(160) }).strict();
export const startupStageSchema = z.object({ stage: z.enum(STARTUP_STAGES).nullable() }).strict();
export const contactProspectSchema = z.object({ prospect: z.boolean() }).strict();

// QUESTIONS_AU_CLIENT points 7, 8 and 9 (validated 2026-12-22).
export const projectHseItemSchema = z
  .object({
    kind: z.enum(['risque', 'inspection', 'non_conformite', 'autorisation']),
    label: z.string().trim().min(1).max(200),
    category: z.enum(['incendie', 'electrique', 'chimique', 'chute', 'mecanique', 'bruit', 'environnement', 'autre']).optional().nullable(),
    measure: z.string().trim().max(1000).optional().nullable(),
    heldAt: isoDay.optional().nullable(),
    result: z.string().trim().max(500).optional().nullable(),
    severity: z.enum(['mineur', 'majeur']).optional().nullable(),
    correctiveAction: z.string().trim().max(1000).optional().nullable(),
    expiresAt: isoDay.optional().nullable(),
  })
  .strict();
export const projectHseCloseSchema = z.object({ correctiveAction: z.string().trim().min(1).max(1000).optional() }).strict();
export const labelRequestSchema = z.object({ filedAt: isoDay, organism: z.string().trim().min(1).max(160), pieces: z.array(z.string().trim().min(1).max(160)).max(30).optional() }).strict();
export const labelDecisionSchema = z
  .object({ version: z.number().int().min(1), status: z.enum(['instruction', 'accordee', 'refusee']), decidedAt: isoDay.optional().nullable(), decisionNumber: z.string().trim().min(1).max(60).optional().nullable() })
  .strict();
/** DATA-48 (2026-12-23): the collaborators of the firm a project mandate is assigned to. */
export const firmProjectAssigneesSchema = z.object({ userIds: z.array(z.string().uuid()).max(50) }).strict();

export const projectMandateSchema = z
  .object({ spaceId: z.string().uuid(), purpose: z.enum(['montage_financement', 'suivi_comptable', 'revue']), startsAt: isoDay, endsAt: isoDay, consent: z.literal(true) })
  .strict();

// TST-00250 (2026-12-24): the dispute dossier of an international operation.
export const disputeOpenSchema = z
  .object({
    kind: z.enum(['quality', 'delay', 'payment', 'customs', 'other']),
    subject: shortText(200),
    openedAt: dayText.optional(),
    amountClaimed: z.number().positive().max(1e13).nullable().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
    pieceIds: z.array(z.string().uuid()).max(30).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
// TST-00198, TST-00199 (2026-12-24): the bank file of an international operation (default rules, to confirm).
export const bankItemSchema = z
  .object({
    kind: z.enum(['domiciliation', 'documentary_credit', 'documentary_collection', 'bank_guarantee', 'advance_payment']),
    bank: shortText(120),
    reference: z.string().trim().min(1).max(60).nullable().optional(),
    amount: z.number().positive().max(1e13).nullable().optional(),
    currency: z.string().regex(/^[A-Z]{3}$/).nullable().optional(),
    issuedAt: dayText.nullable().optional(),
    expiresAt: dayText.nullable().optional(),
    note: z.string().trim().max(300).optional(),
    pieceIds: z.array(z.string().uuid()).max(30).optional(),
  })
  .strict();
export const bankItemUpdateSchema = z
  .object({
    status: z.enum(['requested', 'issued', 'used', 'released', 'cancelled']).optional(),
    reference: z.string().trim().min(1).max(60).nullable().optional(),
    issuedAt: dayText.nullable().optional(),
    expiresAt: dayText.nullable().optional(),
    note: z.string().trim().max(300).nullable().optional(),
    pieceIds: z.array(z.string().uuid()).max(30).optional(),
  })
  .strict();
export const disputeUpdateSchema = z
  .object({
    status: z.enum(['open', 'negotiation', 'resolved', 'closed']).optional(),
    outcome: z.string().trim().min(1).max(500).nullable().optional(),
    settledAmount: z.number().min(0).max(1e13).nullable().optional(),
    pieceIds: z.array(z.string().uuid()).max(30).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

// SRV-0005 / SRV-0145 / SRV-0166 (24/12): the event feed after a cursor, and an organisation's webhook.
export const eventFeedQuerySchema = z.object({ apres: z.coerce.number().int().min(0).optional(), taille: z.coerce.number().int().min(1).max(500).optional() }).strict();
export const businessWebhookSchema = z
  .object({ url: z.string().trim().url().max(500), actions: z.array(z.string().trim().regex(/^[a-zA-Z][\w.]{1,59}$/)).max(30).optional() })
  .strict();

// R63 (2026-12-27, micro-import session 2): the costs of a lot, a common cost shared between lots, a price
// simulation, the due-date reminders and the simplified entries.
const centimes = z.number().int().min(0).max(1e13);
export const lotCostSchema = z.object({ kind: z.enum(['duty', 'direct']), label: shortText(160), amount: centimes, proofRef: optionalText(120) }).strict();
export const commonCostSchema = z
  .object({ label: shortText(160), amount: centimes, proofRef: optionalText(120), cle: z.enum(['valeur', 'quantite']).optional(), nature: z.enum(['common', 'duty']).optional(), lotIds: z.array(z.string().uuid()).min(1).max(50) })
  .strict();
export const priceSimulationSchema = z.object({ cout: z.number().min(0).max(1e13), taux: z.number().min(0).max(1), prix: z.number().min(0).max(1e13).optional().nullable() }).strict();
export const dueRemindersSchema = z.object({ avant: z.number().int().min(1).max(60).optional(), apres: z.number().int().min(1).max(60).optional() }).strict();
export const entriesQuerySchema = z.object({ from: dayDate.optional(), to: dayDate.optional() }).strict();

