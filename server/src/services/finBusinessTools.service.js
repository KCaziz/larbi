import { formulaCatalogue } from './finFormulas.js';
import { searchOffers } from './finLotG.service.js';
import { applicableRules } from './finRegWatch.service.js';
import { sourceAge } from './finFreshnessMeasures.service.js';
import { HttpError } from '../utils/httpError.js';
import { dashboardsOf } from '../constants/finDashboards.js';
import { WORKBOOK_SIMULATORS } from '../constants/finSimulatorCatalogue.js';
import { BUSINESS_COMPARATORS, BUSINESS_SIMULATORS, classifyWorkbookSimulator, runSimulator, simulatorByCode } from './finBusinessSimulators.js';
import { employerRules, payslip } from './finPayrollEngine.js';
import { OVERTIME } from '../constants/finEmployerRules.js';

// Overtime pay: hourly rate (base / monthly hours) × hours × the default increase (lot H).
const overtimeOf = (baseSalary, hours) => Math.round((baseSalary / OVERTIME.monthlyHours) * hours * (1 + OVERTIME.premium));
import { confirmedValue } from './regulatoryParams.service.js';
import { businessCashPlan, businessDashboard } from './finBusiness.service.js';
import { documentSettlement, documentTotal, isIssuedInvoice } from './finBusinessView.service.js';
import { answerMore, MORE_INTENTS, needing, plain, rightOf } from './finCopilotMore.service.js';
import { stockLots } from './finBusinessPilot.service.js';
import { MARKET_HYPOTHESES_DATE, MARKET_SUPPORTS, MARKET_VERSION } from '../constants/finPaperMarket.js';

/**
 * Lot F (P13-05, 2026-11-24): the simulators and comparators of the client's
 * tabs 14 and 15, the universal search of tab 16 (REC-001), and the copilot
 * of tab 17 — closed questions only (CNV-08): a question is recognised by its
 * words, answered by the server's own figures, and written from a prepared
 * template. An unknown question gets the menu of what can be asked, never an
 * invented answer.
 */

// ---- simulators ----------------------------------------------------------------

export function simulatorCatalogue() {
  return {
    simulateurs: BUSINESS_SIMULATORS.map((s) => ({
      code: s.code,
      entrees: s.inputs.map(([key, unit, optional]) => ({ key, unit, optional: Boolean(optional) })),
      reglementaire: Boolean(s.regulatory),
    })),
    comparateurs: [...BUSINESS_COMPARATORS.map(({ code, simulator, options }) => ({ code, simulator, options })), { code: 'fundingChoice', simulator: null, options: 3, custom: true }, { code: 'transferChannels', simulator: null, options: 3, custom: true }, { code: 'projectModes', simulator: null, options: 3, custom: true }, { code: 'needOrientation', simulator: null, options: 3, custom: true }, { code: 'publicSchemes', simulator: null, options: 3, custom: true }, { code: 'islamicCompare', simulator: null, options: 3, custom: true }, { code: 'offersCompare', simulator: null, options: 4, custom: true }, { code: 'stockMethods', simulator: null, options: 2, custom: true }, { code: 'stockLayouts', simulator: null, options: 4, custom: true }],
    // The client's 178 rows, each attached to a simulator or said elsewhere.
    catalogue: WORKBOOK_SIMULATORS.map((row) => ({ publics: row.publics, nom: row.name, ...classifyWorkbookSimulator(row.name) })),
  };
}

export async function simulate(code, inputs) {
  const simulator = simulatorByCode(code);
  if (!simulator) throw new HttpError(404, 'Unknown simulator', { reason: 'simulatorNotFound' });
  // DEC-001: a regulatory rate is the confirmed one, or none.
  const rate = simulator.regulatory ? await confirmedValue(simulator.regulatory) : null;
  // Payroll simulators read the employer rules (default values until confirmed, lot G).
  const payroll = simulator.payroll ? { rules: await employerRules(), payslip, overtimeOf } : null;
  return runSimulator(code, inputs, { rate: rate === null ? null : Number(rate), payroll });
}

// ---- universal search (REC-001) ----------------------------------------------------

const fold = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    // R60-60: « œuvre » is found by « oeuvre », « ex æquo » by « ex aequo ».
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .trim();

/** Deterministic score: exact identifier > prefix > contained (REC-001). */
// TST-00074 (24/12): a word's family also matches, at a lower score (« amortissement » finds « crédit amortissable »):
// the query loses a common French ending, and the stem is kept only when it stays at least 5 letters long.
const stemOf = (query) => {
  if (query.length < 6 || query.includes(' ')) return null;
  const stem = query.replace(/(ements?|ables?|ations?|ives?|ifs?|s)$/, '');
  return stem !== query && stem.length >= 5 ? stem : null;
};

function score(query, ...fields) {
  let best = 0;
  const stem = stemOf(query);
  for (const field of fields) {
    const value = fold(field);
    if (!value) continue;
    if (value === query) best = Math.max(best, 100);
    else if (value.startsWith(query)) best = Math.max(best, 50);
    else if (value.includes(query)) best = Math.max(best, 10);
    else if (stem && value.includes(stem)) best = Math.max(best, 5);
  }
  return best;
}

