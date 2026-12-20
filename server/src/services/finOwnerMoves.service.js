import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { DOCUMENT_DIRECTION } from '../constants/finBusiness.js';

/**
 * 2026-12-20 (the client: « faire la distinction entre le compte personnel — transférer de l'argent de ses propres
 * entrées — et la gestion professionnelle de son chiffre d'affaires, et c'est le cas pour l'ensemble des publics » ;
 * « dépenses et variation de trésorerie n'est pas juste » ; « la trésorerie aussi doit refléter la réalité des flux »).
 *
 * The owner's own money put into the activity (apport), taken out of it (retrait), and the cash the activity started
 * with (solde_initial). They move the cash, never the receipts nor the turnover. The cash at a date is: the opening
 * cash + the owner's money in − out + every payment collected − every payment made (refunds included), up to that date.
 */
export const OWNER_MOVE_KINDS = ['solde_initial', 'apport', 'retrait'];
const alive = { deletedAt: null };
const view = (m) => ({ id: m.id, kind: m.kind, value: m.value, currency: m.currency, movedAt: m.movedAt, method: m.method, note: m.note, createdAt: m.createdAt });

export async function listOwnerMoves(prisma, ctx, { year } = {}) {
  const y = Number(year) || null;
  const where = { businessId: ctx.business.id, ...alive, ...(y ? { movedAt: { gte: new Date(Date.UTC(y, 0, 1)), lt: new Date(Date.UTC(y + 1, 0, 1)) } } : {}) };
  const moves = await prisma.finBusinessOwnerMove.findMany({ where, orderBy: [{ movedAt: 'asc' }, { createdAt: 'asc' }] });
  return { mouvements: moves.map(view), tresorerie: await cashPosition(prisma, ctx.business, y ? new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)) : new Date()) };
}

export async function createOwnerMove(prisma, ctx, body) {
  const { business } = ctx;
  if (body.currency !== business.currency) throw new HttpError(422, 'A move uses the currency of the organisation', { reason: 'currencyMismatch', expected: business.currency });
  if (body.kind === 'solde_initial') {
    const existing = await prisma.finBusinessOwnerMove.count({ where: { businessId: business.id, kind: 'solde_initial', ...alive } });
    if (existing) throw new HttpError(409, 'The opening cash is already recorded', { reason: 'openingExists' });
  }
  if (body.kind === 'retrait') {
    const cash = await cashPosition(prisma, business, new Date(body.movedAt));
    if (body.value > cash.fin) throw new HttpError(422, 'More than the cash of the activity', { reason: 'withdrawalTooLarge', available: cash.fin });
  }
  return prisma.$transaction(async (tx) => {
    const move = await tx.finBusinessOwnerMove.create({ data: { businessId: business.id, kind: body.kind, value: body.value, currency: body.currency, movedAt: body.movedAt, method: body.method ?? null, note: body.note ?? null, byUserId: ctx.member.userId } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'owner_move.created', objectType: 'owner_move', objectId: move.id, details: { kind: move.kind, value: move.value } });
    return view(move);
  });
}

export async function deleteOwnerMove(prisma, ctx, id) {
  const move = await prisma.finBusinessOwnerMove.findFirst({ where: { id, businessId: ctx.business.id, ...alive } });
  if (!move) throw new HttpError(404, 'Move not found', { reason: 'moveNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessOwnerMove.update({ where: { id }, data: { deletedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'owner_move.deleted', objectType: 'owner_move', objectId: id, details: { kind: move.kind } });
  });
  return { ok: true };
}

/** The professional account of the owner or manager (bank or CCP), kept with the organisation — not a budget account. */
export async function putProAccount(prisma, ctx, body) {
  const updated = await prisma.finBusiness.update({ where: { id: ctx.business.id }, data: { proAccountBank: body.proAccountBank ?? null, proAccountRef: body.proAccountRef ?? null }, select: { proAccountBank: true, proAccountRef: true } });
  await journal(prisma, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'pro_account.updated', objectType: 'business', objectId: ctx.business.id, details: {} });
  return updated;
}

/**
 * The real cash of the activity at a date, and how it is made: the opening cash, the owner's money in and out, the
 * payments collected and made (a refund on a credit note goes the other way). Payments in another currency are left
 * out (never converted without a dated rate).
 */
export async function cashPosition(prisma, business, at = new Date()) {
  const [moves, payments] = await Promise.all([
    prisma.finBusinessOwnerMove.findMany({ where: { businessId: business.id, ...alive, movedAt: { lte: at } }, select: { kind: true, value: true } }),
    prisma.finBusinessPayment.findMany({
      where: { businessId: business.id, archivedAt: null, deletedAt: null, status: 'active', currency: business.currency, receivedAt: { lte: at } },
      select: { value: true, document: { select: { kind: true, docType: true, archivedAt: true, deletedAt: true } } },
    }),
  ]);
  const sumKind = (k) => moves.filter((m) => m.kind === k).reduce((s, m) => s + m.value, 0);
  let entrees = 0;
  let sorties = 0;
  for (const p of payments) {
    if (!p.document || p.document.archivedAt || p.document.deletedAt) continue;
    const dir = DOCUMENT_DIRECTION[p.document.kind];
    const flow = p.document.docType === 'credit_note' ? (dir === 'in' ? 'out' : 'in') : dir;
    if (flow === 'in') entrees += p.value;
    else if (flow === 'out') sorties += p.value;
  }
  const depart = sumKind('solde_initial');
  const apports = sumKind('apport');
  const retraits = sumKind('retrait');
  return { date: at, depart, encaissements: entrees, decaissements: sorties, apports, retraits, fin: depart + apports - retraits + entrees - sorties, soldeDepartSaisi: moves.some((m) => m.kind === 'solde_initial') };
}
