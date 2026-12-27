import { operationKindsFor } from '../constants/finTrade.js';
import { createHash, randomBytes } from 'node:crypto';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

/**
 * test.txt F3 (2026-12-22) — light functions for the carriers and the insurers (23_PARTENAIRES): no space of their own.
 *  - F3a a forwarder or a carrier (PRT-025, DRT-033) invited on ONE operation, through a link (no account): it adds milestones and
 *    proofs of delivery; it sees neither a bank account, nor a cost, nor a margin; its access ends with the shipment;
 *  - F3b the insurance policy joined to an operation (PRT-026): insurer, policy, cover, expiry, claim, file;
 *  - F3c the catalogue of the insurers' covers (PRT-008), kept by the administration with its source and date, a comparator and a
 *    request for a quote — FINCLUDIA sells no insurance.
 */

const DAY = 86_400_000;
const sha = (text) => createHash('sha256').update(text).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);
const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

async function operationOf(prisma, ctx, id) {
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id, businessId: ctx.business.id, kind: { in: operationKindsFor(ctx.business.publicKey) } } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  return operation;
}

/** A file put in the organisation's vault (like a closing proof). */
async function putInVault(tx, { businessId, docType, title, stored, sha256, actorId }) {
  const doc = await tx.finBusinessVaultDoc.create({ data: { businessId, docType, title: title.slice(0, 160), docDate: new Date(), confidential: false, version: 1, createdById: actorId } });
  await tx.media.create({ data: { ...stored, uploadedById: actorId, vaultDocId: doc.id } });
  await tx.finBusinessVaultVersion.create({ data: { docId: doc.id, version: 1, originalName: stored.originalName, sizeBytes: stored.sizeBytes, sha256, uploadedById: actorId } });
  return doc;
}
const mediaOf = async (prisma, vaultDocId) => {
  const media = vaultDocId ? await prisma.media.findUnique({ where: { vaultDocId }, select: { storageKey: true, mimeType: true, originalName: true, kind: true } }) : null;
  if (!media) throw new HttpError(404, 'Not found');
  return media;
};

// ---- F3b the insurance policy of an operation ---------------------------------------------------------------------------------

export const CLAIM_STATUSES = ['none', 'declared', 'settled', 'rejected'];
const SOON_DAYS = 30;

function insuranceView(i, operation, at = today()) {
  const left = Math.floor((new Date(`${iso(i.expiresAt)}T00:00:00Z`) - new Date(`${at}T00:00:00Z`)) / DAY);
  const warnings = [];
  if (left < 0) warnings.push('expired');
  if (operation?.plannedAt && iso(i.expiresAt) < iso(operation.plannedAt)) warnings.push('expiresBeforePlanned');
  if (i.startsAt && operation?.plannedAt && iso(i.startsAt) > iso(operation.plannedAt)) warnings.push('startsAfterPlanned');
  return {
    id: i.id,
    assureur: i.insurer,
    police: i.policyNumber,
    garantie: i.coverage,
    montantAssure: i.insuredAmount,
    devise: i.currency,
    debut: i.startsAt,
    echeance: i.expiresAt,
    joursRestants: left,
    etat: left < 0 ? 'expiree' : left <= SOON_DAYS ? 'bientot' : 'valide',
    sinistre: { statut: i.claimStatus, note: i.claimNote, montant: i.claimAmount },
    fichier: Boolean(i.vaultDocId),
    avertissements: warnings,
  };
}

function checkClaim({ claimStatus, claimNote, claimAmount }) {
  if (claimStatus && claimStatus !== 'none' && !claimNote) throw new HttpError(422, 'A claim needs its note', { reason: 'claimNoteRequired' });
  if (claimStatus === 'settled' && !(claimAmount > 0)) throw new HttpError(422, 'A settled claim needs its amount', { reason: 'claimAmountRequired' });
}

export async function listInsurances(prisma, ctx, operationId) {
  const operation = await operationOf(prisma, ctx, operationId);
  const rows = await prisma.finOperationInsurance.findMany({ where: { operationId }, orderBy: { expiresAt: 'asc' } });
  return rows.map((r) => insuranceView(r, operation));
}

