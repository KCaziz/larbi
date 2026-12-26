import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { IMPORT_CIRCUITS, TRADE_AXES } from '../constants/tradePro.js';
import { billBalance, callExcess, callable, coverMargin, coverRelease, coverageGap, guaranteeAmount, guaranteeResidual, lcAvailable, lcCeiling, lcOverrun, presentationLimit } from '../utils/tradeCalc.js';
import { applyMove, checkProof, qualifiedOperation } from './tradeFile.service.js';
import { contractOf } from './tradeMoney.service.js';
import { openIncident, syncCommitClocks } from './tradeClose.service.js';

/**
 * plan.txt lot L2 (2026-12-24): the commitments of the international-trade file (cahier, parts CDI, CDE, DOC, RDI, RDE,
 * GSE, GRE, GTY, GAP). The application never issues anything: a credit, a collection or a guarantee is ISSUED when the
 * company records the bank's reference and its proof (a draft is not a commitment, T-056).
 *   - documentary credits (CDI, CDE) and collections (RDI, RDE): the mode, the ceiling with its tolerance (CAL lcCeiling),
 *     the confirmation apart from the notification (T-057, T-065), the amendments in versions — only the ACTIVE version is
 *     used for a presentation, the refused ones stay in the history (T-058, DOC-F010);
 *   - the presentations: the deadline is the earlier of shipment plus the presentation period and the expiry (CAL
 *     presentationLimit); the bank decides (compliant, discrepant, refused) — a reserve is never lifted by the company
 *     alone (T-060); the drawings never exceed the ceiling (lcOverrun);
 *   - the bills of a D/A collection or an acceptance credit: accepted is not paid (T-061, T-078); paid, unpaid or protested
 *     on the bank's advice;
 *   - the covers (cash margin, deposit, pledge): blocked is neither a fee nor a payment (T-054); released only on the
 *     extinction of what they cover, no call pending, and the bank's confirmation (coverRelease, T-062, T-099);
 *   - the guarantees issued and received: acts (issue, amend, reduce, extend, release), calls and their decision; the
 *     exposure stays while a call is pending (T-098); a counter-guarantee is compared with the local one, never added to it
 *     (T-095, coverageGap).
 */
const userOf = (ctx) => ctx.member?.userId ?? null;
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const dayOf = (text) => (text ? new Date(`${text}T00:00:00.000Z`) : null);
const DAY = 86_400_000;
const dayNumber = (d) => Math.floor(new Date(d).getTime() / DAY);
export const LC_CIRCUITS = ['CDI', 'CDE'];
export const COLLECTION_CIRCUITS = ['RDI', 'RDE'];
export const LC_MODES = ['sight', 'deferred', 'acceptance', 'negotiation'];
export const COLLECTION_MODES = ['dp', 'da'];
export const BILL_MODES = ['deferred', 'acceptance', 'da'];
export const DEFAULT_PRESENTATION_DAYS = 21; // UCP 600 art. 14 c, when the credit states no period.
const ENDED_INSTRUMENT = ['settled', 'expired', 'cancelled'];
const ENDED_GUARANTEE = ['released', 'expired', 'cancelled'];

const needRef = (body, what = 'reference') => {
  if (!body.externalRef) throw new HttpError(422, `A decision received states its ${what}`, { reason: 'externalRefRequired' });
  if (!body.docId) throw new HttpError(422, 'A decision received comes with its proof', { reason: 'proofRequired' });
};

/** Moves an axis of the file when the move is allowed from where it stands; otherwise leaves it (several commitments share it). */
async function follow(tx, ctx, operation, axis, to, extra = {}) {
  const row = await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId: operation.id, axis } } });
  if (!row || row.state === 'not_applicable' || !(TRADE_AXES[axis].next[row.state] ?? []).includes(to)) return;
  await applyMove(tx, ctx, operation, { axis, to, externalRef: extra.externalRef ?? null, proofDocId: extra.docId ?? null, reason: extra.reason ?? null });
}

async function domiciliated(tx, operation) {
  const row = await tx.finTradeAxisState.findUnique({ where: { operationId_axis: { operationId: operation.id, axis: 'domiciliation' } } });
  return ['visaed', 'dispensed'].includes(row?.state);
}

// ---- views -----------------------------------------------------------------------------------------------------------

// A presentation the bank accepted: compliant, or discrepant with every reserve lifted or accepted.
const usable = (p) => p.decision === 'compliant' || (p.decision === 'discrepant' && (p.reserves ?? []).length > 0 && p.reserves.every((r) => ['lifted', 'accepted'].includes(r.status)));

export function instrumentFigures(i) {
  const ceiling = lcCeiling(i.amount, i.tolerancePct ?? 0);
  const drawn = (i.presentations ?? []).filter(usable).reduce((s, p) => s + p.amount, 0);
  return { plafond: Math.round(ceiling), utilise: drawn, disponible: Math.round(lcAvailable(ceiling, drawn)), depassement: Math.round(lcOverrun(ceiling, drawn)) };
}

