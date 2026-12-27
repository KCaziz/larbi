import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

/**
 * AE correctifs §7 « Fin d'exercice » and test T11 (2026-12-20): « clôture de gestion après confirmation titulaire ;
 * correction ultérieure tracée non destructive » — « tentative correction après clôture → flux correctif traçable, pas de
 * suppression. Export, réouverture avec motif, pas de visa cabinet ».
 *
 * The auto-entrepreneur closes its year itself (no accountant, no visa): its twelve months are closed (the same month
 * locks as the books, fin_ledger_periods). Nothing dated in a closed month can then be recorded — no invoice, credit
 * note, payment, refund nor movement outside the activity: a correction is a new event dated in an open period (a
 * credit note, a refund). The year is reopened with a reason, kept with who and when.
 */
const monthsOf = (year) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
const monthOf = (date) => new Date(date).toISOString().slice(0, 7);

/** Refuses an event dated in a closed month of an auto-entrepreneur. */
export async function assertAeOpen(prisma, business, ...dates) {
  // An organisation that was an auto-entrepreneur keeps its AE history closed after its status evolved (T12).
  if (business.publicKey !== 'PUB-02' && !(await prisma.finBusinessStatusChange.findFirst({ where: { businessId: business.id, fromPublic: 'PUB-02' }, select: { id: true } }))) return;
  const months = [...new Set(dates.filter(Boolean).map(monthOf))];
  if (!months.length) return;
  const hit = await prisma.finLedgerPeriod.findFirst({ where: { businessId: business.id, status: 'closed', period: { in: months } }, select: { period: true } });
  if (hit) throw new HttpError(409, 'This period is closed', { reason: 'periodClosed', period: hit.period });
}

/** Whether the year is closed, since when, and its reopenings. */
export async function aeClosingState(prisma, business, year) {
  const rows = await prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, period: { in: monthsOf(year) } }, orderBy: { period: 'asc' } });
  const closed = rows.filter((r) => r.status === 'closed');
  const reopened = rows.find((r) => r.reopenedAt);
  return {
    fermee: closed.length === 12,
    moisFermes: closed.length,
    fermeeLe: closed.length === 12 ? closed.map((r) => r.closedAt).sort().at(-1) : null,
    derniereReouverture: reopened ? { le: reopened.reopenedAt, motif: reopened.reopenReason } : null,
  };
}

export async function closeAeYear(prisma, ctx, year, { confirm }) {
  const { business } = ctx;
  if (business.publicKey !== 'PUB-02') throw new HttpError(422, 'Only an auto-entrepreneur closes its register this way', { reason: 'notAutoEntrepreneur' });
  if (confirm !== true) throw new HttpError(422, 'The owner confirms the closing', { reason: 'confirmationRequired' });
  if (new Date(Date.UTC(year, 11, 31, 23, 59, 59)) > new Date()) throw new HttpError(422, 'A year is closed once it is over', { reason: 'yearNotOver' });
  const existing = await prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, period: { in: monthsOf(year) } } });
  const at = new Date();
  await prisma.$transaction(async (tx) => {
    for (const period of monthsOf(year)) {
      const row = existing.find((r) => r.period === period);
      const data = { status: 'closed', closedById: ctx.member.userId, closedAt: at };
      if (row) await tx.finLedgerPeriod.update({ where: { id: row.id }, data });
      else await tx.finLedgerPeriod.create({ data: { businessId: business.id, period, ...data } });
    }
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'ae_year.closed', objectType: 'business', objectId: business.id, details: { year } });
  });
  return aeClosingState(prisma, business, year);
}

export async function reopenAeYear(prisma, ctx, year, { reason }) {
  const { business } = ctx;
  if (business.publicKey !== 'PUB-02') throw new HttpError(422, 'Only an auto-entrepreneur reopens its register this way', { reason: 'notAutoEntrepreneur' });
  if (!reason || !reason.trim()) throw new HttpError(422, 'A reopening says why', { reason: 'reasonRequired' });
  const rows = await prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, status: 'closed', period: { in: monthsOf(year) } } });
  if (!rows.length) throw new HttpError(404, 'This year is not closed', { reason: 'periodNotClosed' });
  const at = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.finLedgerPeriod.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { status: 'open', reopenReason: reason.trim(), reopenedById: ctx.member.userId, reopenedAt: at } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'ae_year.reopened', objectType: 'business', objectId: business.id, details: { year, reason: reason.trim() } });
  });
  return aeClosingState(prisma, business, year);
}
