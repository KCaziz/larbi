import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { DOCUMENT_DIRECTION } from '../constants/finBusiness.js';
import { assertAeOpen } from './finAeClosing.service.js';

/**
 * 2026-12-20 (the client: « faire la distinction entre le compte personnel — transférer de l'argent de ses propres
 * entrées — et la gestion professionnelle de son chiffre d'affaires, et c'est le cas pour l'ensemble des publics » ;
 * « dépenses et variation de trésorerie n'est pas juste » ; « la trésorerie aussi doit refléter la réalité des flux »).
 *
 * The owner's own money put into the activity (apport), taken out of it (retrait), and the cash the activity started
 * with (solde_initial). They move the cash, never the receipts nor the turnover. The cash at a date is: the opening
 * cash + the owner's money in − out + every payment collected − every payment made (refunds included), up to that date.
 */
export const OWNER_MOVE_KINDS = ['solde_initial', 'apport', 'retrait', 'emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation', 'vers_caisse', 'vers_banque'];
/**
 * 2026-12-20 (FINCLUDIA_PRO_Auto_Entrepreneur_Correctifs §3 « Autres flux »: « apport/retrait personnel, prêt,
 * remboursement du capital, frais/intérêts, impôts, CASNOS et transfert banque/caisse : saisir par nature et avec
 * preuve, jamais via vente. Transfert interne à deux jambes liées, net global nul »): the movements outside the
 * activity. In: the owner's money and a loan received. Out: the owner's withdrawal, the principal repaid, the interest,
 * the taxes (IFU) and the social contributions (CASNOS). A transfer moves money between the bank and the till only.
 */
export const MOVE_IN = ['apport', 'emprunt'];
export const MOVE_OUT = ['retrait', 'remb_emprunt', 'interets', 'impot', 'cotisation'];
// The till holds the cash payments (« especes ») and the moves paid in cash; everything else is the bank (or CCP).
const tillOfMove = (m) => m.method === 'cash';
const tillOfPayment = (p) => p.method === 'especes';
const alive = { deletedAt: null };
const view = (m) => ({ id: m.id, kind: m.kind, value: m.value, currency: m.currency, movedAt: m.movedAt, method: m.method, note: m.note, createdAt: m.createdAt });

export async function listOwnerMoves(prisma, ctx, { year } = {}) {
  const y = Number(year) || null;
  const where = { businessId: ctx.business.id, ...alive, ...(y ? { movedAt: { gte: new Date(Date.UTC(y, 0, 1)), lt: new Date(Date.UTC(y + 1, 0, 1)) } } : {}) };
  const moves = await prisma.finBusinessOwnerMove.findMany({ where, orderBy: [{ movedAt: 'asc' }, { createdAt: 'asc' }] });
  const at = y ? new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999)) : new Date();
  return { mouvements: moves.map(view), tresorerie: { date: at, ...(await cashPosition(prisma, ctx.business, at)) } };
}

export async function createOwnerMove(prisma, ctx, body) {
  const { business } = ctx;
  await assertAeOpen(prisma, business, body.movedAt);
  if (body.currency !== business.currency) throw new HttpError(422, 'A move uses the currency of the organisation', { reason: 'currencyMismatch', expected: business.currency });
  if (body.kind === 'solde_initial') {
    // One opening balance per account: the bank (or CCP) and the till.
    const existing = await prisma.finBusinessOwnerMove.findMany({ where: { businessId: business.id, kind: 'solde_initial', ...alive }, select: { method: true } });
    if (existing.some((m) => tillOfMove(m) === (body.method === 'cash'))) throw new HttpError(409, 'The opening cash is already recorded', { reason: 'openingExists' });
  }
  if (body.kind === 'retrait') {
    const cash = await cashPosition(prisma, business, new Date(body.movedAt));
    if (body.value > cash.fin) throw new HttpError(422, 'More than the cash of the activity', { reason: 'withdrawalTooLarge', available: cash.fin });
  }
  if (body.kind === 'vers_caisse' || body.kind === 'vers_banque') {
    const cash = await cashPosition(prisma, business, new Date(body.movedAt));
    const from = body.kind === 'vers_caisse' ? cash.comptes.banque : cash.comptes.caisse;
    if (body.value > from) throw new HttpError(422, 'More than the account holds', { reason: 'transferTooLarge', available: from });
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
  await assertAeOpen(prisma, ctx.business, move.movedAt);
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
 * The real cash of the activity at a date, and how it is made: the opening balances, the payments collected and made (a
 * refund on a credit note goes the other way), the movements outside the activity — by account (bank, till), the
 * transfers between them netting to zero overall. Payments in another currency are left out (never converted without
 * a dated rate).
 */
export async function cashPosition(prisma, business, at = new Date()) {
  const [moves, payments] = await Promise.all([
    prisma.finBusinessOwnerMove.findMany({ where: { businessId: business.id, ...alive, movedAt: { lte: at } }, select: { kind: true, value: true, method: true } }),
    prisma.finBusinessPayment.findMany({
      where: { businessId: business.id, archivedAt: null, deletedAt: null, status: 'active', currency: business.currency, receivedAt: { lte: at } },
      select: { value: true, method: true, document: { select: { kind: true, docType: true, archivedAt: true, deletedAt: true } } },
    }),
  ]);
  return cashOf(moves, payments);
}

/** The cash made by a list of moves and payments (see cashPosition). Pure. */
export function cashOf(moves, payments) {
  const comptes = { banque: 0, caisse: 0 };
  const into = (till, v) => (comptes[till ? 'caisse' : 'banque'] += v);
  let entrees = 0;
  let sorties = 0;
  for (const p of payments) {
    if (!p.document || p.document.archivedAt || p.document.deletedAt) continue;
    const dir = DOCUMENT_DIRECTION[p.document.kind];
    const flow = p.document.docType === 'credit_note' ? (dir === 'in' ? 'out' : 'in') : dir;
    if (flow === 'in') {
      entrees += p.value;
      into(tillOfPayment(p), p.value);
    } else if (flow === 'out') {
      sorties += p.value;
      into(tillOfPayment(p), -p.value);
    }
  }
  const parNature = Object.fromEntries(OWNER_MOVE_KINDS.map((k) => [k, 0]));
  for (const m of moves) {
    parNature[m.kind] = (parNature[m.kind] ?? 0) + m.value;
    if (m.kind === 'solde_initial' || MOVE_IN.includes(m.kind)) into(tillOfMove(m), m.value);
    else if (MOVE_OUT.includes(m.kind)) into(tillOfMove(m), -m.value);
    else if (m.kind === 'vers_caisse') {
      comptes.banque -= m.value;
      comptes.caisse += m.value;
    } else if (m.kind === 'vers_banque') {
      comptes.caisse -= m.value;
      comptes.banque += m.value;
    }
  }
  const depart = parNature.solde_initial;
  const apports = parNature.apport;
  const retraits = parNature.retrait;
  const horsActiviteEntrees = MOVE_IN.reduce((s, k) => s + parNature[k], 0);
  const horsActiviteSorties = MOVE_OUT.reduce((s, k) => s + parNature[k], 0);
  return {
    depart,
    encaissements: entrees,
    decaissements: sorties,
    apports,
    retraits,
    parNature,
    horsActivite: { entrees: horsActiviteEntrees, sorties: horsActiviteSorties },
    comptes,
    fin: depart + horsActiviteEntrees - horsActiviteSorties + entrees - sorties,
    soldeDepartSaisi: moves.some((m) => m.kind === 'solde_initial'),
  };
}