const instrumentView = (i) => ({
  id: i.id, type: i.type, mode: i.mode, banque: i.bank, reference: i.externalRef, montant: i.amount, devise: i.currency, tolerance: i.tolerancePct, partiel: i.partialAllowed,
  confirme: i.confirmed, confirmation: i.confirmationRef, derniereExpedition: iso(i.latestShipment), expiration: iso(i.expiresAt), delaiPresentation: i.presentationDays, statut: i.status, version: i.version, preuve: i.proofDocId,
  // RDE-F001 (T-082): a payment on term (D/A) without a credit insurance stated is to be examined, never blocked here.
  instructionsRefus: i.refusalInstructions ?? null, assurance: i.insuranceRef ?? null, sansAssurance: i.type === 'collection' && i.mode === 'da' && !i.insuranceRef,
  ...instrumentFigures(i),
  versions: (i.versions ?? []).map((v) => ({ id: v.id, version: v.version, changements: v.changes, reference: v.externalRef, statut: v.status, decideLe: v.decidedAt })),
  presentations: (i.presentations ?? []).map((p) => ({
    id: p.id, version: p.instrumentVersion, expedieLe: iso(p.shippedAt), presenteLe: iso(p.presentedAt), limite: iso(p.deadlineAt), tardive: p.late, montant: p.amount, documents: p.documents,
    decision: p.decision, reference: p.decisionRef, decideLe: p.decisionAt, retenue: usable(p),
    reserves: (p.reserves ?? []).map((r) => ({ id: r.id, libelle: r.label, statut: r.status, reference: r.decisionRef, decideLe: r.decidedAt })),
  })),
  effets: (i.bills ?? []).map((b) => ({ id: b.id, montant: b.amount, devise: b.currency, accepteLe: iso(b.acceptedAt), echeance: iso(b.dueAt), acceptation: b.acceptanceRef, aval: b.avalRef, statut: b.status, sort: b.statusRef, reste: b.status === 'paid' ? 0 : billBalance(b.amount, 0) })),
});

export function guaranteeFigures(g) {
  const reductions = (g.acts ?? []).filter((a) => a.kind === 'reduce').reduce((s, a) => s + (a.amountDelta ?? 0), 0);
  const paid = (g.calls ?? []).filter((c) => c.decision === 'paid').reduce((s, c) => s + c.amount, 0);
  const pending = (g.calls ?? []).filter((c) => c.decision === 'pending').reduce((s, c) => s + c.amount, 0);
  return { encours: Math.round(guaranteeResidual(g.amount, reductions, paid)), appelable: Math.round(callable(g.amount, reductions, paid, pending)), appelsEnCours: pending };
}

// GAP-F002 (T-110): a call presented elsewhere than the place the act prescribes is not compliant.
const placeKey = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const offPlace = (g, c) => Boolean(g.presentationPlace && c.place && placeKey(g.presentationPlace) !== placeKey(c.place));

const guaranteeView = (g) => ({
  id: g.id, sens: g.direction, type: g.type, beneficiaire: g.beneficiary, banque: g.bank, reference: g.externalRef, montant: g.amount, devise: g.currency, pourcentage: g.contractPct,
  emiseLe: iso(g.issuedAt), expiration: iso(g.expiresAt), limiteAppel: iso(g.claimDeadline), regles: g.rules, contreGarantieDe: g.counterOfId, statut: g.status, ...guaranteeFigures(g),
  indirecte: g.indirect, lieuPresentation: g.presentationPlace ?? null,
  actes: (g.acts ?? []).map((a) => ({ id: a.id, nature: a.kind, montant: a.amountDelta, nouvelleExpiration: iso(a.newExpiry), reference: a.externalRef, le: iso(a.at) })),
  appels: (g.calls ?? []).map((c) => ({ id: c.id, recuLe: iso(c.receivedAt), montant: c.amount, prorogerOuPayer: c.extendOrPay, lieu: c.place ?? null, horsLieu: offPlace(g, c), decision: c.decision, reference: c.decisionRef, decideLe: c.decidedAt, excedent: c.excess ?? 0 })),
});

const securityView = (s) => ({ id: s.id, nature: s.kind, taux: s.rate, baseDa: s.baseDa, montantDa: s.amountDa, reference: s.externalRef, bloqueLe: iso(s.blockedAt), credit: s.instrumentId, garantie: s.guaranteeId, libereLe: s.releasedAt, mainlevee: s.releaseRef });

// GRE-F003, T-095: a local guarantee backed by a counter-guarantee — the gap of amount and the margin of the expiries.
function concordances(guarantees) {
  return guarantees.filter((g) => g.counterOfId).map((counter) => {
    const local = guarantees.find((g) => g.id === counter.counterOfId);
    if (!local) return null;
    const gap = coverageGap(local.amount, counter.amount);
    const margin = local.expiresAt && counter.expiresAt ? dayNumber(counter.expiresAt) - dayNumber(local.expiresAt) : null;
    return { locale: local.id, contreGarantie: counter.id, ecartMontant: gap, margeJours: margin, aExaminer: gap > 0 || local.currency !== counter.currency || margin == null || margin < 0 };
  }).filter(Boolean);
}