export async function addInsurance(prisma, ctx, operationId, body, stored = null, sha256 = null) {
  const operation = await operationOf(prisma, ctx, operationId);
  if (operation.status === 'cancelled') throw new HttpError(409, 'The operation is cancelled', { reason: 'operationEnded' });
  if (body.startsAt && body.startsAt > body.expiresAt) throw new HttpError(422, 'The policy ends before it starts', { reason: 'datesOutOfOrder' });
  return prisma.$transaction(async (tx) => {
    const doc = stored ? await putInVault(tx, { businessId: ctx.business.id, docType: 'assurance', title: `Police ${body.policyNumber} — ${body.insurer}`, stored, sha256, actorId: ctx.member.userId }) : null;
    const row = await tx.finOperationInsurance.create({
      data: { operationId, insurer: body.insurer, policyNumber: body.policyNumber, coverage: body.coverage, insuredAmount: body.insuredAmount ?? null, currency: body.currency ?? null, startsAt: day(body.startsAt), expiresAt: day(body.expiresAt), vaultDocId: doc?.id ?? null },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'insurance.added', objectType: 'operation', objectId: operationId, details: { policy: body.policyNumber, insurer: body.insurer } });
    return insuranceView(row, operation);
  });
}

export async function updateInsurance(prisma, ctx, operationId, id, body) {
  const operation = await operationOf(prisma, ctx, operationId);
  const row = await prisma.finOperationInsurance.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Policy not found', { reason: 'insuranceNotFound' });
  const next = { claimStatus: body.claimStatus ?? row.claimStatus, claimNote: body.claimNote === undefined ? row.claimNote : body.claimNote, claimAmount: body.claimAmount === undefined ? row.claimAmount : body.claimAmount };
  checkClaim(next);
  const expires = body.expiresAt ?? iso(row.expiresAt);
  if (row.startsAt && iso(row.startsAt) > expires) throw new HttpError(422, 'The policy ends before it starts', { reason: 'datesOutOfOrder' });
  return prisma.$transaction(async (tx) => {
    const r = await tx.finOperationInsurance.update({ where: { id }, data: { ...next, expiresAt: day(expires) } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'insurance.updated', objectType: 'operation', objectId: operationId, details: { policy: row.policyNumber, claim: next.claimStatus } });
    return insuranceView(r, operation);
  });
}

export async function deleteInsurance(prisma, ctx, operationId, id) {
  await operationOf(prisma, ctx, operationId);
  const row = await prisma.finOperationInsurance.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Policy not found', { reason: 'insuranceNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finOperationInsurance.delete({ where: { id } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'insurance.removed', objectType: 'operation', objectId: operationId, details: { policy: row.policyNumber } });
  });
}

export async function insuranceFile(prisma, ctx, operationId, id) {
  await operationOf(prisma, ctx, operationId);
  const row = await prisma.finOperationInsurance.findFirst({ where: { id, operationId } });
  return mediaOf(prisma, row?.vaultDocId);
}

// ---- F3c the catalogue, the comparator, the requests for a quote -----------------------------------------------------------------

const STALE_SOURCE_DAYS = 365;
const coverView = (c, at = today()) => {
  const age = Math.floor((new Date(`${at}T00:00:00Z`) - new Date(`${iso(c.sourceDate)}T00:00:00Z`)) / DAY);
  return { id: c.id, assureur: c.insurer, produit: c.product, garanties: c.guarantees, exclusions: c.exclusions, tauxIndicatif: c.premiumRate, cout: c.costNote, source: c.source, dateSource: c.sourceDate, ageSourceJours: age, perime: age > STALE_SOURCE_DAYS, actif: c.active };
};

export async function listCovers(prisma) {
  const rows = await prisma.finInsuranceCover.findMany({ where: { active: true }, orderBy: [{ insurer: 'asc' }, { product: 'asc' }] });
  return { couvertures: rows.map((c) => coverView(c)), offreFerme: false, venteAssurance: false };
}