// R60-29 (REC « module », « periode », « page », « taille » of the generic search contract): each kind of result belongs to a module.
// CAL-0661: the French names of the pedagogical instruments (the screen shows its own translation) and the words of each family.
const INSTRUMENT_NAMES = {"livret": "Livret d’épargne (exemple)", "depot-terme": "Dépôt à terme 12 mois (exemple)", "obligation-etat": "Obligation d’État 5 ans (exemple)", "sukuk": "Sukuk (exemple)", "fonds-diversifie": "Fonds diversifié (exemple)", "action-grande": "Action d’une grande entreprise (exemple)", "action-petite": "Action d’une petite entreprise (exemple)", "or": "Or (exemple)"};
const ASSET_CLASS_WORDS = { savings: 'épargne livret dépôt', bonds: 'obligation sukuk titre de créance', funds: 'fonds OPCVM diversifié', shares: 'action bourse', commodities: 'or matière première' };

export const SEARCH_MODULES = {
  finance: ['document', 'payment', 'reminder'],
  tiers: ['contact'],
  trade: ['operation'],
  stock: ['item', 'purchaseOrder', 'salesOrder', 'stockLot', 'reception', 'delivery'],
  production: ['workOrder', 'bom', 'productionSite', 'qualityCheck'],
  projects: ['risk', 'project', 'projectLot', 'projectTask', 'projectMilestone', 'projectPiece', 'projectChange', 'projectReview', 'projectObligation', 'projectExpense', 'projectFunding', 'projectBudgetLine', 'projectAllocation', 'projectHse', 'riskAction'],
  actions: ['action'],
  ledger: ['journalEntry', 'ledgerPeriod'],
  // R61-5: the payroll runs (period and status only, never an amount or a person) and the generated reports.
  payroll: ['payrollRun'],
  hr: ['position', 'training', 'vacancy'],
  reports: ['report'],
  vault: ['vaultDoc'],
  validation: ['hypothesis', 'startupMilestone', 'segment'],
  // 2026-12-24 (REC-012 / 215): the indicators of the dashboards of the organisation's public, by name — definitions, no figure.
  dashboards: ['indicator'],
  team: ['member'],
  formulas: ['formula'],
  simulators: ['simulator'],
  instruments: ['instrument'],
  financing: ['financing', 'financingRequest', 'campaign', 'campaignPoint', 'campaignCommitment'],
  regulatory: ['rule'],
  patrimony: ['holding'],
};

/** Results of the search: a page of them, with the total the person may see (the rights are applied before the count). */
// R60-58 (REC « filtres statut, période ou montant », « tri »): the orders a person may choose. « pertinence » is the default.
export const SEARCH_SORTS = ['pertinence', 'recent', 'montant'];
// REC-003: a third party is « dependent » from this share of the sales (or purchases) of the organisation.
export const DEPENDENCE_SHARE = 0.3;
// REC-006: the objective of a simulator, read from its name.
export function simulatorObjective(name) {
  const n = fold(name);
  if (/tresor|cash|bfr|liquidit/.test(n)) return 'tresorerie';
  if (/financ|credit|pret|emprunt|leasing|subvention|levee|invest/.test(n)) return 'financement';
  if (/industri|production|usine|atelier|machine|capacite|rendement/.test(n)) return 'industrie';
  return 'activite';
}

export async function searchBusiness(prisma, ctx, q, type = null, { module = null, periode = null, statut = null, montantMin = null, montantMax = null, duree = null, tri = 'pertinence', page = 1, taille = 30 } = {}) {
  const all = await searchAll(prisma, ctx, q, type);
  const kinds = module ? SEARCH_MODULES[module] ?? [] : null;
  // « periode »: a month (AAAA-MM) or a year (AAAA) of the last update; a result with no date is not part of a period.
  const inPeriod = (r) => !periode || (r.at && r.at.toISOString().startsWith(periode));
  // « statut »: the status an object carries (the part after « | » of its subtitle); an object with none is not kept.
  const wanted = statut ? fold(statut) : null;
  const hasStatus = (r) => !wanted || (r.flags ?? []).includes(wanted) || String(r.subtitle ?? '').split('|').some((part) => fold(part) === wanted);
  // R60-58 « montant »: in minor units of the organisation's currency. Only an object that carries an amount in that currency is
  // kept — an amount in another currency is never converted at a guessed rate, and an object with no amount is not « 0 ».
  const byAmount = montantMin !== null || montantMax !== null;
  const inAmount = (r) => !byAmount || (r.montant !== undefined && r.montant !== null && r.devise === ctx.business.currency && (montantMin === null || r.montant >= montantMin) && (montantMax === null || r.montant <= montantMax));
  // REC-007: « durée » (months) keeps the offers whose declared longest duration reaches it; an offer with none is not kept.
  const inDuration = (r) => !duree || (r.dureeMaxMois != null && r.dureeMaxMois >= duree);
  const kept = all.filter((r) => (!kinds || kinds.includes(r.type)) && inPeriod(r) && hasStatus(r) && inAmount(r) && inDuration(r));
  const recent = (a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0);
  const stable = (a, b) => String(a.id).localeCompare(String(b.id));
  // Exact > prefix > contained, then the most recently updated, then the identifier (a stable order). « recent »: the last
  // update first; « montant »: the largest amount first, objects without an amount last — each ends on the identifier.
  const order = {
    pertinence: (a, b) => b.score - a.score || recent(a, b) || stable(a, b),
    recent: (a, b) => recent(a, b) || b.score - a.score || stable(a, b),
    montant: (a, b) => (b.montant ?? -Infinity) - (a.montant ?? -Infinity) || b.score - a.score || stable(a, b),
  }[SEARCH_SORTS.includes(tri) ? tri : 'pertinence'];
  kept.sort(order);
  const start = (page - 1) * taille;
  return {
    resultats: kept.slice(start, start + taille).map(({ at, ...row }) => ({ ...row, statut: statusOf(row), misAJourLe: at ?? null })),
    total: kept.length,
    page,
    taille,
    pages: Math.max(1, Math.ceil(kept.length / taille)),
    tri: SEARCH_SORTS.includes(tri) ? tri : 'pertinence',
  };
}

