import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { confirmedValues } from './regulatoryParams.service.js';
import { EXPORT_CIRCUITS, IMPORT_CIRCUITS, VERIFY_ROLES } from '../constants/tradePro.js';
import { closingState, fxDifference, ratio, repatriationTerm } from '../utils/tradeCalc.js';
import { landedCost } from './finTradeView.service.js';
import { alertTier, checkProof, qualifiedOperation } from './tradeFile.service.js';
import { balancesOf, contractOf, withholdingsOf } from './tradeMoney.service.js';
import { guaranteeFigures, instrumentFigures } from './tradeCommit.service.js';

/**
 * plan.txt lot L3 (2026-12-24): the end of the international-trade file (cahier, parts APE and INC, sheet KPI).
 *   - APE-F001 the five conditions of the closing (CAL-057, CAL-058): the balance justified, the pieces complete, every
 *     commitment followed to its end, the bank's decision (or the waiver, APE-F003), the internal audit; a full payment
 *     alone does not close a file;
 *   - INC-F001 to INC-F011 and the overpayment: opened by the event that reveals them (or by hand), regularised with their
 *     decision and its proof, then closed by another person; never erased (« historiser, sans effacer les pièces »);
 *     a change of bank details (INC-F004) suspends the orders of the files of that counterparty;
 *   - the limits that follow the commitments (expiry of a credit, last shipment, due date of a bill, expiry of a guarantee,
 *     deadline of its claims) and the repatriation of an export per shipment (RBE-F010, CAL-027 to CAL-029);
 *   - the alerts at J-30, J-15, J-7, J-1, J0 and late (REG-25): each tier is sent once per limit;
 *   - the 17 indicators, per currency, each with the list of the files behind it; « n.a. » when the base is nil.
 * Amounts in minor units.
 */
const userOf = (ctx) => ctx.member?.userId ?? null;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dayOf = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);
const DAY = 86_400_000;
const manages = (ctx) => VERIFY_ROLES.includes(ctx.role ?? ctx.member?.role);

// ---- incidents -------------------------------------------------------------------------------------------------------

export const INCIDENT_KINDS = {
  domiciliation_refused: { code: 'INC-F001', severity: 'high' },
  shipped_before_visa: { code: 'INC-F002', severity: 'high' },
  tax_gap: { code: 'INC-F003', severity: 'medium' },
  bank_details_changed: { code: 'INC-F004', severity: 'high' },
  lc_reserves: { code: 'INC-F005', severity: 'medium' },
  collection_unpaid: { code: 'INC-F006', severity: 'high' },
  transfer_returned: { code: 'INC-F007', severity: 'medium' },
  customs_missing: { code: 'INC-F008', severity: 'medium' },
  late_repatriation: { code: 'INC-F009', severity: 'high' },
  guarantee_called: { code: 'INC-F010', severity: 'high' },
  contract_cancelled: { code: 'INC-F011', severity: 'medium' },
  overpayment: { code: null, severity: 'high' },
  other: { code: null, severity: 'low' },
};
const OPEN_INCIDENT = ['open', 'regularised'];

/** Opens the incident an event reveals — once per event (its source key), whatever happens to it later. */
export async function openIncident(tx, operationId, kind, sourceKey, { description = null, dueAt = null, actorId = null, businessId = null } = {}) {
  const existing = await tx.finTradeIncident.findUnique({ where: { operationId_kind_sourceKey: { operationId, kind, sourceKey } } });
  if (existing) return existing;
  const def = INCIDENT_KINDS[kind];
  const row = await tx.finTradeIncident.create({ data: { operationId, kind, code: def.code, severity: def.severity, sourceKey, description, dueAt, createdById: actorId } });
  if (businessId) await journal(tx, { businessId, actorId, action: 'trade.incidentOpened', objectType: 'operation', objectId: operationId, details: { incidentId: row.id, kind, code: def.code } });
  return row;
}