/** Side by side: the guarantees and exclusions of each cover, and an indicative premium when a rate and a value are given. */
export async function compareCovers(prisma, { coverIds, insuredValue = null }) {
  const unique = [...new Set(coverIds)];
  const rows = await prisma.finInsuranceCover.findMany({ where: { id: { in: unique }, active: true } });
  if (rows.length !== unique.length) throw new HttpError(404, 'Cover not found', { reason: 'coverNotFound' });
  const ordered = unique.map((id) => rows.find((r) => r.id === id));
  const views = ordered.map((c) => {
    const v = coverView(c);
    const premium = insuredValue && c.premiumRate !== null ? Math.round(insuredValue * c.premiumRate) / 100 : null;
    return { ...v, primeIndicative: premium };
  });
  const matrix = (key) => [...new Set(views.flatMap((v) => v[key]))].map((label) => ({ libelle: label, parCouverture: Object.fromEntries(views.map((v) => [v.id, v[key].includes(label)])) }));
  const priced = views.filter((v) => v.primeIndicative !== null);
  const lowest = priced.length > 1 ? priced.reduce((a, b) => (b.primeIndicative < a.primeIndicative ? b : a)).id : null;
  return {
    couvertures: views,
    garanties: matrix('garanties'),
    exclusions: matrix('exclusions'),
    // Never a recommendation: the lowest indicative premium is named, nothing else.
    meilleurs: { primeIndicative: lowest },
    avertissements: views.filter((v) => v.perime).map((v) => ({ cle: 'sourceStale', couverture: v.id })),
    offreFerme: false,
    venteAssurance: false,
  };
}

