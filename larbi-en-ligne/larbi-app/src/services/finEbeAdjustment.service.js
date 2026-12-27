import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { ledgerOverview } from './finLedger.service.js';

/**
 * IND-0389 « EBITDA reconstitué » = EBE + validated restatements (the client's sheet: « EBIT + amortissements +
 * retraitements validés »; the EBE of the chart already is EBIT + depreciation).
 *
 * Default rules (QUESTIONS_AU_CLIENT.md, point 28), to be confirmed:
 *  - a restatement is declared by the organisation with its amount, its reason and, if it has one, its evidence;
 *  - it counts only once approved by ANOTHER person (owner or finance manager); the only holder of that right
 *    approves at once, and the line says it was not seen by anyone else;
 *  - nothing is restated automatically; a refused or still proposed restatement is shown, never counted.
 */
export const EBE_APPROVER_ROLES = ['owner', 'finance_manager'];
export const EBE_STATUSES = ['proposed', 'approved', 'rejected'];

const round2 = (v) => Math.round(v * 100) / 100;

const present = (a) => ({
  id: a.id,
  year: a.year,
  label: a.label,
  amount: a.amount,
  justification: a.justification,
  proofRef: a.proofRef,
  status: a.status,
  createdById: a.createdById,
  decidedById: a.decidedById,
  decidedAt: a.decidedAt,
  createdAt: a.createdAt,
  // « seen by nobody else »: approved by its own author, the sole holder of the right.
  selfApproved: a.status === 'approved' && a.decidedById === a.createdById,
});

/** The approved restatements of a year added to an EBE; null when the EBE is not known (never 0). */
export function reconstitutedEbe(ebe, adjustments) {
  if (ebe === null || ebe === undefined || !Number.isFinite(ebe)) return null;
  const approved = adjustments.filter((a) => a.status === 'approved');
  return round2(ebe + approved.reduce((sum, a) => sum + a.amount, 0));
}

/** The EBE of the chart at the end of a year, or null when no entry is validated (never 0). */
export async function ebeOfYear(prisma, ctx, year) {
  const ledger = await ledgerOverview(prisma, ctx, { to: `${year}-12-31` });
  return ledger.compteurs.validees > 0 ? ledger.etats.resultat.ebe : null;
}

export async function listEbeAdjustments(prisma, ctx, year) {
  const rows = await prisma.finEbeAdjustment.findMany({ where: { businessId: ctx.business.id, year }, orderBy: { createdAt: 'asc' } });
  const approved = rows.filter((r) => r.status === 'approved');
  const ebe = await ebeOfYear(prisma, ctx, year);
  return {
    annee: year,
    devise: ctx.business.currency,
    ebe,
    ebeReconstitue: reconstitutedEbe(ebe, rows),
    retraitements: rows.map(present),
    totalApprouve: round2(approved.reduce((sum, r) => sum + r.amount, 0)),
    enAttente: rows.filter((r) => r.status === 'proposed').length,
  };
}

export async function proposeEbeAdjustment(prisma, ctx, body) {
  const me = ctx.member.userId;
  return prisma.$transaction(async (tx) => {
    const approvers = await tx.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: EBE_APPROVER_ROLES }, userId: { not: null } }, select: { userId: true } });
    // The only holder of the right to approve is the author: nobody else can decide, so it is approved at once and says so.
    const alone = !approvers.some((a) => a.userId !== me);
    const now = new Date();
    const row = await tx.finEbeAdjustment.create({
      data: {
        businessId: ctx.business.id,
        year: body.year,
        label: body.label,
        amount: body.amount,
        justification: body.justification,
        proofRef: body.proofRef ?? null,
        createdById: me,
        ...(alone ? { status: 'approved', decidedById: me, decidedAt: now } : {}),
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: me, action: alone ? 'ebe.adjustment.approvedBySole' : 'ebe.adjustment.proposed', objectType: 'ebeAdjustment', objectId: row.id, details: { year: body.year, amount: body.amount } });
    return present(row);
  });
}

/** Approve or refuse a proposed restatement: never by its author. */
export async function decideEbeAdjustment(prisma, ctx, id, { decision }) {
  const me = ctx.member.userId;
  return prisma.$transaction(async (tx) => {
    const row = await tx.finEbeAdjustment.findFirst({ where: { id, businessId: ctx.business.id } });
    if (!row) throw new HttpError(404, 'Restatement not found', { reason: 'adjustmentNotFound' });
    if (row.status !== 'proposed') throw new HttpError(409, 'This restatement is already decided', { reason: 'alreadyDecided' });
    if (row.createdById === me) throw new HttpError(403, 'The author of a restatement does not decide it', { reason: 'sameAuthor' });
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const updated = await tx.finEbeAdjustment.update({ where: { id }, data: { status, decidedById: me, decidedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: me, action: `ebe.adjustment.${status}`, objectType: 'ebeAdjustment', objectId: id, details: { year: row.year, amount: row.amount } });
    return present(updated);
  });
}

/** The restatements of a year that count in the figure: a small read for the dashboards. */
export async function approvedEbeAdjustments(prisma, businessId, year) {
  return prisma.finEbeAdjustment.findMany({ where: { businessId, year, status: 'approved' }, select: { amount: true, status: true } });
}