// The types whose subtitle is a context (a kind, a unit, a project, a partner, a version), never a status.
const CONTEXT_SUBTITLES = new Set(['instrument', 'indicator', 'segment', 'projectBudgetLine', 'contact', 'item', 'formula', 'simulator', 'risk', 'project', 'projectLot', 'projectPiece', 'vaultDoc', 'holding', 'financing', 'report', 'reception', 'delivery', 'operation']);

// The status an object carries: the last part of its subtitle after « | » (the same reading as the « statut » filter); a subtitle
// of one part is the status itself, unless the type's subtitle is a context. Otherwise null.
function statusOf(row) {
  const parts = String(row.subtitle ?? '').split('|');
  if (parts.length > 1) return parts.at(-1) || null;
  return CONTEXT_SUBTITLES.has(row.type) || !parts[0] ? null : parts[0];
}

async function searchAll(prisma, ctx, q, type = null) {
  const query = fold(q);
  if (query.length < 2) return [];
  const can = (action) => ctx.permissions.includes(action);
  const businessId = ctx.business.id;
  const results = [];
  const push = (type, row, title, subtitle, ...fields) => {
    const s = score(query, title, ...fields);
    if (s <= 0) return null;
    const result = { type, id: row.id, title, subtitle, score: s, at: row.updatedAt ?? row.createdAt ?? null };
    results.push(result);
    return result;
  };
  // R60-58: the amount an object carries, in its own currency (minor units), for the « montant » filter and sort.
  const withAmount = (result, amount, currency) => {
    if (result && Number.isFinite(amount)) Object.assign(result, { montant: Math.round(amount), devise: currency });
  };

  if (can('finance.read')) {
    const [documents, contacts, operations] = await Promise.all([
      prisma.finBusinessDocument.findMany({ where: { businessId, archivedAt: null, deletedAt: null }, include: { contact: { select: { name: true } } }, take: 2000 }),
      prisma.finBusinessContact.findMany({ where: { businessId, archivedAt: null, deletedAt: null } }),
      prisma.finBusinessOperation.findMany({ where: { businessId }, include: { counterparty: { select: { name: true } } } }),
    ]);
    // REC-003 (24/12): « retards » — an issued invoice past its due date with something still due carries the flag « retard »;
    // « dépendance » — a customer whose issued invoices make 30 % or more of the sales (or a supplier, of the purchases)
    // carries the flag « dependance » and its share. The thresholds are ours (QUESTIONS_AU_CLIENT point 36).
    const payments = await prisma.finBusinessPayment.findMany({ where: { businessId, documentId: { in: documents.map((d) => d.id) } }, take: 5000 });
    const today = new Date();
    const sales = new Map();
    const totals = { sale: 0, purchase: 0 };
    for (const d of documents) {
      if (!isIssuedInvoice(d) || d.currency !== ctx.business.currency) continue;
      const value = documentTotal(d);
      totals[d.kind] = (totals[d.kind] ?? 0) + value;
      if (d.contactId) sales.set(`${d.kind}:${d.contactId}`, (sales.get(`${d.kind}:${d.contactId}`) ?? 0) + value);
    }
    for (const d of documents) {
      const hit = push('document', d, d.number ?? d.label, `${d.docType}|${d.kind}|${d.state}`, d.label, d.contact?.name);
      withAmount(hit, d.amountExcl + (d.taxAmount ?? 0), d.currency);
      if (hit && isIssuedInvoice(d) && d.dueAt && new Date(d.dueAt) < today) {
        const settlement = documentSettlement(d, payments, documents);
        if (settlement.outstanding > 0) Object.assign(hit, { flags: ['retard'], resteDu: settlement.outstanding });
      }
    }
    for (const c of contacts) {
      const hit = push('contact', c, c.name, c.kind, c.taxId, c.email, c.phone);
      if (!hit) continue;
      const side = c.kind === 'supplier' ? 'purchase' : 'sale';
      const mine = sales.get(`${side}:${c.id}`) ?? 0;
      if (totals[side] > 0 && mine > 0) {
        const part = Math.round((mine / totals[side]) * 10000) / 10000;
        Object.assign(hit, { partCA: part, ...(part >= DEPENDENCE_SHARE ? { flags: ['dependance'] } : {}) });
      }
    }
    // 22/12 (REC-192, 194, 195): also by counterparty, currency, customs tariff code, origin and trade agreement.
    for (const o of operations) push('operation', o, o.reference, o.label, o.label, o.country, o.counterparty?.name, o.currency, o.tariffCode, o.originCountry, o.agreement, o.incoterm);
  }
  if (can('stock.read')) {
    const [items, purchaseOrders, salesOrders] = await Promise.all([
      prisma.finBusinessItem.findMany({ where: { businessId, archivedAt: null } }),
      prisma.finBusinessPurchaseOrder.findMany({ where: { businessId }, take: 1000 }),
      prisma.finBusinessSalesOrder.findMany({ where: { businessId }, take: 1000 }),
    ]);
    // R60-58 (REC-010 « ruptures », REC-138 « réceptions et stocks »): the lots received and what is left of each item, from the
    // same lots as the stock screen. An item whose lots are all used up is « rupture »; an item never received has no status.
    const [moves, receptions, deliveries] = await Promise.all([
      prisma.finBusinessStockMove.findMany({ where: { businessId }, take: 20_000 }),
      prisma.finBusinessReception.findMany({ where: { businessId }, include: { order: { select: { number: true } }, lines: { select: { lotRef: true, defect: true } } }, take: 1000 }),
      prisma.finBusinessSalesDelivery.findMany({ where: { businessId }, include: { order: { select: { number: true } } }, take: 1000 }),
    ]);
    const lots = stockLots(moves);
    const left = new Map();
    for (const lot of lots) left.set(lot.itemId, (left.get(lot.itemId) ?? 0) + Math.max(0, lot.remaining));
    const itemName = new Map(items.map((i) => [i.id, i.name]));
    for (const i of items) push('item', i, i.name, left.has(i.id) ? `${i.unit}|${left.get(i.id) > 0 ? 'disponible' : 'rupture'}` : i.unit, i.reference);
    // REC-010 : approvisionnement — les commandes d'achat et de vente, par numéro.
    for (const o of purchaseOrders) push('purchaseOrder', o, o.number, o.status);
    for (const o of salesOrders) push('salesOrder', o, o.number, o.status);
    // A lot by its reference or its item; « épuisé » when nothing is left of it.
    for (const lot of lots) {
      if (!itemName.has(lot.itemId)) continue;
      push('stockLot', { id: lot.id, createdAt: lot.movedAt }, lot.lotRef ?? itemName.get(lot.itemId), `${itemName.get(lot.itemId)}|${lot.remaining > 0 ? 'disponible' : 'epuise'}`, itemName.get(lot.itemId));
    }
    // REC-138: a reception by its number, its order or a lot reference; REC-140: a delivery by its number, its order or its carrier.
    for (const r of receptions) push('reception', { id: r.id, createdAt: r.receivedAt }, r.number, r.order?.number ?? '', r.order?.number, r.note, ...r.lines.map((l) => l.lotRef), ...r.lines.map((l) => l.defect));
    for (const d of deliveries) push('delivery', { id: d.id, createdAt: d.deliveredAt }, d.number, d.order?.number ?? '', d.order?.number, d.carrier);
  }
  // REC-038 : les risques du projet, que la personne atteint avec ses droits de projet.
  if (can('project.manage')) {
    const risks = await prisma.finBusinessProjectRisk.findMany({ where: { businessId }, take: 1000, include: { actions: true } });
    for (const r of risks) push('risk', r, r.title, r.scope, r.scope);
    // R60-60 (REC-038, 054, 070 « alertes, risques et actions »): the actions of each risk, by label or owner.
    for (const r of risks) for (const a of r.actions ?? []) push('riskAction', a, a.label, `${r.title}|${a.doneAt ? 'fait' : 'a_faire'}`, a.ownerName);
  }
  // test.txt REC (2026-12-22): what the organisation's own searches (16_RECHERCHES) looked for, each only for the roles that read it —
  // « filtrage org/droits AVANT recherche ». Confidential documents, payroll and employees' personal data are never indexed here.
  if (can('actions.read')) {
    // REC-008 : tâches et alertes — les actions du plan, par intitulé, détail ou justification.
    const actions = await prisma.finBusinessAction.findMany({ where: { businessId }, take: 1000 });
    // R60-60 (REC-008 « responsables »): an action is also found by the name of the member it is given to.
    const owners = [...new Set(actions.map((a) => a.ownerUserId).filter(Boolean))];
    const ownerName = new Map((owners.length ? await prisma.user.findMany({ where: { id: { in: owners } }, select: { id: true, name: true } }) : []).map((u) => [u.id, u.name]));
    for (const a of actions) push('action', a, a.title, a.status, a.detail, a.outcome, ownerName.get(a.ownerUserId) ?? null);
  }
  if (can('finance.read')) {
    // REC-108 / REC-128 : règlements — par méthode, note ou référence de la source (jamais par montant).
    const payments = await prisma.finBusinessPayment.findMany({ where: { businessId, archivedAt: null, deletedAt: null }, include: { document: { select: { number: true } } }, take: 2000 });
    for (const p of payments) withAmount(push('payment', p, p.document?.number ?? p.sourceRef ?? p.method ?? p.id.slice(0, 8), p.status, p.method, p.note, p.sourceRef), p.value, p.currency);
    // R60-60 (REC-129 « portail client et relances »): the reminders sent, by the invoice, the client, the channel or the note.
    const reminders = await prisma.finBusinessReminder.findMany({ where: { businessId }, include: { document: { select: { number: true, label: true, contact: { select: { name: true } } } } }, orderBy: { sentAt: 'desc' }, take: 2000 });
    for (const r of reminders) push('reminder', { id: r.id, createdAt: r.sentAt }, r.document?.number ?? r.document?.label ?? r.id.slice(0, 8), `${r.document?.contact?.name ?? ''}|${r.channel}`, r.document?.label, r.document?.contact?.name, r.channel, r.note);
  }
  if (can('ledger.read')) {
    // REC-131 : journaux et écritures — par numéro ou libellé.
    const entries = await prisma.finLedgerEntry.findMany({ where: { businessId }, orderBy: { date: 'desc' }, take: 2000 });
    for (const e of entries) push('journalEntry', e, e.number, `${e.journal}|${e.status}`, e.label);
    // R61-5 (REC-117, 134, 186): the closings of the months, by month (AAAA-MM) and status.
    const periods = await prisma.finLedgerPeriod.findMany({ where: { businessId }, take: 400 });
    for (const p of periods) push('ledgerPeriod', p, p.period, p.status, p.reopenReason);
  }
  if (can('payroll.read')) {
    // R61-5 (REC-142, 143, 144): a payroll run by its month and status; no slip, no amount, no employee is indexed.
    const runs = await prisma.finPayrollRun.findMany({ where: { businessId }, take: 400 });
    for (const r of runs) push('payrollRun', r, r.period, r.status, r.controlNote);
  }
  if (can('reports.read')) {
    // R61-5 (REC-039, 055, 071, 085, 118, 187): the generated reports, the archives of the export centre.
    const reports = await prisma.finBusinessReport.findMany({ where: { businessId }, select: { id: true, number: true, title: true, kind: true, version: true, createdAt: true }, take: 1000 });
    for (const r of reports) push('report', r, r.title, `${r.kind}|v${r.version}`, `R${r.number}`, String(r.number));
  }
  if (can('hr.read')) {
    // 22/12 (REC-147, 148, 150, 151, 152): the positions (title, department, contract) and the trainings of the staff.
    // Never a name, a salary, a social number or an employee number: the result names the post, not the person.
    const [staff, trainings, vacancies] = await Promise.all([
      prisma.finBusinessEmployee.findMany({ where: { businessId }, select: { id: true, position: true, department: true, contract: true, endedAt: true, updatedAt: true }, take: 2000 }),
      prisma.finBusinessTraining.findMany({ where: { businessId }, select: { id: true, title: true, provider: true, status: true, updatedAt: true }, take: 1000 }),
      // The open positions of the recruitment, never the candidates.
      prisma.finBusinessVacancy.findMany({ where: { businessId }, select: { id: true, title: true, department: true, contract: true, status: true, updatedAt: true }, take: 1000 }),
    ]);
    for (const e of staff) push('position', e, e.position, `${e.contract}|${e.endedAt ? 'ended' : 'active'}`, e.department, e.contract);
    for (const r of trainings) push('training', r, r.title, r.status, r.provider);
    for (const v of vacancies) push('vacancy', v, v.title, `${v.contract}|${v.status}`, v.department);
  }
  if (can('crowdfunding.read')) {
    // 22/12 (REC-029, 196, 197): the crowdfunding campaigns being prepared, by name, platform or instrument.
    const campaigns = await prisma.finBusinessCampaign.findMany({ where: { businessId }, select: { id: true, name: true, instrument: true, status: true, platformName: true, currency: true, checklist: true, updatedAt: true, commitments: { select: { id: true, amount: true, source: true, confirmedAt: true, cancelledAt: true, declaredAt: true } } }, take: 1000 });
    for (const c of campaigns) {
      push('campaign', c, c.name, `${c.instrument}|${c.status}`, c.platformName);
      // REC-197: the points of the due-diligence list, one by one, with their state, and the commitments by their source.
      for (const p of Array.isArray(c.checklist) ? c.checklist : []) push('campaignPoint', { id: `${c.id}:${p.key}`, updatedAt: c.updatedAt }, String(p.key).replace(/_/g, ' '), `${c.name}|${p.done ? 'fait' : 'a_faire'}`, p.key, c.name);
      for (const m of c.commitments) withAmount(push('campaignCommitment', { id: m.id, updatedAt: m.declaredAt }, m.source, `${c.name}|${m.cancelledAt ? 'annule' : m.confirmedAt ? 'confirme' : 'declare'}`, c.name), m.amount, c.currency);
    }
  }
  if (can('vault.read')) {
    // REC-207 : recherche documentaire — les documents non confidentiels et actifs du coffre, par titre ou note.
    const docs = await prisma.finBusinessVaultDoc.findMany({ where: { businessId, confidential: false, status: 'actif' }, take: 1000 });
    for (const d of docs) push('vaultDoc', d, d.title, d.docType, d.note);
  }
  if (can('production.read')) {
    // REC-011 : production — les ordres de fabrication par numéro puis produit, les nomenclatures par produit.
    const [orders, boms] = await Promise.all([
      prisma.finBusinessWorkOrder.findMany({ where: { businessId }, take: 1000 }),
      prisma.finBusinessBom.findMany({ where: { businessId }, take: 1000 }),
    ]);
    for (const o of orders) push('workOrder', o, o.number, o.status, o.product);
    for (const b of boms) push('bom', b, b.product, b.status, b.note);
    // R60-58 (REC-011 « lignes », « incidents »): the sites, workshops and lines by name, manager or cost centre; the quality
    // checks by their cause or note, with the order they belong to (a check without scrap or rework is not an incident).
    const [sites, checks] = await Promise.all([
      prisma.finBusinessProductionSite.findMany({ where: { businessId }, take: 1000 }),
      prisma.finBusinessQualityCheck.findMany({ where: { businessId }, include: { workOrder: { select: { number: true } } }, take: 2000 }),
    ]);
    for (const site of sites) push('productionSite', site, site.name, `${site.kind}|${site.archivedAt ? 'archive' : 'actif'}`, site.manager, site.costCenter);
    for (const c of checks) push('qualityCheck', { id: c.id, createdAt: c.checkedAt }, c.workOrder?.number ?? c.cause ?? '—', `${c.cause ?? ''}|${c.scrap > 0 || c.rework > 0 ? 'incident' : 'conforme'}`, c.cause, c.note, c.workOrder?.number);
  }
  if (can('validation.read')) {
    // REC-009 : segments et expérimentations — les hypothèses de la start-up, par énoncé, test ou résultat.
    const hypotheses = await prisma.finBusinessHypothesis.findMany({ where: { businessId }, take: 1000 });
    for (const h of hypotheses) push('hypothesis', h, h.statement, `${h.kind}|${h.status}`, h.test, h.result);
    // R60-58 (REC-009, REC-212 « preuves et jalons »): the milestones of the start-up, by label; reached or still to come.
    // REC-009 / REC-212: the segments of the workshop, by name, need or channel.
    const segments = await prisma.finStartupSegment.findMany({ where: { businessId }, take: 500 });
    for (const s of segments) push('segment', s, s.name, s.channel ?? '', s.needs, s.channel);
    const milestones = await prisma.finBusinessMilestone.findMany({ where: { businessId }, take: 1000 });
    for (const m of milestones) push('startupMilestone', m, m.label, m.doneAt ? 'atteint' : 'a_venir');
  }
  if (can('members.manage')) {
    // REC-099 : équipe et invitations — par adresse ou rôle.
    const members = await prisma.finOrganizationMember.findMany({ where: { businessId }, take: 500 });
    for (const m of members) push('member', m, m.email, `${m.role}|${m.status}`, m.role);
  }
  // REC-012 / REC-215: the indicators of the dashboards of the organisation's public, by name — definitions only, no figure.
  const seenIndicators = new Set();
  for (const board of dashboardsOf(ctx.business.publicKey ?? '')) {
    for (const ind of board.indicateurs ?? []) {
      if (seenIndicators.has(ind.cle)) continue;
      seenIndicators.add(ind.cle);
      push('indicator', { id: `${board.id}:${ind.cle}` }, String(ind.cle).replace(/_/g, ' '), board.id, ind.cle, ind.source);
    }
  }
  // REC-012 / REC-215 : les calculs du catalogue, par nom ou par code — des définitions, aucune donnée de l'organisation.
  for (const f of formulaCatalogue()) push('formula', { id: f.id }, f.nom, f.id, f.id.slice(4));
  // CAL-0148 / CAL-0317 : the validated rules in force or to come that concern the organisation — by title, summary, reference, article or
  // theme; the ones in force come first, an expired rule is never listed.
  for (const { row, state } of await applicableRules(prisma, ctx.business)) {
    const hit = score(query, row.title, row.summary, row.reference, row.article, row.theme);
    // MES-0146 (23/12): each rule found carries the age of its official source, the same measure as the watch (CAL-0244).
    if (hit > 0) results.push({ type: 'rule', id: row.id, title: row.title, subtitle: `${row.theme}|${state}`, score: hit + (state === 'inForce' ? 5 : 0), ageSource: row.source ? sourceAge(row.source.lastCheckedAt, row.source.frequencyDays) : null });
  }
  // CAL-0661 (24/12): « recherche instrument, sources datées » — the placement instruments of the pedagogical market, by
  // name or family, each with the dated, versioned source of its hypotheses (never a real price: « exemple fictif »).
  for (const s of MARKET_SUPPORTS) {
    const hit = push('instrument', { id: s.key }, INSTRUMENT_NAMES[s.key] ?? s.key, `${s.assetClass}|${s.risk}`, s.key.replace(/-/g, ' '), ASSET_CLASS_WORDS[s.assetClass]);
    if (hit) Object.assign(hit, { source: { nature: 'fictif', version: MARKET_VERSION, date: MARKET_HYPOTHESES_DATE }, risque: s.risk });
  }
  // REC-006 / REC-209 : the simulators of the catalogue, by name or public — definitions, no data of the organisation.
  // REC-006 (24/12): each simulator carries its objective (trésorerie, financement, industrie or activité, read from its
  // name), a flag the « statut » filter finds. The reading is ours (QUESTIONS_AU_CLIENT point 36).
  for (const s of WORKBOOK_SIMULATORS) {
    const hit = push('simulator', { id: s.id }, s.name, s.publics, s.id, simulatorObjective(s.name));
    if (hit) hit.flags = [simulatorObjective(s.name)];
  }
  // REC-007 / REC-210 : the verified offers of the partners (valid, for the public of the organisation) — by title, partner or
  // description. Only what is declared: a result is never an agreement of the partner.
  const offers = await searchOffers(prisma, { publicKey: ctx.business.publicKey ?? undefined });
  for (const o of offers) {
    const hit = push('financing', o, o.title, `${o.partnerName}|${o.partnerType}`, o.partnerName, o.description);
    // REC-007 (24/12): the declared range (its maximum is the amount filtered and sorted) and the longest duration.
    if (hit && o.amountMax != null) Object.assign(hit, { montant: Math.round(o.amountMax), devise: o.currency, montantMin: o.amountMin ?? null });
    if (hit && o.durationMaxMonths != null) hit.dureeMaxMois = o.durationMaxMonths;
  }
  // REC-199 (24/12): the trace of each introduction to a partner — the request sent, its partner, its offer and its status.
  if (can('finance.read')) {
    const requests = await prisma.finPartnerRequest.findMany({ where: { businessId }, include: { offer: { select: { partnerName: true, title: true } } }, orderBy: { createdAt: 'desc' }, take: 500 });
    for (const r of requests) withAmount(push('financingRequest', r, r.offer?.title ?? r.motive, `${r.offer?.partnerName ?? ''}|${r.status}`, r.motive, r.offer?.partnerName, r.message), r.amount, r.currency);
  }
  // Projects: the ones the person reaches (CNV-14).
  const projects = await prisma.finBusinessProject.findMany({
    where: {
      businessId,
      ...(can('project.manage') ? {} : { shares: { some: { memberId: ctx.member.id, revokedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] } } }),
    },
  });
  for (const p of projects) push('project', p, p.name, p.location ?? '', p.location);
  // R60-30 (REC of the project screens): what a project holds — its lots, tasks, milestones, proofs, change requests and reviews —
  // only for the projects the person reaches (the same rule as the projects above).
  if (projects.length) {
    const projectIds = projects.map((p) => p.id);
    const nameOf = new Map(projects.map((p) => [p.id, p.name]));
    const [lots, tasks, milestones, pieces, changes, reviews, obligations, expenses, fundings, allocations, hseItems] = await Promise.all([
      prisma.finProjectWorkPackage.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      prisma.finProjectTask.findMany({ where: { projectId: { in: projectIds } }, take: 2000 }),
      prisma.finBusinessProjectMilestone.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      prisma.finProjectPiece.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      prisma.finProjectChange.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      prisma.finProjectReview.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      // R61-5 (REC-037, 053, 069 « performance et conformité »): the obligations of the projects.
      prisma.finProjectObligation.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      // 22/12 (REC-036, 052, 068, 084, 154 « finances des projets », « budget détaillé »): the expenses and the funding lines.
      prisma.finBusinessProjectExpense.findMany({ where: { projectId: { in: projectIds } }, take: 2000 }),
      prisma.finBusinessProjectFunding.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
      // R60-60 (REC-045, 061, 077, 091, 158 « ressources, charges et temps »): the costs allocated to the projects.
      prisma.finProjectAllocation.findMany({ where: { projectId: { in: projectIds } }, take: 2000 }),
      // R60-60 (REC-037, 053, 069 « performance et conformité »): the HSE register of the projects.
      prisma.finProjectHseItem.findMany({ where: { projectId: { in: projectIds } }, take: 1000 }),
    ]);
    for (const r of lots) push('projectLot', r, r.title, nameOf.get(r.projectId) ?? '');
    // R60-60 (REC-045 …): a task is also found by its owner and its validator (the people of the project).
    for (const r of tasks) push('projectTask', r, r.title, `${nameOf.get(r.projectId) ?? ''}|${r.status}`, r.ownerName, r.validatorName);
    for (const r of milestones) push('projectMilestone', r, r.label, `${nameOf.get(r.projectId) ?? ''}|${r.status}`);
    for (const r of pieces) push('projectPiece', r, r.label, nameOf.get(r.projectId) ?? '', r.note);
    for (const r of changes) push('projectChange', r, r.title, `${nameOf.get(r.projectId) ?? ''}|${r.status}`, r.reason);
    for (const r of reviews) push('projectReview', r, r.reason.slice(0, 80), `${nameOf.get(r.projectId) ?? ''}|${r.decision}`, r.reason);
    for (const r of obligations) push('projectObligation', r, r.label, `${nameOf.get(r.projectId) ?? ''}|${r.state}`, r.ruleKey, r.period);
    // The supplier and the proof reference are searched only for a project manager (a shared reader finds the expense by its label).
    const full = can('project.manage');
    for (const r of expenses) withAmount(push('projectExpense', r, r.label, `${nameOf.get(r.projectId) ?? ''}|${r.status}`, ...(full ? [r.supplier, r.proofRef] : [])), r.amount, r.currency);
    for (const r of fundings) withAmount(push('projectFunding', r, r.label, `${nameOf.get(r.projectId) ?? ''}|${r.kind}|${r.status}`, r.note), r.amount, r.currency);
    // R60-60 (REC-043, 059, 075, 154 « budget détaillé »): the lines of the forecast budget, by label, lot or period, with their
    // amount in their own currency (never converted here).
    for (const p of projects) {
      for (const l of Array.isArray(p.budgetPlan?.lines) ? p.budgetPlan.lines : []) {
        if (!l?.label) continue;
        withAmount(push('projectBudgetLine', { id: `${p.id}:${l.id}`, updatedAt: p.updatedAt }, l.label, p.name, l.lot, l.period, l.nature), l.amount, l.currency ?? p.currency);
      }
    }
    for (const r of allocations) withAmount(push('projectAllocation', r, r.note ?? r.sourceKind, `${nameOf.get(r.projectId) ?? ''}|${r.status}`, r.sourceKind, r.importKey), r.amount, r.currency);
    for (const r of hseItems) push('projectHse', r, r.label, `${nameOf.get(r.projectId) ?? ''}|${r.kind}|${r.status}`, r.kind, r.category, r.measure, r.result, r.correctiveAction);
  }
  if (can('patrimony.read')) {
    const holdings = await prisma.finBusinessHolding.findMany({ where: { businessId, archivedAt: null } });
    for (const h of holdings) push('holding', h, h.label, `${h.country} · ${h.currency}`);
  }
  return results.filter((r) => !type || r.type === type);
}

