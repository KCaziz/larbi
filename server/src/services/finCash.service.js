import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';

// ECR-0073 (2026-12-07): tenir la caisse (Micro-entreprises).
//   Champs : solde ouverture ; espèces entrées ; espèces sorties ; solde compté.
//   Sorties : journal caisse, montant théorique, écart expliqué.
//   Actions : clôturer ; corriger avec motif ; voir écarts.
//   Règle : écart = compté − (ouverture + entrées − sorties), corrections historisées.
//   « Aucun jour : ouverture caisse. » « Caisse fermée : modification interdite sans contrepassation. »
//   « Écart au-delà tolérance : notification responsable. »
// Amounts: integers in the smallest unit of the organisation's currency.

// DEFAULT, to be confirmed: a gap above 1 000 DA (100 000 centimes) is flagged for the person in charge.
export const CASH_GAP_TOLERANCE = 100_000;

const dayOf = (value) => new Date(`${String(value instanceof Date ? value.toISOString() : value).slice(0, 10)}T00:00:00.000Z`);
const iso = (date) => dayOf(date).toISOString().slice(0, 10);

function dayView(day) {
  const entries = day.entries ?? [];
  const sum = (direction) => entries.filter((e) => e.direction === direction).reduce((total, e) => total + e.amount, 0);
  const entrees = sum('entree');
  const sorties = sum('sortie');
  const theorique = day.openingBalance + entrees - sorties;
  const ecart = day.countedBalance === null ? null : day.countedBalance - theorique;
  const corrected = new Set(entries.filter((e) => e.correctsId).map((e) => e.correctsId));
  return {
    id: day.id,
    jour: iso(day.day),
    statut: day.status,
    version: day.version,
    soldeOuverture: day.openingBalance,
    entrees,
    sorties,
    theorique,
    soldeCompte: day.countedBalance,
    ecart,
    explicationEcart: day.gapNote,
    aExaminer: ecart !== null && Math.abs(ecart) > CASH_GAP_TOLERANCE,
    clotureLe: day.closedAt,
    journal: entries.map((e) => ({ id: e.id, sens: e.direction, montant: e.amount, libelle: e.label, corrige: e.correctsId, motif: e.reason, contrepassee: corrected.has(e.id), le: e.createdAt })),
  };
}

const withEntries = { entries: { orderBy: { createdAt: 'asc' } } };

export async function cashBoard(prisma, { business }, { jour } = {}) {
  const days = await prisma.finBusinessCashDay.findMany({ where: { businessId: business.id }, include: withEntries, orderBy: { day: 'desc' }, take: 60 });
  const views = days.map(dayView);
  const open = views.find((d) => d.statut === 'ouverte') ?? null;
  const lastClosed = views.find((d) => d.statut === 'cloturee') ?? null;
  return {
    // « Aucun jour : ouverture caisse » — the screen offers to open one, its opening balance proposed.
    jourOuvert: open,
    selection: jour ? (views.find((d) => d.jour === jour) ?? null) : open,
    ouvertureProposee: lastClosed?.soldeCompte ?? null,
    // « Voir écarts » : the closed days whose count differs from the theory.
    ecarts: views.filter((d) => d.statut === 'cloturee' && d.ecart !== 0),
    jours: views.map(({ journal: _journal, ...rest }) => rest),
    tolerance: CASH_GAP_TOLERANCE,
    devise: business.currency,
  };
}

export async function openDay(prisma, ctx, body) {
  const open = await prisma.finBusinessCashDay.findFirst({ where: { businessId: ctx.business.id, status: 'ouverte' } });
  if (open) throw new HttpError(409, 'A cash day is already open', { reason: 'cashDayOpen', jour: iso(open.day) });
  try {
    return await prisma.$transaction(async (tx) => {
      const day = await tx.finBusinessCashDay.create({ data: { businessId: ctx.business.id, day: dayOf(body.jour), openingBalance: body.soldeOuverture }, include: withEntries });
      await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'cash.opened', objectType: 'cashDay', objectId: day.id, details: { day: body.jour, opening: body.soldeOuverture } });
      return dayView(day);
    });
  } catch (err) {
    if (err.code === 'P2002') throw new HttpError(409, 'This day already has its cash', { reason: 'cashDayExists' });
    throw err;
  }
}