/** The incidents a move of an axis reveals (INC-F001 refusal, INC-F003 tax gap, INC-F011 cancellation). */
export async function incidentOnMove(tx, ctx, operation, axis, to, transitionRef) {
  const kind = axis === 'domiciliation' && to === 'refused' ? 'domiciliation_refused' : axis === 'tax' && to === 'gap' ? 'tax_gap' : axis === 'file' && to === 'cancelled' ? 'contract_cancelled' : null;
  if (kind) await openIncident(tx, operation.id, kind, `move:${axis}:${transitionRef}`, { actorId: userOf(ctx), businessId: ctx.business.id });
}

/** INC-F004: an open incident on the bank details suspends the orders of the file. */
export async function assertNoBankDetailsIncident(tx, operationId) {
  if (await tx.finTradeIncident.count({ where: { operationId, kind: 'bank_details_changed', status: 'open' } })) {
    throw new HttpError(409, 'The bank details of the counterparty changed: the order waits for their confirmation', { reason: 'bankDetailsIncident' });
  }
}

const incidentView = (i) => ({
  id: i.id, nature: i.kind, code: i.code, gravite: i.severity, statut: i.status, description: i.description, responsable: i.ownerId, echeance: iso(i.dueAt),
  decision: i.decision, reference: i.decisionRef, preuve: i.decisionDocId, regularisePar: i.regularisedById, regulariseLe: i.regularisedAt, closPar: i.closedById, closLe: i.closedAt, ouvertLe: i.createdAt, automatique: !i.sourceKey.startsWith('manual:'),
});