export async function requestQuote(prisma, ctx, body) {
  const cover = await prisma.finInsuranceCover.findFirst({ where: { id: body.coverId, active: true } });
  if (!cover) throw new HttpError(404, 'Cover not found', { reason: 'coverNotFound' });
  if (body.operationId) await operationOf(prisma, ctx, body.operationId);
  return prisma.$transaction(async (tx) => {
    const q = await tx.finInsuranceQuote.create({
      data: { businessId: ctx.business.id, coverId: cover.id, operationId: body.operationId ?? null, insuredValue: body.insuredValue ?? null, currency: body.currency ?? null, note: body.note ?? null, requestedById: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'insurance.quoteRequested', objectType: 'insurance', objectId: q.id, details: { insurer: cover.insurer, product: cover.product } });
    return { id: q.id, statut: q.status, assureur: cover.insurer, produit: cover.product, operation: q.operationId, creeLe: q.createdAt };
  });
}

export async function listQuotes(prisma, ctx) {
  const rows = await prisma.finInsuranceQuote.findMany({ where: { businessId: ctx.business.id }, include: { cover: { select: { insurer: true, product: true } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((q) => ({ id: q.id, statut: q.status, assureur: q.cover.insurer, produit: q.cover.product, operation: q.operationId, valeur: q.insuredValue, devise: q.currency, note: q.note, creeLe: q.createdAt, traiteLe: q.handledAt }));
}

// The administration keeps the catalogue; it deactivates a cover rather than deleting it (the quotes asked on it stay readable).
export async function adminListCovers(prisma) {
  const rows = await prisma.finInsuranceCover.findMany({ orderBy: [{ insurer: 'asc' }, { product: 'asc' }] });
  return rows.map((c) => coverView(c));
}
export async function adminSaveCover(prisma, body, id = null) {
  const data = { insurer: body.insurer, product: body.product, guarantees: body.guarantees, exclusions: body.exclusions ?? [], premiumRate: body.premiumRate ?? null, costNote: body.costNote ?? null, source: body.source, sourceDate: day(body.sourceDate), ...(body.active === undefined ? {} : { active: body.active }) };
  if (!id) return coverView(await prisma.finInsuranceCover.create({ data }));
  if (!(await prisma.finInsuranceCover.findUnique({ where: { id } }))) throw new HttpError(404, 'Cover not found', { reason: 'coverNotFound' });
  return coverView(await prisma.finInsuranceCover.update({ where: { id }, data }));
}
export async function adminListQuotes(prisma) {
  const rows = await prisma.finInsuranceQuote.findMany({ include: { cover: { select: { insurer: true, product: true } }, business: { select: { name: true } } }, orderBy: { createdAt: 'desc' }, take: 300 });
  return rows.map((q) => ({ id: q.id, statut: q.status, entreprise: q.business.name, assureur: q.cover.insurer, produit: q.cover.product, valeur: q.insuredValue, devise: q.currency, note: q.note, creeLe: q.createdAt, traiteLe: q.handledAt }));
}
export async function adminHandleQuote(prisma, id) {
  const q = await prisma.finInsuranceQuote.findUnique({ where: { id } });
  if (!q) throw new HttpError(404, 'Quote request not found', { reason: 'quoteNotFound' });
  if (q.status === 'handled') throw new HttpError(409, 'Already handled', { reason: 'invalidTransition' });
  const r = await prisma.finInsuranceQuote.update({ where: { id }, data: { status: 'handled', handledAt: new Date() } });
  return { id: r.id, statut: r.status, traiteLe: r.handledAt };
}

// ---- F3a the forwarder / the carrier invited on one operation -----------------------------------------------------------------

export const CARRIER_ROLES = ['forwarder', 'carrier'];
export const MILESTONES = ['pickup', 'departed', 'transit', 'customs', 'arrived', 'delivered'];
// The shipment is over once the goods are received: from then on the link answers 410.
const ENDED = ['received', 'closed', 'cancelled'];
// The documents a carrier is asked for — never the commercial invoice, the payment proof or the customs filing.
const CARRIER_PIECES = ['transport_document', 'packing_list'];

const guestStatus = (g, operation, now = new Date()) => (g.revokedAt ? 'revoque' : ENDED.includes(operation.status) ? 'termine' : g.expiresAt <= now ? 'expire' : 'actif');

function guestView(g, operation) {
  const milestones = g.events.filter((e) => e.kind === 'milestone');
  const views = g.events.filter((e) => e.kind === 'view');
  return {
    id: g.id,
    role: g.role,
    nom: g.name,
    organisme: g.organisation,
    email: g.email,
    statut: guestStatus(g, operation),
    expireLe: g.expiresAt,
    revoqueLe: g.revokedAt,
    consultations: views.length,
    jalons: milestones.map((e) => ({ jalon: e.milestone, le: e.occurredAt, note: e.note })),
    preuves: g.events.filter((e) => e.kind === 'proof').map((e) => ({ id: e.id, le: e.createdAt, note: e.note, empreinte: e.sha256 })),
  };
}

export async function inviteCarrier(prisma, ctx, operationId, body) {
  const operation = await operationOf(prisma, ctx, operationId);
  if (body.consent !== true) throw new HttpError(422, 'The consent of the owner is required', { reason: 'consentRequired' });
  if (ENDED.includes(operation.status)) throw new HttpError(409, 'The shipment is over', { reason: 'operationEnded' });
  const secret = randomBytes(24).toString('base64url');
  const guest = await prisma.$transaction(async (tx) => {
    const g = await tx.finOperationGuest.create({
      data: { operationId, role: body.role, name: body.name, organisation: body.organisation ?? null, email: body.email ?? null, tokenHash: sha(secret), consentAt: new Date(), expiresAt: new Date(Date.now() + body.validityDays * DAY), createdById: ctx.member.userId },
      include: { events: true },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'operationGuest.invited', objectType: 'operation', objectId: operationId, details: { role: body.role, guest: body.name } });
    return g;
  });
  return { invite: guestView(guest, operation), secret };
}

export async function listCarriers(prisma, ctx, operationId) {
  const operation = await operationOf(prisma, ctx, operationId);
  const rows = await prisma.finOperationGuest.findMany({ where: { operationId }, include: { events: { orderBy: { createdAt: 'asc' } } }, orderBy: { createdAt: 'desc' } });
  return rows.map((g) => guestView(g, operation));
}

export async function revokeCarrier(prisma, ctx, operationId, id) {
  await operationOf(prisma, ctx, operationId);
  const g = await prisma.finOperationGuest.findFirst({ where: { id, operationId } });
  if (!g) throw new HttpError(404, 'Guest not found', { reason: 'guestNotFound' });
  if (g.revokedAt) throw new HttpError(409, 'Already revoked', { reason: 'alreadyRevoked' });
  await prisma.$transaction(async (tx) => {
    await tx.finOperationGuest.update({ where: { id }, data: { revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'operationGuest.revoked', objectType: 'operation', objectId: operationId, details: { guest: g.name } });
  });
}

export async function carrierProofFile(prisma, ctx, operationId, guestId, eventId) {
  await operationOf(prisma, ctx, operationId);
  const event = await prisma.finOperationGuestEvent.findFirst({ where: { id: eventId, kind: 'proof', guest: { id: guestId, operationId } } });
  return mediaOf(prisma, event?.vaultDocId);
}

async function liveCarrier(prisma, secret) {
  const guest = await prisma.finOperationGuest.findUnique({ where: { tokenHash: sha(String(secret)) }, include: { events: { orderBy: { createdAt: 'asc' } }, operation: { include: { business: { select: { id: true, name: true } }, pieces: true } } } });
  if (!guest) throw new HttpError(404, 'Not found');
  // The same answer whether the link expired, was revoked or the shipment ended.
  if (guestStatus(guest, guest.operation) !== 'actif') throw new HttpError(410, 'This link is no longer valid', { reason: 'linkExpired' });
  return guest;
}

export async function openCarrier(prisma, secret) {
  const guest = await liveCarrier(prisma, secret);
  await prisma.finOperationGuestEvent.create({ data: { guestId: guest.id, kind: 'view' } });
  return carrierView(guest);
}

function carrierView(guest) {
  const op = guest.operation;
  return {
    role: guest.role,
    invite: { nom: guest.name, organisme: guest.organisation, expireLe: guest.expiresAt },
    entreprise: op.business.name,
    // The shipment only: no cost, no counterparty, no bank, no margin.
    expedition: { reference: op.reference, libelle: op.label, nature: op.kind, pays: op.country, incoterm: op.incoterm, lieuNomme: op.namedPlace, statut: op.status, dateEnvisagee: op.plannedAt },
    piecesDemandees: op.pieces.filter((p) => CARRIER_PIECES.includes(p.kind)).map((p) => ({ type: p.kind, statut: p.status })),
    jalonsPossibles: MILESTONES,
    jalons: guest.events.filter((e) => e.kind === 'milestone').map((e) => ({ jalon: e.milestone, le: e.occurredAt, note: e.note })),
    preuves: guest.events.filter((e) => e.kind === 'proof').map((e) => ({ le: e.createdAt, note: e.note })),
  };
}

export async function addMilestone(prisma, secret, { milestone, occurredAt, note }) {
  const guest = await liveCarrier(prisma, secret);
  if (occurredAt > today()) throw new HttpError(422, 'A milestone cannot be in the future', { reason: 'futureMilestone' });
  await prisma.$transaction(async (tx) => {
    await tx.finOperationGuestEvent.create({ data: { guestId: guest.id, kind: 'milestone', milestone, occurredAt: day(occurredAt), note: note ?? null } });
    await journal(tx, { businessId: guest.operation.business.id, actorId: null, action: 'operationGuest.milestone', objectType: 'operation', objectId: guest.operationId, details: { role: guest.role, guest: guest.name, milestone, occurredAt } });
  });
  return carrierView(await liveCarrier(prisma, secret));
}

export async function addProof(prisma, secret, { note }, stored, sha256) {
  const guest = await liveCarrier(prisma, secret);
  await prisma.$transaction(async (tx) => {
    const doc = await putInVault(tx, { businessId: guest.operation.business.id, docType: 'justificatif', title: `Preuve de livraison ${guest.operation.reference} — ${guest.name}`, stored, sha256, actorId: guest.createdById });
    await tx.finOperationGuestEvent.create({ data: { guestId: guest.id, kind: 'proof', note: note ?? null, vaultDocId: doc.id, sha256 } });
    await journal(tx, { businessId: guest.operation.business.id, actorId: null, action: 'operationGuest.proof', objectType: 'operation', objectId: guest.operationId, details: { role: guest.role, guest: guest.name, sha256 } });
  });
  return carrierView(await liveCarrier(prisma, secret));
}