async function ownDay(prisma, businessId, id) {
  const day = await prisma.finBusinessCashDay.findFirst({ where: { id, businessId }, include: withEntries });
  if (!day) throw new HttpError(404, 'Not found');
  return day;
}

export async function addEntry(prisma, ctx, dayId, body) {
  const day = await ownDay(prisma, ctx.business.id, dayId);
  let correcting = null;
  if (body.corrige) {
    correcting = day.entries.find((e) => e.id === body.corrige);
    if (!correcting) throw new HttpError(404, 'Not found');
    if (correcting.correctsId || day.entries.some((e) => e.correctsId === correcting.id)) throw new HttpError(409, 'Already reversed', { reason: 'alreadyReversed' });
    if (!body.motif) throw new HttpError(422, 'A correction gives its reason', { reason: 'reasonRequired' });
  } else if (day.status !== 'ouverte') {
    // « Caisse fermée : modification interdite sans contrepassation. »
    throw new HttpError(422, 'The cash is closed', { reason: 'cashDayClosed' });
  }
  return prisma.$transaction(async (tx) => {
    // Locked and re-read: a closing at the same moment cannot miss this entry.
    const [row] = await tx.$queryRaw`SELECT status FROM fin_business_cash_days WHERE id = ${dayId} FOR UPDATE`;
    if (!correcting && row.status !== 'ouverte') throw new HttpError(422, 'The cash is closed', { reason: 'cashDayClosed' });
    const entry = await tx.finBusinessCashEntry.create({
      data: correcting
        ? { businessId: ctx.business.id, dayId, direction: correcting.direction === 'entree' ? 'sortie' : 'entree', amount: correcting.amount, label: `Contrepassation : ${correcting.label}`.slice(0, 200), correctsId: correcting.id, reason: body.motif, authorId: ctx.member.userId }
        : { businessId: ctx.business.id, dayId, direction: body.sens, amount: body.montant, label: body.libelle, authorId: ctx.member.userId },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: correcting ? 'cash.corrected' : 'cash.entry', objectType: 'cashEntry', objectId: entry.id, details: { direction: entry.direction, amount: entry.amount, ...(correcting ? { reverses: correcting.id, reason: body.motif } : {}) } });
    // A correction on a closed day changes its theory: the gap is recomputed from the same count.
    return dayView(await tx.finBusinessCashDay.findUnique({ where: { id: dayId }, include: withEntries }));
  });
}

export async function closeDay(prisma, ctx, dayId, body) {
  const day = await ownDay(prisma, ctx.business.id, dayId);
  if (day.status !== 'ouverte') throw new HttpError(422, 'The cash is closed', { reason: 'cashDayClosed' });
  if (body.version !== day.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  const view = dayView({ ...day, countedBalance: body.soldeCompte });
  // « écart expliqué » : a gap is closed only with its explanation.
  if (view.ecart !== 0 && !body.explication) throw new HttpError(422, 'Explain the gap', { reason: 'gapNoteRequired', ecart: view.ecart });
  const closed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessCashDay.updateMany({
      where: { id: dayId, version: day.version, status: 'ouverte' },
      data: { countedBalance: body.soldeCompte, gapNote: body.explication ?? null, status: 'cloturee', closedAt: new Date(), closedById: ctx.member.userId, version: { increment: 1 } },
    });
    if (count === 0) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: view.aExaminer ? 'cash.closed.gap' : 'cash.closed', objectType: 'cashDay', objectId: dayId, details: { counted: body.soldeCompte, theory: view.theorique, gap: view.ecart } });
    return dayView(await tx.finBusinessCashDay.findUnique({ where: { id: dayId }, include: withEntries }));
  });
  // « Écart au-delà tolérance : notification responsable » — the owner and the finance managers.
  if (closed.aExaminer) {
    const managers = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: ['owner', 'finance_manager'] }, userId: { not: null } }, select: { userId: true } });
    const gapText = `${(closed.ecart / 100).toLocaleString('fr-FR')} ${ctx.business.currency}`;
    for (const { userId } of managers) {
      await createNotification(prisma, userId, { type: 'cash_gap', params: { organisation: ctx.business.name, date: closed.jour, gapText }, link: '/entreprise', referenceId: dayId });
    }
  }
  return closed;
}

export async function cashDay(prisma, { business }, id) {
  return dayView(await ownDay(prisma, business.id, id));
}