export async function addIncident(prisma, ctx, operationId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  if (!INCIDENT_KINDS[body.kind]) throw new HttpError(422, 'Unknown incident', { reason: 'unknownIncident' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeIncident.create({ data: {
      operationId, kind: body.kind, code: INCIDENT_KINDS[body.kind].code, severity: body.severity ?? INCIDENT_KINDS[body.kind].severity, sourceKey: `manual:${crypto.randomUUID()}`,
      description: body.description, ownerId: body.ownerId ?? null, dueAt: dayOf(body.dueAt), createdById: userOf(ctx),
    } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.incidentOpened', objectType: 'operation', objectId: operationId, details: { incidentId: row.id, kind: body.kind } });
    return incidentView(row);
  });
}

async function incidentOf(prisma, operationId, id) {
  const row = await prisma.finTradeIncident.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Incident not found', { reason: 'incidentNotFound' });
  return row;
}

/** The outcome of an incident: its decision and the proof of it (« ne clôturer qu'après issue documentée »). */
export async function regulariseIncident(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await incidentOf(prisma, operationId, id);
  if (row.status !== 'open') throw new HttpError(409, 'This incident is already regularised', { reason: 'incidentNotOpen' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finTradeIncident.update({ where: { id }, data: { status: 'regularised', decision: body.decision, decisionRef: body.externalRef ?? null, decisionDocId: body.docId, regularisedById: userOf(ctx), regularisedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.incidentRegularised', objectType: 'operation', objectId: operationId, details: { incidentId: id } });
    return incidentView(updated);
  });
}

/** Closed by a manager other than the person who regularised it; the incident and its pieces stay in the file. */
export async function closeIncident(prisma, ctx, operationId, id) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await incidentOf(prisma, operationId, id);
  if (row.status !== 'regularised') throw new HttpError(409, 'An incident is closed once regularised', { reason: 'incidentNotRegularised' });
  if (row.regularisedById === userOf(ctx)) throw new HttpError(409, 'The person who regularised an incident does not close it', { reason: 'fourEyes' });
  if (!manages(ctx)) throw new HttpError(403, 'Only the owner or the finance manager closes an incident', { reason: 'notFileManager' });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finTradeIncident.update({ where: { id }, data: { status: 'closed', closedById: userOf(ctx), closedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.incidentClosed', objectType: 'operation', objectId: operationId, details: { incidentId: id } });
    return incidentView(updated);
  });
}

// ---- the limits that follow the commitments --------------------------------------------------------------------------

/**
 * Keeps the automatic limits of a file in line with its commitments: the expiry and the last shipment of a credit issued,
 * the due date of a bill not paid, the expiry and the claim deadline of a guarantee in force. A limit whose commitment
 * ended is closed; a limit moved (an amendment, an extension) starts its alerts over.
 */
export async function syncCommitClocks(tx, ctx, operationId) {
  const [instruments, guarantees] = await Promise.all([
    tx.finTradeInstrument.findMany({ where: { operationId }, include: { bills: true, presentations: { select: { id: true } } } }),
    tx.finTradeGuarantee.findMany({ where: { operationId } }),
  ]);
  const want = new Map();
  for (const i of instruments) {
    if (!['issued', 'used'].includes(i.status)) continue;
    if (i.expiresAt) want.set(`auto:instrument:${i.id}`, { kind: 'expiry', dueAt: i.expiresAt });
    if (i.latestShipment && i.presentations.length === 0) want.set(`auto:shipment:${i.id}`, { kind: 'shipment', dueAt: i.latestShipment });
    for (const b of i.bills) if (b.status !== 'paid') want.set(`auto:bill:${b.id}`, { kind: 'bill_due', dueAt: b.dueAt });
  }
  for (const g of guarantees) {
    if (!['issued', 'called'].includes(g.status)) continue;
    if (g.expiresAt) want.set(`auto:guarantee:${g.id}`, { kind: 'guarantee_expiry', dueAt: g.expiresAt });
    if (g.claimDeadline && iso(g.claimDeadline) !== iso(g.expiresAt)) want.set(`auto:claim:${g.id}`, { kind: 'claim', dueAt: g.claimDeadline });
  }
  const open = await tx.finTradeClock.findMany({ where: { operationId, closedAt: null, sourceRef: { startsWith: 'auto:' } } });
  for (const c of open) {
    const w = want.get(c.sourceRef);
    if (!w) await tx.finTradeClock.update({ where: { id: c.id }, data: { closedAt: new Date() } });
    else if (iso(w.dueAt) !== iso(c.dueAt)) await tx.finTradeClock.update({ where: { id: c.id }, data: { dueAt: w.dueAt, alertsSent: null } });
    want.delete(c.sourceRef);
  }
  for (const [sourceRef, w] of want) {
    // A commitment that ended and came back (a cancelled extension…) reopens its own limit rather than adding one.
    const closed = await tx.finTradeClock.findFirst({ where: { operationId, sourceRef } });
    if (closed) await tx.finTradeClock.update({ where: { id: closed.id }, data: { closedAt: null, dueAt: w.dueAt, alertsSent: null } });
    else await tx.finTradeClock.create({ data: { operationId, kind: w.kind, dueAt: w.dueAt, sourceRef, createdById: userOf(ctx) ?? 'system' } });
  }
}

export const REPATRIATION_THRESHOLD = 120;
export const REPATRIATION_CEILING = 180;

/**
 * RBE-F004 / RBE-F010 / RSE-F010: each shipment (or service done) of an export starts its own repatriation limit, from its
 * real date (never the invoice date). The term of the contract within 120 days is within the rule; up to 180 days it needs a
 * prior credit insurance; beyond, the file is for review (CAL-027 to CAL-029). A simulation while TRD-REG-12 is not confirmed.
 */
export async function addRepatriation(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  if (!EXPORT_CIRCUITS.includes(operation.circuit)) throw new HttpError(422, 'Only an export is repatriated', { reason: 'repatriationNotForImport' });
  if (body.insured && !body.insuranceDocId) throw new HttpError(422, 'The insurance is attached', { reason: 'proofRequired' });
  await checkProof(prisma, ctx, body.insuranceDocId);
  const term = repatriationTerm(body.contractDays, REPATRIATION_THRESHOLD, REPATRIATION_CEILING, Boolean(body.insured));
  const allowed = term === 'within' ? body.contractDays : term === 'insured' ? body.contractDays : Math.min(body.contractDays, body.insured ? REPATRIATION_CEILING : REPATRIATION_THRESHOLD);
  const dueAt = new Date(dayOf(body.realisedAt).getTime() + allowed * DAY);
  const confirmed = await confirmedValues(['TRD-REG-12']);
  const sourceRef = `repatriation:${body.reference}`;
  if (await prisma.finTradeClock.count({ where: { operationId, sourceRef } })) throw new HttpError(409, 'This shipment already has its limit', { reason: 'repatriationExists' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeClock.create({ data: { operationId, kind: 'repatriation', dueAt, sourceRef, ruleKey: 'TRD-REG-12', createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.repatriationLimit', objectType: 'operation', objectId: operationId, details: { reference: body.reference, term, dueAt: iso(dueAt) } });
    return { id: row.id, reference: body.reference, terme: term, echeance: iso(dueAt), jours: allowed, simulation: !confirmed['TRD-REG-12'], ...alertTier(dueAt) };
  });
}

// ---- alerts (REG-25) -------------------------------------------------------------------------------------------------

/**
 * The limits of the files reach a tier (J-30, J-15, J-7, J-1, J0, late): a notification to the owner and the finance managers
 * of the organisation, and to the people of the file. Each tier of a limit once (its key holds the limit, the tier and the
 * date: a limit moved starts over). A repatriation limit passed opens its incident (INC-F009).
 */
export async function notifyTradeClocks(prisma, userId, now = new Date()) {
  const managers = await prisma.finOrganizationMember.findMany({ where: { userId, status: 'active', revokedAt: null, role: { in: VERIFY_ROLES } }, select: { businessId: true } });
  const fileOps = await prisma.finTradeMember.findMany({ where: { userId }, select: { operationId: true } });
  const where = { operation: { circuit: { not: null }, OR: [{ businessId: { in: managers.map((m) => m.businessId) } }, { id: { in: fileOps.map((f) => f.operationId) } }] }, closedAt: null };
  const clocks = await prisma.finTradeClock.findMany({ where, include: { operation: { select: { id: true, reference: true, businessId: true, business: { select: { name: true } } } } }, take: 500, orderBy: { dueAt: 'asc' } });
  for (const c of clocks) {
    const { tier, left } = alertTier(c.dueAt, now);
    if (!tier) continue;
    const due = iso(c.dueAt);
    await createNotification(prisma, userId, { type: 'trade_clock', params: { organisation: c.operation.business?.name ?? '', reference: c.operation.reference, kind: c.kind, tier, date: due, days: left }, link: '/entreprise', referenceId: `trade-clock:${c.id}:${tier}:${due}` });
    const sent = c.alertsSent && typeof c.alertsSent === 'object' ? c.alertsSent : {};
    if (!sent[tier]) await prisma.finTradeClock.updateMany({ where: { id: c.id }, data: { alertsSent: { ...sent, [tier]: now.toISOString() } } });
    if (tier === 'late' && c.kind === 'repatriation') {
      await prisma.$transaction((tx) => openIncident(tx, c.operation.id, 'late_repatriation', `clock:${c.id}`, { dueAt: c.dueAt, businessId: c.operation.businessId }));
    }
  }
}

// ---- the closing -----------------------------------------------------------------------------------------------------

const LIVE_INSTRUMENT = ['requested', 'issued', 'used'];
const LIVE_GUARANTEE = ['requested', 'issued', 'called'];

/** APE-F001: the five conditions, what blocks each of them, and the state (CAL-057, CAL-058). */
export async function closingOf(tx, operation) {
  const [contract, flows, states, tasks, instruments, guarantees, covers, incidents] = await Promise.all([
    contractOf(tx, operation.id, { required: false }),
    tx.finTradeFlow.findMany({ where: { operationId: operation.id } }),
    tx.finTradeAxisState.findMany({ where: { operationId: operation.id } }),
    tx.finTradeChecklistItem.findMany({ where: { operationId: operation.id }, select: { code: true, status: true } }),
    tx.finTradeInstrument.findMany({ where: { operationId: operation.id }, include: { bills: true } }),
    tx.finTradeGuarantee.findMany({ where: { operationId: operation.id } }),
    tx.finTradeSecurity.findMany({ where: { operationId: operation.id, releasedAt: null } }),
    tx.finTradeIncident.findMany({ where: { operationId: operation.id, status: { in: OPEN_INCIDENT } } }),
  ]);
  const axis = Object.fromEntries(states.map((s) => [s.axis, s.state]));
  const b = balancesOf(operation, contract, flows, await withholdingsOf(tx, operation.id));
  const blockers = {
    balanceJustified: [...(!contract ? ['contract'] : []), ...(b.reste > 0 ? ['remaining'] : []), ...(b.surpaiement > 0 ? ['overpayment'] : []), ...(b.retenuesAJustifier > 0 ? ['withholding'] : [])],
    piecesComplete: tasks.filter((t) => ['todo', 'done'].includes(t.status)).map((t) => t.code),
    commitmentsFollowed: [
      ...instruments.filter((i) => LIVE_INSTRUMENT.includes(i.status)).map((i) => `instrument:${i.id}`),
      ...instruments.flatMap((i) => i.bills).filter((x) => x.status !== 'paid').map((x) => `bill:${x.id}`),
      ...guarantees.filter((g) => LIVE_GUARANTEE.includes(g.status)).map((g) => `guarantee:${g.id}`),
      ...covers.map((c) => `cover:${c.id}`),
      ...incidents.map((i) => `incident:${i.id}`),
    ],
    bankDecision: ['cleared', 'dispensed'].includes(axis.clearance) ? [] : ['clearance'],
    auditDone: operation.clearanceAuditAt ? [] : ['audit'],
  };
  const conditions = Object.fromEntries(Object.entries(blockers).map(([k, v]) => [k, v.length === 0]));
  const { state, missing } = closingState(conditions);
  return { etat: state, manquantes: missing, conditions, blocages: blockers, dispense: axis.clearance === 'dispensed', audit: operation.clearanceAuditAt ? { par: operation.clearanceAuditById, le: operation.clearanceAuditAt, note: operation.clearanceAuditNote } : null };
}

/** The fifth condition: the internal audit of the file, by a manager or the auditor of the file, once the rest is in place. */
export async function auditClearance(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const auditor = await prisma.finTradeMember.count({ where: { operationId, userId: userOf(ctx), function: 'auditor' } });
  if (!manages(ctx) && !auditor) throw new HttpError(403, 'Only the owner, the finance manager or the auditor of the file audits it', { reason: 'notAuditor' });
  const closing = await closingOf(prisma, operation);
  const others = closing.manquantes.filter((m) => m !== 'auditDone');
  if (others.length > 0) throw new HttpError(409, 'The file is audited once the other conditions hold', { reason: 'closingIncomplete', missing: others });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessOperation.update({ where: { id: operationId }, data: { clearanceAuditById: userOf(ctx), clearanceAuditAt: new Date(), clearanceAuditNote: body.note ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.clearanceAudited', objectType: 'operation', objectId: operationId, details: {} });
    return closingOf(tx, updated);
  });
}

export async function closeView(prisma, ctx, operation) {
  const incidents = await prisma.finTradeIncident.findMany({ where: { operationId: operation.id }, orderBy: { createdAt: 'asc' } });
  return { cloture: await closingOf(prisma, operation), incidents: incidents.map(incidentView) };
}

// ---- the 17 indicators -----------------------------------------------------------------------------------------------

const addTo = (map, key, amount) => map.set(key, (map.get(key) ?? 0) + amount);
const perCurrency = (map) => [...map.entries()].map(([devise, montant]) => ({ devise, montant }));

/** Sheet KPI: per currency, never added across currencies; each figure with the files behind it; « n.a. » on a nil base. */
export async function tradeKpis(prisma, ctx, now = new Date()) {
  const ops = await prisma.finBusinessOperation.findMany({
    where: { businessId: ctx.business.id, circuit: { not: null } },
    include: {
      tradeAxisStates: true, tradeContracts: { where: { status: 'validated' }, orderBy: { version: 'desc' }, take: 1 }, tradeFlows: true, tradeWithholdings: true, tradeTax: true, costs: true,
      tradeInstruments: { include: { presentations: { include: { reserves: true } }, bills: true } }, tradeGuarantees: { include: { acts: true, calls: true } },
      tradeChecklist: { select: { status: true, plannedAt: true } }, tradeClocks: { where: { closedAt: null } },
    },
    orderBy: { createdAt: 'asc' },
    take: 1000,
  });
  const base = ctx.business.currency ?? 'DZD';
  const today = dayOf(iso(now));
  const soon = new Date(today.getTime() + 30 * DAY);
  const ref = (op) => ({ id: op.id, reference: op.reference });
  const k = {
    domicilies: [], dispenses: [], nonRegles: [], resteAPayer: new Map(), resteAPayerDossiers: [], coutRendu: 0, coutRenduDossiers: [], coutRenduIncomplets: 0,
    creances: new Map(), creancesDossiers: [], retardRapatriement: [], rapatrieDu: new Map(), rapatrieRecu: new Map(), reserves: [], encoursCredits: new Map(), encoursDossiers: [],
    effets: new Map(), effetsDossiers: [], exposition: new Map(), expositionDossiers: [], expirantes: [], appels: [], apures: [], exigibles: [], frais: new Map(), fraisDossiers: [],
    change: 0, changeDossiers: [], tachesRetard: [], verifiees: 0, applicables: 0, surpaiement: new Map(), surpaiementDossiers: [],
  };
  for (const op of ops) {
    const axis = Object.fromEntries(op.tradeAxisStates.map((a) => [a.axis, a.state]));
    const contract = op.tradeContracts[0] ?? null;
    const b = balancesOf(op, contract, op.tradeFlows, op.tradeWithholdings);
    const imp = IMPORT_CIRCUITS.includes(op.circuit);
    // 1. domiciliated files, the waivers apart.
    if (axis.domiciliation === 'visaed') k.domicilies.push(ref(op));
    if (axis.domiciliation === 'dispensed') k.dispenses.push(ref(op));
    if (contract && imp) {
      // 2-3. commitments not settled, what remains to pay.
      if (b.reste > 0) { k.nonRegles.push(ref(op)); addTo(k.resteAPayer, b.devise, b.reste); k.resteAPayerDossiers.push(ref(op)); }
    }
    if (contract && !imp) {
      // 5. receivables to repatriate; 7. repatriation rate (CAL-060).
      if (b.reste > 0) { addTo(k.creances, b.devise, b.reste); k.creancesDossiers.push(ref(op)); }
      addTo(k.rapatrieDu, b.devise, b.du); addTo(k.rapatrieRecu, b.devise, Math.min(b.regle, b.du));
    }
    if (b.surpaiement > 0) { addTo(k.surpaiement, b.devise, b.surpaiement); k.surpaiementDossiers.push(ref(op)); }
    // 4. landed cost of the imports, in the organisation's currency, when every cost has its rate.
    if (imp && op.costs.length > 0) {
      const cost = landedCost({ costs: op.costs, base });
      if (cost.total === null) k.coutRenduIncomplets += 1;
      else { k.coutRendu += cost.total; k.coutRenduDossiers.push(ref(op)); }
    }
    // 6. late repatriations.
    if (op.tradeClocks.some((c) => c.kind === 'repatriation' && c.dueAt < today)) k.retardRapatriement.push(ref(op));
    for (const i of op.tradeInstruments) {
      // 8. open reserves; 9. outstanding credits; 10. D/A bills due within 30 days.
      if (i.presentations.some((p) => p.reserves.some((r) => r.status === 'open'))) k.reserves.push(ref(op));
      if (i.type === 'lc' && ['issued', 'used'].includes(i.status)) { addTo(k.encoursCredits, i.currency, instrumentFigures(i).plafond - instrumentFigures(i).utilise); k.encoursDossiers.push(ref(op)); }
      for (const bill of i.bills) if (bill.status !== 'paid' && bill.dueAt <= soon) { addTo(k.effets, bill.currency, bill.amount); k.effetsDossiers.push(ref(op)); }
    }
    for (const g of op.tradeGuarantees) {
      // 11. residual exposure (a counter-guarantee never added to its local guarantee); 12. expiring and called.
      if (['issued', 'called'].includes(g.status) && g.type !== 'counter') { addTo(k.exposition, `${g.direction}:${g.currency}`, guaranteeFigures(g).encours); k.expositionDossiers.push(ref(op)); }
      if (['issued', 'called'].includes(g.status) && g.expiresAt && g.expiresAt <= soon) k.expirantes.push({ ...ref(op), garantie: g.id });
      if (g.calls.some((c) => c.decision === 'pending')) k.appels.push({ ...ref(op), garantie: g.id });
    }
    // 13. clearance rate (CAL-059): cleared over domiciliated files due, the waivers excluded.
    if (axis.domiciliation === 'visaed' && ['due', 'to_regularise', 'cleared'].includes(axis.clearance)) { k.exigibles.push(ref(op)); if (axis.clearance === 'cleared') k.apures.push(ref(op)); }
    // 14. bank costs per currency.
    for (const f of op.tradeFlows.filter((x) => x.direction === 'fee')) { addTo(k.frais, f.currency, f.amount); if (!k.fraisDossiers.some((x) => x.id === op.id)) k.fraisDossiers.push(ref(op)); }
    // 15. exchange difference (CAL-022): the debits at their bank rate against the fiscal rate of the domiciliation.
    if (imp && op.tradeTax?.fiscalRate) {
      const rated = op.tradeFlows.filter((f) => f.direction === 'debit' && f.rate);
      if (rated.length > 0) { k.change += Math.round(rated.reduce((s, f) => s + fxDifference(f.amount, op.tradeTax.fiscalRate, f.rate), 0)); k.changeDossiers.push(ref(op)); }
    }
    // 16. late tasks; 17. progress (CAL-061).
    const late = op.tradeChecklist.filter((t) => t.status === 'todo' && t.plannedAt && t.plannedAt < today).length;
    if (late > 0) k.tachesRetard.push({ ...ref(op), taches: late });
    const applicable = op.tradeChecklist.filter((t) => t.status !== 'na');
    k.applicables += applicable.length;
    k.verifiees += applicable.filter((t) => t.status === 'verified').length;
  }
  const rateOf = (got, due) => [...due.entries()].map(([devise, montant]) => ({ devise, taux: ratio(got.get(devise) ?? 0, montant) }));
  return {
    dossiers: ops.length,
    indicateurs: [
      { cle: 'domiciled', valeur: k.domicilies.length, aPart: { dispenses: k.dispenses.length }, dossiers: k.domicilies },
      { cle: 'unsettled', valeur: k.nonRegles.length, dossiers: k.nonRegles },
      { cle: 'toPay', parDevise: perCurrency(k.resteAPayer), aPart: { surpaiement: perCurrency(k.surpaiement) }, dossiers: k.resteAPayerDossiers },
      { cle: 'landedCost', parDevise: k.coutRenduDossiers.length ? [{ devise: base, montant: k.coutRendu }] : [], aPart: { incomplets: k.coutRenduIncomplets }, dossiers: k.coutRenduDossiers },
      { cle: 'receivables', parDevise: perCurrency(k.creances), dossiers: k.creancesDossiers },
      { cle: 'lateRepatriation', valeur: k.retardRapatriement.length, dossiers: k.retardRapatriement },
      { cle: 'repatriationRate', taux: rateOf(k.rapatrieRecu, k.rapatrieDu), dossiers: [] },
      { cle: 'openReserves', valeur: k.reserves.length, dossiers: k.reserves },
      { cle: 'creditsOutstanding', parDevise: perCurrency(k.encoursCredits), dossiers: k.encoursDossiers },
      { cle: 'billsDue', parDevise: perCurrency(k.effets), dossiers: k.effetsDossiers },
      { cle: 'guaranteeExposure', parDevise: [...k.exposition.entries()].map(([key, montant]) => ({ sens: key.split(':')[0], devise: key.split(':')[1], montant })), dossiers: k.expositionDossiers },
      { cle: 'guaranteesExpiringCalled', valeur: k.expirantes.length + k.appels.length, aPart: { expirantes: k.expirantes.length, appels: k.appels.length }, dossiers: [...k.expirantes, ...k.appels] },
      { cle: 'clearanceRate', taux: [{ devise: null, taux: ratio(k.apures.length, k.exigibles.length) }], aPart: { apures: k.apures.length, exigibles: k.exigibles.length, dispenses: k.dispenses.length }, dossiers: k.exigibles },
      { cle: 'bankCosts', parDevise: perCurrency(k.frais), dossiers: k.fraisDossiers },
      { cle: 'fxDifference', parDevise: k.changeDossiers.length ? [{ devise: 'DZD', montant: k.change }] : [], dossiers: k.changeDossiers },
      { cle: 'lateTasks', valeur: k.tachesRetard.reduce((s, x) => s + x.taches, 0), dossiers: k.tachesRetard },
      { cle: 'progress', taux: [{ devise: null, taux: ratio(k.verifiees, k.applicables) }], aPart: { verifiees: k.verifiees, applicables: k.applicables }, dossiers: [] },
    ],
  };
}