// ---- copilot (17_COPILOTE, CNV-08) ---------------------------------------------------

// The words that recognise each closed question, in the three languages.
const INTENTS = [
  { intent: 'clientBalance', words: ['doit', 'doivent', 'owe', 'owes', 'solde client', 'يدين', 'ديون الزبون'] },
  { intent: 'invoiceStatus', words: ['facture', 'invoice', 'réglée', 'payée', 'paid', 'فاتورة'] },
  { intent: 'cashNegative', words: ['manque t elle de cash', 'négatif', 'negative', 'sous zéro', 'below zero', 'tension', 'سالب', 'تحت الصفر'] },
  { intent: 'earned', words: ['encaissements', 'gagné', 'gagne', 'earned', 'earn', 'chiffre', 'ce mois', 'this month', 'ربحت', 'هذا الشهر'] },
  { intent: 'overdue', words: ['retard', 'échu', 'late', 'overdue', 'متأخر'] },
  { intent: 'cashNow', words: ['trésorerie', 'tresorerie', 'cash', 'argent', 'money', 'solde', 'الخزينة', 'المال'] },
  { intent: 'stock', words: ['stock', 'inventaire', 'inventory', 'المخزون'] },
  { intent: 'budget', words: ['budget', 'dépassé', 'over budget', 'الميزانية'] },
];

