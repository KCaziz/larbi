import { operationKindsFor } from '../constants/finTrade.js';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

/**
 * TST-00198, TST-00199 (2026-12-24): the bank file of an international operation — its bank domiciliation and its payment
 * guarantees (documentary credit, documentary collection, bank guarantee, advance payment). The cahier names the cases but
 * not the rules: these are DEFAULTS, to confirm with the client.
 *   - a guarantee states an amount and its currency; the domiciliation may state none;
 *   - the expiry never precedes the issue; the proofs are pieces of the operation only;
 *   - requested → issued (needs its bank reference) → used or released; requested → cancelled; an ended item is frozen;
 *   - « used » is for a guarantee, never for a domiciliation;
 *   - an issued item past its expiry is told late (derived, never stored); one expiring within 30 days is told soon.
 * The file records the bank's paper: nothing is booked and no payment is moved.
 */
export const BANK_KINDS = ['domiciliation', 'documentary_credit', 'documentary_collection', 'bank_guarantee', 'advance_payment'];
export const BANK_STATUSES = ['requested', 'issued', 'used', 'released', 'cancelled'];
const ENDED = ['used', 'released', 'cancelled'];
const NEXT = { requested: ['issued', 'cancelled'], issued: ['used', 'released'] };
export const EXPIRY_WARNING_DAYS = 30;
const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const today = (now = new Date()) => now.toISOString().slice(0, 10);
const daysBetween = (from, to) => Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86_400_000);

async function operationOf(prisma, ctx, id) {
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id, businessId: ctx.business.id, kind: { in: operationKindsFor(ctx.business.publicKey) } } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  return operation;
}

async function checkPieces(prisma, operationId, pieceIds) {
  if (!pieceIds || pieceIds.length === 0) return;
  const found = await prisma.finBusinessOperationPiece.count({ where: { operationId, id: { in: pieceIds } } });
  if (found !== new Set(pieceIds).size) throw new HttpError(422, 'A proof does not belong to this operation', { reason: 'pieceNotOfOperation' });
}

export function present(row, now = new Date()) {
  const expires = iso(row.expiresAt);
  const live = !ENDED.includes(row.status);
  const left = live && expires ? daysBetween(today(now), expires) : null;
  return {
    id: row.id, nature: row.kind, banque: row.bank, reference: row.reference, montant: row.amount, devise: row.currency,
    emisLe: iso(row.issuedAt), echeance: expires, statut: row.status, note: row.note, pieces: row.pieceIds ?? [],
    termine: !live, echu: left !== null && left < 0 && row.status === 'issued', bientot: left !== null && left >= 0 && left <= EXPIRY_WARNING_DAYS && row.status === 'issued', joursRestants: left,
  };
}

export async function listBankItems(prisma, ctx, operationId, now = new Date()) {
  await operationOf(prisma, ctx, operationId);
  const rows = await prisma.finOperationBankItem.findMany({ where: { operationId }, orderBy: [{ createdAt: 'asc' }] });
  const items = rows.map((r) => present(r, now));
  const current = items.find((i) => i.nature === 'domiciliation' && i.statut === 'issued') ?? null;
  return {
    elements: items,
    domiciliation: current,
    garanties: items.filter((i) => i.nature !== 'domiciliation'),
    // The open guarantees, per currency — never added across currencies.
    couvert: Object.entries(items.filter((i) => i.nature !== 'domiciliation' && i.statut === 'issued').reduce((acc, i) => ({ ...acc, [i.devise]: (acc[i.devise] ?? 0) + i.montant }), {})).map(([devise, montant]) => ({ devise, montant })),
    echus: items.filter((i) => i.echu).length,
    bientot: items.filter((i) => i.bientot).length,
    seuilJours: EXPIRY_WARNING_DAYS,
  };
}

export async function createBankItem(prisma, ctx, operationId, body) {
  await operationOf(prisma, ctx, operationId);
  await checkPieces(prisma, operationId, body.pieceIds);
  if (body.kind !== 'domiciliation' && !(body.amount > 0)) throw new HttpError(422, 'A guarantee states its amount', { reason: 'amountRequired' });
  if (body.amount != null && !body.currency) throw new HttpError(422, 'An amount states its currency', { reason: 'currencyRequired' });
  if (body.issuedAt && body.expiresAt && body.expiresAt < body.issuedAt) throw new HttpError(422, 'The expiry follows the issue', { reason: 'datesOutOfOrder' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finOperationBankItem.create({
      data: { operationId, kind: body.kind, bank: body.bank, reference: body.reference ?? null, amount: body.amount ?? null, currency: body.currency ?? null, issuedAt: day(body.issuedAt), expiresAt: day(body.expiresAt), note: body.note ?? null, pieceIds: body.pieceIds ?? [] },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'bankItem.created', objectType: 'operation', objectId: operationId, details: { kind: body.kind, bankItemId: row.id } });
    return present(row);
  });
}

export async function updateBankItem(prisma, ctx, operationId, id, body) {
  await operationOf(prisma, ctx, operationId);
  const row = await prisma.finOperationBankItem.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Bank item not found', { reason: 'bankItemNotFound' });
  if (ENDED.includes(row.status)) throw new HttpError(409, 'An ended item is not changed', { reason: 'bankItemEnded' });
  const status = body.status ?? row.status;
  if (status !== row.status) {
    if (!(NEXT[row.status] ?? []).includes(status)) throw new HttpError(409, 'This step does not follow', { reason: 'invalidTransition', from: row.status, to: status });
    if (status === 'used' && row.kind === 'domiciliation') throw new HttpError(422, 'A domiciliation is released, never used', { reason: 'statusNotForKind' });
  }
  const reference = body.reference === undefined ? row.reference : body.reference;
  const issuedAt = body.issuedAt === undefined ? iso(row.issuedAt) : body.issuedAt;
  const expiresAt = body.expiresAt === undefined ? iso(row.expiresAt) : body.expiresAt;
  if (status === 'issued' && !reference) throw new HttpError(422, 'An issued item has its bank reference', { reason: 'referenceRequired' });
  const issued = status === 'issued' && !issuedAt ? today() : issuedAt;
  if (issued && expiresAt && expiresAt < issued) throw new HttpError(422, 'The expiry follows the issue', { reason: 'datesOutOfOrder' });
  await checkPieces(prisma, operationId, body.pieceIds);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finOperationBankItem.update({
      where: { id },
      data: { status, reference: reference ?? null, issuedAt: day(issued), expiresAt: day(expiresAt), note: body.note === undefined ? row.note : body.note, pieceIds: body.pieceIds ? [...new Set([...(row.pieceIds ?? []), ...body.pieceIds])] : row.pieceIds ?? [] },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'bankItem.updated', objectType: 'operation', objectId: operationId, details: { bankItemId: id, status } });
    return present(updated);
  });
}