export async function commitView(prisma, ctx, operation) {
  const [instruments, guarantees, securities] = await Promise.all([
    prisma.finTradeInstrument.findMany({ where: { operationId: operation.id }, include: { versions: { orderBy: { version: 'asc' } }, presentations: { include: { reserves: true }, orderBy: { presentedAt: 'asc' } }, bills: { orderBy: { dueAt: 'asc' } } }, orderBy: { createdAt: 'asc' } }),
    prisma.finTradeGuarantee.findMany({ where: { operationId: operation.id }, include: { acts: { orderBy: { at: 'asc' } }, calls: { orderBy: { receivedAt: 'asc' } } }, orderBy: { createdAt: 'asc' } }),
    prisma.finTradeSecurity.findMany({ where: { operationId: operation.id }, orderBy: { blockedAt: 'asc' } }),
  ]);
  const instrumentType = LC_CIRCUITS.includes(operation.circuit) ? 'lc' : COLLECTION_CIRCUITS.includes(operation.circuit) ? 'collection' : null;
  return { instrumentType, instruments: instruments.map(instrumentView), garanties: guarantees.map(guaranteeView), couvertures: securities.map(securityView), concordances: concordances(guarantees) };
}

// ---- documentary credits and collections -----------------------------------------------------------------------------

async function instrumentOf(tx, operationId, id) {
  const row = await tx.finTradeInstrument.findFirst({ where: { id, operationId }, include: { presentations: { include: { reserves: true }, orderBy: [{ presentedAt: 'asc' }, { createdAt: 'asc' }] }, versions: { orderBy: { version: 'asc' } }, bills: { orderBy: { dueAt: 'asc' } } } });
  if (!row) throw new HttpError(404, 'Credit or collection not found', { reason: 'instrumentNotFound' });
  return row;
}