export const COPILOT_INTENTS = INTENTS.map((i) => i.intent);

// E1: the new questions come FIRST, so that on a tie of words the more specific one wins (« Quelle facture relancer ? » is
// the invoices to chase, not the state of one invoice).
const ALL_INTENTS = [...MORE_INTENTS, ...INTENTS];

export function detectIntent(question) {
  const text = plain(question);
  let best = null;
  let bestHits = 0;
  for (const { intent, words } of ALL_INTENTS) {
    const hits = words.filter((w) => text.includes(plain(w))).length;
    if (hits > bestHits) {
      best = intent;
      bestHits = hits;
    }
  }
  return best;
}

export async function copilot(prisma, ctx, { question, intent: asked, params = {} }) {
  const intent = asked ?? detectIntent(question ?? '');
  const currency = ctx.business.currency;
  if (!intent) return { intent: null, menu: COPILOT_INTENTS };
  // CAL-0493: each intent needs its own right (payroll → payroll.read…); otherwise the right to read the figures.
  if (!ctx.permissions.includes(rightOf(intent))) throw new HttpError(403, 'Your role does not reach this part', { reason: 'roleForbidden', intent, need: rightOf(intent) });

  if (!COPILOT_INTENTS.includes(intent)) return (await answerMore(prisma, ctx, intent)) ?? { intent: null, menu: COPILOT_INTENTS };

  if (intent === 'clientBalance' || intent === 'invoiceStatus') {
    const documents = await prisma.finBusinessDocument.findMany({ where: { businessId: ctx.business.id, archivedAt: null, deletedAt: null }, include: { contact: { select: { id: true, name: true } } } });
    const payments = await prisma.finBusinessPayment.findMany({ where: { businessId: ctx.business.id, archivedAt: null, deletedAt: null } });
    const sales = documents.filter((d) => isIssuedInvoice(d) && d.kind === 'sale');
    const text = fold(question ?? '');

    if (intent === 'invoiceStatus') {
      const number = params.number ?? sales.find((d) => d.number && text.includes(fold(d.number)))?.number;
      const doc = sales.find((d) => d.number === number);
      if (!doc) return needing(intent, 'invoiceNumber', { options: sales.slice(0, 8).map((d) => d.number) });
      const s = documentSettlement(doc, payments, documents);
      return { intent, values: { number: doc.number, state: s.state, paid: s.settled, outstanding: s.outstanding, currency } };
    }

    const contacts = [...new Map(sales.filter((d) => d.contact).map((d) => [d.contact.id, d.contact])).values()];
    const client = contacts.find((c) => c.id === params.clientId) ?? contacts.find((c) => text.includes(fold(c.name)));
    if (!client) return needing(intent, 'client', { options: contacts.slice(0, 12).map((c) => ({ id: c.id, name: c.name })) });
    const open = sales.filter((d) => d.contactId === client.id).map((d) => documentSettlement(d, payments, documents)).filter((s) => s.outstanding > 0);
    return { intent, values: { client: client.name, amount: open.reduce((t, s) => t + s.outstanding, 0), count: open.length, currency } };
  }

  const board = await businessDashboard(prisma, ctx, {});
  const value = (answer) => answer?.resultat ?? null;
  switch (intent) {
    case 'earned': {
      const now = new Date();
      const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const month = await businessDashboard(prisma, ctx, { from, to: now });
      // BOT-003: invoiced and collected are two different figures; both are said.
      return { intent, values: { invoiced: value(month.caFacture), collected: value(month.encaissements), currency } };
    }
    case 'cashNow':
      return { intent, values: { cash: value(board.pilotage.tresorerieDisponible), receivables: value(board.creances), currency } };
    case 'cashNegative': {
      const plan = await businessCashPlan(prisma, ctx, {});
      if (!plan.depart) return needing(intent, 'openingBalance');
      const week = plan.premiereTension ? plan.semaines[plan.premiereTension - 1] : null;
      return { intent, values: { week: plan.premiereTension, date: week?.debut ?? null, lowest: plan.plusBas, currency } };
    }
    case 'overdue':
      return { intent, values: { amount: value(board.echu), count: board.enRetard.length, currency } };
    case 'stock':
      return { intent, values: { value: value(board.pilotage.stock), currency } };
    case 'budget':
      return { intent, values: { gap: value(board.pilotage.budget), month: board.pilotage.budgetMois.mois, currency } };
    default:
      return { intent: null, menu: COPILOT_INTENTS };
  }
}
