import { operationKindsFor } from '../constants/finTrade.js';
import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

/**
 * TST-00250 (2026-12-24): the dispute dossier of an international operation — what is contested, the claim, the pieces that
 * serve as evidence (pieces of the operation only), the follow-up and the outcome. An end (resolved or closed) needs its outcome
 * and freezes the dossier; the follow-up is only ever added to. A dispute states a claim, never a payment: no entry is written.
 */
export const DISPUTE_KINDS = ['quality', 'delay', 'payment', 'customs', 'other'];
export const DISPUTE_STATUSES = ['open', 'negotiation', 'resolved', 'closed'];
const ENDED = ['resolved', 'closed'];
const day = (value) => (value ? new Date(`${value}T00:00:00.000Z`) : null);
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const today = () => new Date().toISOString().slice(0, 10);

async function operationOf(prisma, ctx, id) {
  const operation = await prisma.finBusinessOperation.findFirst({ where: { id, businessId: ctx.business.id, kind: { in: operationKindsFor(ctx.business.publicKey) } } });
  if (!operation) throw new HttpError(404, 'Operation not found', { reason: 'operationNotFound' });
  return operation;
}

async function checkPieces(prisma, operationId, pieceIds) {
  if (!pieceIds || pieceIds.length === 0) return;
  const found = await prisma.finBusinessOperationPiece.count({ where: { operationId, id: { in: pieceIds } } });
  if (found !== new Set(pieceIds).size) throw new HttpError(422, 'An evidence piece does not belong to this operation', { reason: 'pieceNotOfOperation' });
}

const present = (d) => ({
  id: d.id, nature: d.kind, objet: d.subject, ouvertLe: iso(d.openedAt), montantReclame: d.amountClaimed, devise: d.currency, statut: d.status,
  issue: d.outcome, montantRegle: d.settledAmount, cloturéLe: iso(d.resolvedAt), pieces: d.pieceIds ?? [], suivi: d.timeline ?? [], termine: ENDED.includes(d.status),
});

export async function listDisputes(prisma, ctx, operationId) {
  await operationOf(prisma, ctx, operationId);
  const rows = await prisma.finOperationDispute.findMany({ where: { operationId }, orderBy: [{ openedAt: 'desc' }, { createdAt: 'desc' }] });
  return { litiges: rows.map(present), ouverts: rows.filter((r) => !ENDED.includes(r.status)).length };
}

export async function openDispute(prisma, ctx, operationId, body) {
  await operationOf(prisma, ctx, operationId);
  await checkPieces(prisma, operationId, body.pieceIds);
  if ((body.amountClaimed ?? null) !== null && !body.currency) throw new HttpError(422, 'A claim states its currency', { reason: 'currencyRequired' });
  return prisma.$transaction(async (tx) => {
    const row = await tx.finOperationDispute.create({
      data: {
        operationId, kind: body.kind, subject: body.subject, openedAt: day(body.openedAt ?? today()), amountClaimed: body.amountClaimed ?? null, currency: body.currency ?? null,
        pieceIds: body.pieceIds ?? [], timeline: [{ at: today(), by: ctx.member.userId, text: body.note ?? body.subject }],
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'dispute.opened', objectType: 'operation', objectId: operationId, details: { kind: body.kind, disputeId: row.id } });
    return present(row);
  });
}

export async function updateDispute(prisma, ctx, operationId, id, body) {
  await operationOf(prisma, ctx, operationId);
  const row = await prisma.finOperationDispute.findFirst({ where: { id, operationId } });
  if (!row) throw new HttpError(404, 'Dispute not found', { reason: 'disputeNotFound' });
  if (ENDED.includes(row.status)) throw new HttpError(409, 'A dispute that has ended is not changed', { reason: 'disputeEnded' });
  const status = body.status ?? row.status;
  const outcome = body.outcome === undefined ? row.outcome : body.outcome;
  if (ENDED.includes(status) && !outcome) throw new HttpError(422, 'The end of a dispute needs its outcome', { reason: 'outcomeRequired' });
  if (body.settledAmount !== undefined && body.settledAmount !== null && status !== 'resolved') throw new HttpError(422, 'An amount is settled only when the dispute is resolved', { reason: 'settledNeedsResolved' });
  await checkPieces(prisma, operationId, body.pieceIds);
  const timeline = [...(row.timeline ?? [])];
  if (body.note) timeline.push({ at: today(), by: ctx.member.userId, text: body.note });
  if (status !== row.status) timeline.push({ at: today(), by: ctx.member.userId, text: `statut : ${row.status} → ${status}` });
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finOperationDispute.update({
      where: { id },
      data: {
        status, outcome: outcome ?? null, settledAmount: body.settledAmount === undefined ? row.settledAmount : body.settledAmount,
        resolvedAt: ENDED.includes(status) ? day(today()) : null,
        pieceIds: body.pieceIds ? [...new Set([...(row.pieceIds ?? []), ...body.pieceIds])] : row.pieceIds ?? [], timeline,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'dispute.updated', objectType: 'operation', objectId: operationId, details: { disputeId: id, status } });
    return present(updated);
  });
}