export async function addInstrument(prisma, ctx, operationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const type = LC_CIRCUITS.includes(operation.circuit) ? 'lc' : COLLECTION_CIRCUITS.includes(operation.circuit) ? 'collection' : null;
  if (!type) throw new HttpError(409, 'This circuit has no documentary credit or collection', { reason: 'instrumentNotForCircuit' });
  if (!(type === 'lc' ? LC_MODES : COLLECTION_MODES).includes(body.mode)) throw new HttpError(422, 'This mode does not fit the instrument', { reason: 'modeNotForType' });
  const contract = await contractOf(prisma, operationId);
  if (body.currency !== contract.currency) throw new HttpError(422, 'The instrument is in the currency of the contract', { reason: 'currencyMismatch' });
  if (type === 'collection' && body.tolerancePct) throw new HttpError(422, 'A collection has no tolerance', { reason: 'toleranceNotForCollection' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeInstrument.create({ data: {
      operationId, type, mode: body.mode, bank: body.bank, amount: body.amount, currency: body.currency, tolerancePct: type === 'lc' ? body.tolerancePct ?? 0 : 0, partialAllowed: Boolean(body.partialAllowed),
      latestShipment: dayOf(body.latestShipment), expiresAt: dayOf(body.expiresAt), presentationDays: body.presentationDays ?? null, createdById: userOf(ctx),
      refusalInstructions: body.refusalInstructions ?? null, insuranceRef: body.insuranceRef ?? null,
    } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.instrumentCreated', objectType: 'operation', objectId: operationId, details: { instrumentId: row.id, type } });
    return instrumentView(row);
  });
}

/** CDI-F001 / RDI-F001: an import asks its bank once the file is domiciliated; an export records the request it awaits. */
export async function requestInstrument(prisma, ctx, operationId, id) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (row.status !== 'draft') throw new HttpError(409, 'Only a draft is requested', { reason: 'instrumentNotDraft' });
  // RDI-F003 (T-075), RDE-F004 (T-085): a collection goes with its instructions in case of refusal (protest, goods, costs),
  // received from the bank on an import, given to it on an export.
  if (row.type === 'collection' && !row.refusalInstructions) throw new HttpError(422, 'A collection states its instructions in case of refusal', { reason: 'instructionsRequired' });
  return prisma.$transaction(async (tx) => {
    if (IMPORT_CIRCUITS.includes(operation.circuit) && !(await domiciliated(tx, operation))) throw new HttpError(409, 'No request before the domiciliation is stamped or dispensed', { reason: 'domiciliationRequired' });
    await tx.finTradeInstrument.update({ where: { id }, data: { status: 'requested' } });
    await follow(tx, ctx, operation, 'instrument', 'requested');
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.instrumentRequested', objectType: 'operation', objectId: operationId, details: { instrumentId: id } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

/** CDI-F004 / CDE-F003: issued (or notified, for an export) on the bank's reference — an MT700 when there is one. */
export async function issueInstrument(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (row.status !== 'requested') throw new HttpError(409, 'Only a requested instrument is issued', { reason: 'instrumentNotRequested' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeInstrument.update({ where: { id }, data: { status: 'issued', externalRef: body.externalRef, proofDocId: body.docId, expiresAt: dayOf(body.expiresAt) ?? row.expiresAt, latestShipment: dayOf(body.latestShipment) ?? row.latestShipment } });
    await follow(tx, ctx, operation, 'instrument', 'issued', body);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.instrumentIssued', objectType: 'operation', objectId: operationId, details: { instrumentId: id, externalRef: body.externalRef } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

/** CDE-F005: a confirmation is a commitment apart, recorded only once it is explicit. */
export async function confirmInstrument(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (row.type !== 'lc') throw new HttpError(422, 'A collection is not confirmed', { reason: 'confirmationNotForCollection' });
  if (row.status !== 'issued') throw new HttpError(409, 'Only an issued credit is confirmed', { reason: 'instrumentNotIssued' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeInstrument.update({ where: { id }, data: { confirmed: true, confirmationRef: body.externalRef } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.instrumentConfirmed', objectType: 'operation', objectId: operationId, details: { instrumentId: id, externalRef: body.externalRef } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

const AMENDABLE = ['amount', 'tolerancePct', 'expiresAt', 'latestShipment', 'presentationDays', 'partialAllowed'];

/** CDI-F006: an amendment proposed (its MT707 reference); one at a time. */
export async function proposeAmendment(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (row.status !== 'issued') throw new HttpError(409, 'Only an issued instrument is amended', { reason: 'instrumentNotIssued' });
  if (row.versions.some((v) => v.status === 'proposed')) throw new HttpError(409, 'An amendment is already awaiting its answer', { reason: 'amendmentPending' });
  const changes = Object.fromEntries(Object.entries(body.changes ?? {}).filter(([k]) => AMENDABLE.includes(k)));
  if (Object.keys(changes).length === 0) throw new HttpError(422, 'The amendment states what it changes', { reason: 'amendmentEmpty' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const next = Math.max(row.version, ...row.versions.map((v) => v.version)) + 1;
    await tx.finTradeInstrumentVersion.create({ data: { instrumentId: id, version: next, changes, externalRef: body.externalRef ?? null, docId: body.docId ?? null, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.amendmentProposed', objectType: 'operation', objectId: operationId, details: { instrumentId: id, version: next } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

/** The answer to an amendment (the beneficiary's acceptance or refusal): accepted, it becomes the active version. */
export async function decideAmendment(prisma, ctx, operationId, versionId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const version = await prisma.finTradeInstrumentVersion.findFirst({ where: { id: versionId, instrument: { operationId } } });
  if (!version) throw new HttpError(404, 'Amendment not found', { reason: 'amendmentNotFound' });
  if (version.status !== 'proposed') throw new HttpError(409, 'This amendment is already answered', { reason: 'amendmentDecided' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeInstrumentVersion.update({ where: { id: versionId }, data: { status: body.decision, decidedAt: new Date(), externalRef: version.externalRef ?? body.externalRef, docId: body.docId } });
    if (body.decision === 'accepted') {
      const c = version.changes ?? {};
      const data = { version: version.version };
      for (const k of AMENDABLE) if (k in c) data[k] = ['expiresAt', 'latestShipment'].includes(k) ? dayOf(c[k]) : c[k];
      await tx.finTradeInstrument.update({ where: { id: version.instrumentId }, data });
      await follow(tx, ctx, operation, 'instrument', 'amended', body);
    }
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.amendmentDecided', objectType: 'operation', objectId: operationId, details: { versionId, decision: body.decision } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, version.instrumentId));
  });
}

/** CDI-F007 / CDE-F007: the documents presented, on the active version, against the deadline and the ceiling. */
export async function addPresentation(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (row.status !== 'issued' && row.status !== 'used') throw new HttpError(409, 'Documents are presented under an issued instrument', { reason: 'instrumentNotIssued' });
  const live = row.presentations.filter((p) => p.decision !== 'refused');
  if (!row.partialAllowed && live.length > 0) throw new HttpError(409, 'Partial drawings are not allowed', { reason: 'partialNotAllowed' });
  const figures = instrumentFigures(row);
  const pendingAmount = live.filter((p) => p.decision === 'pending').reduce((s, p) => s + p.amount, 0);
  if (row.type === 'lc' && body.amount > figures.disponible - pendingAmount) throw new HttpError(409, 'The drawing exceeds what remains on the credit', { reason: 'overDrawn', disponible: Math.max(0, figures.disponible - pendingAmount) });
  let deadline = null;
  if (row.type === 'lc') {
    const period = row.presentationDays ?? DEFAULT_PRESENTATION_DAYS;
    const expiry = row.expiresAt ? dayNumber(row.expiresAt) : Infinity;
    const limit = body.shippedAt ? presentationLimit(dayNumber(dayOf(body.shippedAt)), period, expiry) : expiry;
    deadline = Number.isFinite(limit) ? new Date(limit * DAY) : null;
  }
  const presentedAt = dayOf(body.presentedAt);
  const late = Boolean(deadline && presentedAt > deadline);
  return prisma.$transaction(async (tx) => {
    const p = await tx.finTradePresentation.create({ data: { instrumentId: id, instrumentVersion: row.version, shippedAt: dayOf(body.shippedAt), presentedAt, deadlineAt: deadline, late, amount: body.amount, documents: body.documents ?? [], createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.documentsPresented', objectType: 'operation', objectId: operationId, details: { instrumentId: id, presentationId: p.id, late } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

/** CDI-F008: the bank's examination — compliant, discrepant (with its reserves), or refused. */
export async function decidePresentation(prisma, ctx, operationId, presentationId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const p = await prisma.finTradePresentation.findFirst({ where: { id: presentationId, instrument: { operationId } }, include: { instrument: true } });
  if (!p) throw new HttpError(404, 'Presentation not found', { reason: 'presentationNotFound' });
  if (p.decision !== 'pending') throw new HttpError(409, 'This presentation is already examined', { reason: 'presentationDecided' });
  needRef(body);
  if (body.decision === 'discrepant' && !(body.reserves ?? []).length) throw new HttpError(422, 'A discrepancy states its reserves', { reason: 'reservesRequired' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradePresentation.update({ where: { id: presentationId }, data: { decision: body.decision, decisionRef: body.externalRef, decisionDocId: body.docId, decisionAt: new Date() } });
    if (body.decision === 'discrepant') {
      await tx.finTradeReserve.createMany({ data: body.reserves.map((label) => ({ presentationId, label })) });
      await openIncident(tx, operationId, 'lc_reserves', `presentation:${presentationId}`, { actorId: userOf(ctx), businessId: ctx.business.id, description: body.reserves.join(' ; ').slice(0, 300) }); // INC-F005
    }
    if (body.decision === 'compliant') await markUsed(tx, ctx, operation, p.instrument, body);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.presentationDecided', objectType: 'operation', objectId: operationId, details: { presentationId, decision: body.decision, externalRef: body.externalRef } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, p.instrumentId));
  });
}

async function markUsed(tx, ctx, operation, instrument, body) {
  if (instrument.status === 'issued') await tx.finTradeInstrument.update({ where: { id: instrument.id }, data: { status: 'used' } });
  await follow(tx, ctx, operation, 'instrument', 'used', body);
}

/** A reserve is lifted, accepted or refused by the bank, on its reference and proof — never by the company alone. */
export async function decideReserve(prisma, ctx, operationId, reserveId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const r = await prisma.finTradeReserve.findFirst({ where: { id: reserveId, presentation: { instrument: { operationId } } }, include: { presentation: { include: { instrument: true } } } });
  if (!r) throw new HttpError(404, 'Reserve not found', { reason: 'reserveNotFound' });
  if (r.status !== 'open') throw new HttpError(409, 'This reserve is already decided', { reason: 'reserveDecided' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeReserve.update({ where: { id: reserveId }, data: { status: body.decision, decisionRef: body.externalRef, decisionDocId: body.docId, decidedAt: new Date() } });
    const all = await tx.finTradeReserve.findMany({ where: { presentationId: r.presentationId } });
    if (all.every((x) => ['lifted', 'accepted'].includes(x.status))) await markUsed(tx, ctx, operation, r.presentation.instrument, body);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.reserveDecided', objectType: 'operation', objectId: operationId, details: { reserveId, decision: body.decision } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, r.presentation.instrumentId));
  });
}

/** RDI-F006 / CDI-F009: a bill accepted (D/A, acceptance or deferred credit) — a commitment with its due date, not a payment. */
export async function addBill(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  if (!BILL_MODES.includes(row.mode)) throw new HttpError(422, 'This mode has no bill', { reason: 'billNotForMode' });
  if (!['issued', 'used'].includes(row.status)) throw new HttpError(409, 'A bill is accepted under an issued instrument', { reason: 'instrumentNotIssued' });
  if (body.currency !== row.currency) throw new HttpError(422, 'The bill is in the currency of the instrument', { reason: 'currencyMismatch' });
  if (body.dueAt < body.acceptedAt) throw new HttpError(422, 'A bill falls due after its acceptance', { reason: 'dueBeforeAcceptance' });
  if (!body.docId) throw new HttpError(422, 'The accepted bill is attached', { reason: 'proofRequired' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const bill = await tx.finTradeBill.create({ data: { instrumentId: id, amount: body.amount, currency: body.currency, acceptedAt: dayOf(body.acceptedAt), dueAt: dayOf(body.dueAt), acceptanceRef: body.acceptanceRef, avalRef: body.avalRef ?? null, docId: body.docId, createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.billAccepted', objectType: 'operation', objectId: operationId, details: { instrumentId: id, billId: bill.id, dueAt: body.dueAt } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

/** RDI-F008 / RDE-F006: the bank's advice of fate — paid, unpaid, protested. */
export async function settleBill(prisma, ctx, operationId, billId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const bill = await prisma.finTradeBill.findFirst({ where: { id: billId, instrument: { operationId } } });
  if (!bill) throw new HttpError(404, 'Bill not found', { reason: 'billNotFound' });
  if (bill.status === 'paid') throw new HttpError(409, 'This bill is paid', { reason: 'billPaid' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeBill.update({ where: { id: billId }, data: { status: body.status, statusRef: body.externalRef, statusDocId: body.docId } });
    if (body.status !== 'paid') await openIncident(tx, operationId, 'collection_unpaid', `bill:${billId}`, { actorId: userOf(ctx), businessId: ctx.business.id }); // INC-F006
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.billFate', objectType: 'operation', objectId: operationId, details: { billId, status: body.status } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, bill.instrumentId));
  });
}

/** The end of an instrument: settled (used, on the payment advice), expired or cancelled — each on the bank's reference. */
export async function closeInstrument(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await instrumentOf(prisma, operationId, id);
  // A collection has no examination of its own: it is settled on the payment advice once issued.
  const allowed = { settled: row.type === 'collection' ? ['issued', 'used'] : ['used'], expired: ['issued', 'used'], cancelled: ['draft', 'requested', 'issued'] }[body.to] ?? [];
  if (!allowed.includes(row.status)) throw new HttpError(409, 'This move is not allowed', { reason: 'transitionNotAllowed', from: row.status });
  if (row.status !== 'draft') needRef(body);
  if (body.to === 'settled' && row.bills.some((b) => b.status !== 'paid')) throw new HttpError(409, 'A bill is still to be paid', { reason: 'billOpen' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeInstrument.update({ where: { id }, data: { status: body.to } });
    if (body.to === 'settled') await follow(tx, ctx, operation, 'instrument', 'used', body);
    await follow(tx, ctx, operation, 'instrument', body.to, { ...body, reason: body.reason ?? (body.to === 'cancelled' ? body.externalRef ?? 'draft' : null) });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.instrumentClosed', objectType: 'operation', objectId: operationId, details: { instrumentId: id, to: body.to } });
    await syncCommitClocks(tx, ctx, operationId);
    return instrumentView(await instrumentOf(tx, operationId, id));
  });
}

// ---- covers ----------------------------------------------------------------------------------------------------------

/** CDI-F002 / GSE-F002: a cover blocked by the bank — neither a fee nor a payment to the supplier (T-054). */
export async function addSecurity(prisma, ctx, operationId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  if (Boolean(body.instrumentId) === Boolean(body.guaranteeId)) throw new HttpError(422, 'A cover backs one credit or one guarantee', { reason: 'securityTarget' });
  if (body.instrumentId && !(await prisma.finTradeInstrument.count({ where: { id: body.instrumentId, operationId } }))) throw new HttpError(422, 'Unknown credit', { reason: 'instrumentNotFound' });
  if (body.guaranteeId && !(await prisma.finTradeGuarantee.count({ where: { id: body.guaranteeId, operationId } }))) throw new HttpError(422, 'Unknown guarantee', { reason: 'guaranteeNotFound' });
  const amountDa = body.amountDa ?? (body.baseDa != null && body.rate != null ? Math.round(coverMargin(body.baseDa, body.rate)) : null);
  if (!(amountDa > 0)) throw new HttpError(422, 'A cover states its amount, or its base and rate', { reason: 'amountRequired' });
  needRef(body);
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeSecurity.create({ data: { operationId, instrumentId: body.instrumentId ?? null, guaranteeId: body.guaranteeId ?? null, kind: body.kind, rate: body.rate ?? null, baseDa: body.baseDa ?? null, amountDa, externalRef: body.externalRef, docId: body.docId, blockedAt: dayOf(body.blockedAt), createdById: userOf(ctx) } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.coverBlocked', objectType: 'operation', objectId: operationId, details: { securityId: row.id, amountDa } });
    return securityView(row);
  });
}

/** Released on the extinction of what it covers, no call pending, and the bank's confirmation (coverRelease). */
export async function releaseSecurity(prisma, ctx, operationId, id, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const row = await prisma.finTradeSecurity.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Cover not found', { reason: 'securityNotFound' });
  if (row.releasedAt) throw new HttpError(409, 'This cover is already released', { reason: 'securityReleased' });
  let extinct = false;
  let pending = false;
  if (row.instrumentId) extinct = ENDED_INSTRUMENT.includes((await prisma.finTradeInstrument.findUnique({ where: { id: row.instrumentId } }))?.status);
  if (row.guaranteeId) {
    const g = await prisma.finTradeGuarantee.findUnique({ where: { id: row.guaranteeId }, include: { calls: true } });
    extinct = ENDED_GUARANTEE.includes(g?.status);
    pending = (g?.calls ?? []).some((c) => c.decision === 'pending');
  }
  if (coverRelease(extinct, pending, Boolean(body.externalRef && body.docId)) !== 'release') {
    throw new HttpError(409, 'The cover stays blocked', { reason: pending ? 'callPending' : !extinct ? 'commitmentNotExtinct' : 'externalRefRequired' });
  }
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finTradeSecurity.update({ where: { id }, data: { releasedAt: new Date(), releaseRef: body.externalRef, releaseDocId: body.docId } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.coverReleased', objectType: 'operation', objectId: operationId, details: { securityId: id } });
    return securityView(updated);
  });
}

// ---- guarantees ------------------------------------------------------------------------------------------------------

async function guaranteeOf(tx, operationId, id) {
  const row = await tx.finTradeGuarantee.findFirst({ where: { id, operationId }, include: { acts: { orderBy: { at: 'asc' } }, calls: { orderBy: [{ receivedAt: 'asc' }, { createdAt: 'asc' }] } } });
  if (!row) throw new HttpError(404, 'Guarantee not found', { reason: 'guaranteeNotFound' });
  return row;
}

/** GSE-F001 / GRE-F001: a guarantee tied to the contract — its type, direction, beneficiary, amount (or share of the contract). */
export async function addGuarantee(prisma, ctx, operationId, body) {
  await qualifiedOperation(prisma, ctx, operationId);
  const contract = await contractOf(prisma, operationId);
  const amount = body.amount ?? (body.contractPct != null ? Math.round(guaranteeAmount(contract.amount, body.contractPct)) : null);
  if (!(amount > 0)) throw new HttpError(422, 'A guarantee states its amount or its share of the contract', { reason: 'amountRequired' });
  if (body.expiresAt && body.claimDeadline && body.claimDeadline < body.expiresAt) throw new HttpError(422, 'Claims are received until the expiry at least', { reason: 'claimBeforeExpiry' });
  if (body.counterOfId) {
    const local = await prisma.finTradeGuarantee.findFirst({ where: { id: body.counterOfId, operationId } });
    if (!local) throw new HttpError(422, 'The guarantee it backs is not in this file', { reason: 'guaranteeNotFound' });
    if (body.type !== 'counter') throw new HttpError(422, 'A guarantee backing another one is a counter-guarantee', { reason: 'counterType' });
  }
  return prisma.$transaction(async (tx) => {
    const row = await tx.finTradeGuarantee.create({ data: {
      operationId, direction: body.direction, type: body.type, beneficiary: body.beneficiary, bank: body.bank, amount, currency: body.currency ?? contract.currency, contractPct: body.contractPct ?? null,
      expiresAt: dayOf(body.expiresAt), claimDeadline: dayOf(body.claimDeadline), rules: body.rules ?? 'local', counterOfId: body.counterOfId ?? null, createdById: userOf(ctx),
      indirect: body.type !== 'counter' && Boolean(body.indirect), presentationPlace: body.presentationPlace ?? null,
    } });
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.guaranteeCreated', objectType: 'operation', objectId: operationId, details: { guaranteeId: row.id, type: row.type, direction: row.direction } });
    await syncCommitClocks(tx, ctx, operationId);
    return guaranteeView(await guaranteeOf(tx, operationId, row.id));
  });
}

export async function requestGuarantee(prisma, ctx, operationId, id) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await guaranteeOf(prisma, operationId, id);
  if (row.status !== 'draft') throw new HttpError(409, 'Only a draft is requested', { reason: 'guaranteeNotDraft' });
  return prisma.$transaction(async (tx) => {
    await tx.finTradeGuarantee.update({ where: { id }, data: { status: 'requested' } });
    if (row.type !== 'counter') await follow(tx, ctx, operation, 'guarantee', 'requested');
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.guaranteeRequested', objectType: 'operation', objectId: operationId, details: { guaranteeId: id } });
    await syncCommitClocks(tx, ctx, operationId);
    return guaranteeView(await guaranteeOf(tx, operationId, id));
  });
}

/**
 * The acts of a guarantee, each on the bank's reference and its proof: issue (an MT760 when there is one), amend, reduce,
 * extend, release. No release while a call is pending; no reduction below zero.
 */
export async function addGuaranteeAct(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await guaranteeOf(prisma, operationId, id);
  needRef(body);
  const kind = body.kind;
  if (kind === 'issue' ? row.status !== 'requested' : !['issued', 'called'].includes(row.status)) throw new HttpError(409, 'This act does not fit the guarantee where it stands', { reason: 'transitionNotAllowed', from: row.status });
  const figures = guaranteeFigures(row);
  if (kind === 'reduce' && !(body.amountDelta > 0 && body.amountDelta <= figures.appelable)) throw new HttpError(422, 'A reduction stays within what may still be called', { reason: 'reductionTooLarge', appelable: figures.appelable });
  if (kind === 'extend' && !(body.newExpiry && (!row.expiresAt || dayOf(body.newExpiry) > row.expiresAt))) throw new HttpError(422, 'An extension moves the expiry later', { reason: 'extensionNotLater' });
  if (kind === 'release' && figures.appelsEnCours > 0) throw new HttpError(409, 'A call is pending', { reason: 'callPending' });
  // GRE-F005 (T-104): an indirect guarantee is issued locally only once its counter-guarantee is issued; GRE-F009 (T-108):
  // it is released only once every counter-guarantee is discharged too — two proofs, never one side alone.
  if (row.indirect && ['issue', 'release'].includes(kind)) {
    const counters = await prisma.finTradeGuarantee.findMany({ where: { operationId, counterOfId: id }, select: { status: true } });
    if (kind === 'issue' && !counters.some((x) => ['issued', 'called'].includes(x.status))) throw new HttpError(409, 'An indirect guarantee is issued once its counter-guarantee is issued', { reason: 'counterRequired' });
    if (kind === 'release' && !(counters.length && counters.every((x) => x.status === 'released'))) throw new HttpError(409, 'An indirect guarantee is released once its counter-guarantee is discharged', { reason: 'counterNotReleased' });
  }
  await checkProof(prisma, ctx, body.docId);
  const at = dayOf(body.at ?? new Date().toISOString().slice(0, 10));
  return prisma.$transaction(async (tx) => {
    await tx.finTradeGuaranteeAct.create({ data: { guaranteeId: id, kind, amountDelta: body.amountDelta ?? null, newExpiry: dayOf(body.newExpiry), externalRef: body.externalRef, docId: body.docId, at, createdById: userOf(ctx) } });
    const data = {};
    if (kind === 'issue') Object.assign(data, { status: 'issued', externalRef: body.externalRef, issuedAt: at });
    if (kind === 'extend') data.expiresAt = dayOf(body.newExpiry);
    if (kind === 'release') data.status = 'released';
    if (Object.keys(data).length) await tx.finTradeGuarantee.update({ where: { id }, data });
    const axisTo = { issue: 'issued', reduce: 'reduced', extend: 'extended', release: 'released' }[kind];
    if (axisTo && row.type !== 'counter') await follow(tx, ctx, operation, 'guarantee', axisTo, body);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.guaranteeAct', objectType: 'operation', objectId: operationId, details: { guaranteeId: id, kind, externalRef: body.externalRef } });
    await syncCommitClocks(tx, ctx, operationId);
    return guaranteeView(await guaranteeOf(tx, operationId, id));
  });
}

/** GSE-F008 / GAP: a call received (or presented, for a guarantee received); the exposure stays until it is decided. */
export async function addCall(prisma, ctx, operationId, id, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const row = await guaranteeOf(prisma, operationId, id);
  if (!['issued', 'called'].includes(row.status)) throw new HttpError(409, 'Only an issued guarantee is called', { reason: 'guaranteeNotIssued' });
  const deadline = row.claimDeadline ?? row.expiresAt;
  if (deadline && dayOf(body.receivedAt) > deadline) throw new HttpError(409, 'The call arrives after the deadline for claims', { reason: 'callTooLate' });
  if (!body.docId) throw new HttpError(422, 'The call is attached', { reason: 'proofRequired' });
  if (row.presentationPlace && !body.place) throw new HttpError(422, 'The act prescribes a place of presentation: state where the call was presented', { reason: 'placeRequired' });
  await checkProof(prisma, ctx, body.docId);
  const figures = guaranteeFigures(row);
  return prisma.$transaction(async (tx) => {
    const created = await tx.finTradeGuaranteeCall.create({ data: { guaranteeId: id, receivedAt: dayOf(body.receivedAt), amount: body.amount, extendOrPay: Boolean(body.extendOrPay), place: body.place ?? null, docId: body.docId, createdById: userOf(ctx) } });
    await tx.finTradeGuarantee.update({ where: { id }, data: { status: 'called' } });
    await openIncident(tx, operationId, 'guarantee_called', `call:${created.id}`, { actorId: userOf(ctx), businessId: ctx.business.id, dueAt: created.receivedAt }); // INC-F010
    if (row.type !== 'counter') await follow(tx, ctx, operation, 'guarantee', 'called');
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.guaranteeCalled', objectType: 'operation', objectId: operationId, details: { guaranteeId: id, amount: body.amount, excess: callExcess(body.amount, figures.appelable) } });
    await syncCommitClocks(tx, ctx, operationId);
    const view = guaranteeView(await guaranteeOf(tx, operationId, id));
    return { ...view, excedentAppel: Math.round(callExcess(body.amount, figures.appelable)) };
  });
}

/** The bank's decision on a call: paid (within what may be called), extended (the new expiry), or rejected. */
export async function decideCall(prisma, ctx, operationId, callId, body) {
  const operation = await qualifiedOperation(prisma, ctx, operationId);
  const call = await prisma.finTradeGuaranteeCall.findFirst({ where: { id: callId, guarantee: { operationId } }, include: { guarantee: { include: { acts: true, calls: true } } } });
  if (!call) throw new HttpError(404, 'Call not found', { reason: 'callNotFound' });
  if (call.decision !== 'pending') throw new HttpError(409, 'This call is already decided', { reason: 'callDecided' });
  needRef(body);
  const g = call.guarantee;
  const figures = guaranteeFigures({ ...g, calls: g.calls.filter((c) => c.id !== callId) });
  if (body.decision === 'paid' && call.amount > figures.appelable) throw new HttpError(409, 'More is paid than may be called', { reason: 'callExcess', appelable: figures.appelable });
  if (body.decision === 'paid' && offPlace(g, call)) throw new HttpError(409, 'A call presented elsewhere than the prescribed place is not paid', { reason: 'callOffPlace' });
  if (body.decision === 'extended' && !(body.newExpiry && (!g.expiresAt || dayOf(body.newExpiry) > g.expiresAt))) throw new HttpError(422, 'An extension moves the expiry later', { reason: 'extensionNotLater' });
  if (body.flowId && !(await prisma.finTradeFlow.count({ where: { id: body.flowId, operationId } }))) throw new HttpError(422, 'Unknown flow', { reason: 'flowNotFound' });
  await checkProof(prisma, ctx, body.docId);
  return prisma.$transaction(async (tx) => {
    await tx.finTradeGuaranteeCall.update({ where: { id: callId }, data: { decision: body.decision, decisionRef: body.externalRef, decisionDocId: body.docId, decidedAt: new Date(), flowId: body.flowId ?? null } });
    const stillPending = await tx.finTradeGuaranteeCall.count({ where: { guaranteeId: g.id, decision: 'pending' } });
    const data = {};
    if (!stillPending) data.status = 'issued';
    if (body.decision === 'extended') {
      data.expiresAt = dayOf(body.newExpiry);
      await tx.finTradeGuaranteeAct.create({ data: { guaranteeId: g.id, kind: 'extend', newExpiry: dayOf(body.newExpiry), externalRef: body.externalRef, docId: body.docId, at: dayOf(new Date().toISOString().slice(0, 10)), createdById: userOf(ctx) } });
    }
    if (Object.keys(data).length) await tx.finTradeGuarantee.update({ where: { id: g.id }, data });
    if (g.type !== 'counter') await follow(tx, ctx, operation, 'guarantee', { paid: 'paid', extended: 'extended', rejected: 'issued' }[body.decision], body);
    await journal(tx, { businessId: ctx.business.id, actorId: userOf(ctx), action: 'trade.callDecided', objectType: 'operation', objectId: operationId, details: { callId, decision: body.decision } });
    await syncCommitClocks(tx, ctx, operationId);
    return guaranteeView(await guaranteeOf(tx, operationId, g.id));
  });
}
