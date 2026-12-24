import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';

/**
 * SRV-0039 (24/12) — « politique de durée selon type de document, droits de suppression/rectification et gel légal ».
 *
 * The vault lets each organisation choose its durations (finVaultRetention.service.js). Invoices and payslips are not the
 * organisation's to choose: the commercial code (art. 12, books and supporting documents) and the tax procedures keep
 * them ten years. LEGAL_RETENTION_YEARS is that floor — a default the client may change, never a duration below it set
 * from the screen. During it, an issued invoice is never erased (corrected by a credit note), a validated payslip is never
 * erased (corrected by a corrective bulletin), and deleting the owner's account no longer erases the organisation that
 * holds them: it is closed and kept, attached to the anonymous « Ancien membre » account.
 *
 * Rectification: the employee asks for it from « Mes bulletins »; a payroll manager treats it (pointing to the corrective
 * bulletin) or refuses it with a reason; each step is in the journal.
 */
export const LEGAL_RETENTION_YEARS = { invoice: 10, payslip: 10 };
export const RECTIFY_STATUSES = ['open', 'treated', 'refused'];

const yearsAgo = (now, years) => {
  const d = new Date(now);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d;
};
const addYears = (date, years) => {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
};
// A payroll period « 2026-10 » is kept from the end of its month.
const periodEnd = (period) => new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 1));

/** What an organisation keeps by law, now: how many invoices and payslips, and until when the last of them. */
export async function retainedRecords(prisma, businessId, now = new Date()) {
  const invoiceFloor = yearsAgo(now, LEGAL_RETENTION_YEARS.invoice);
  const payslipFloor = yearsAgo(now, LEGAL_RETENTION_YEARS.payslip).toISOString().slice(0, 7);
  const [invoices, lastInvoice, runs] = await Promise.all([
    prisma.finBusinessDocument.count({ where: { businessId, docType: { in: ['invoice', 'credit_note'] }, state: { not: 'draft' }, issuedAt: { gte: invoiceFloor } } }),
    prisma.finBusinessDocument.findFirst({ where: { businessId, docType: { in: ['invoice', 'credit_note'] }, state: { not: 'draft' } }, orderBy: { issuedAt: 'desc' }, select: { issuedAt: true } }),
    prisma.finPayrollRun.findMany({ where: { businessId, status: { in: ['validated', 'closed'] }, period: { gte: payslipFloor } }, select: { period: true, _count: { select: { slips: true } } } }),
  ]);
  const payslips = runs.reduce((n, r) => n + r._count.slips, 0);
  const lastPeriod = runs.map((r) => r.period).sort().at(-1) ?? null;
  return {
    factures: { annees: LEGAL_RETENTION_YEARS.invoice, nombre: invoices, jusqu: invoices && lastInvoice ? addYears(lastInvoice.issuedAt, LEGAL_RETENTION_YEARS.invoice) : null },
    bulletins: { annees: LEGAL_RETENTION_YEARS.payslip, nombre: payslips, jusqu: payslips && lastPeriod ? addYears(periodEnd(lastPeriod), LEGAL_RETENTION_YEARS.payslip) : null },
    total: invoices + payslips,
  };
}

export const legalRetention = (prisma, ctx) => retainedRecords(prisma, ctx.business.id);

// ---- rectification of a payslip -----------------------------------------------------------------------------

const requestView = (r) => ({
  id: r.id,
  bulletinId: r.slipId,
  periode: r.slip?.run?.period ?? null,
  salarie: r.slip?.employee?.fullName ?? null,
  motif: r.motive,
  statut: r.status,
  reponse: r.answer,
  versionRectificative: r.correctionVer,
  demandeLe: r.createdAt,
  reponduLe: r.answeredAt,
});
const withSlip = { slip: { select: { id: true, run: { select: { period: true } }, employee: { select: { fullName: true } } } } };

/** The person asks to rectify one of THEIR validated bulletins. One open request per bulletin. */
export async function askRectification(prisma, user, slipId, { motif }) {
  const slip = await prisma.finPayrollSlip.findFirst({ where: { id: slipId, employee: { userId: user.id }, run: { status: { in: ['validated', 'closed'] } } }, include: { run: { select: { businessId: true, period: true } } } });
  if (!slip) throw new HttpError(404, 'Bulletin not found', { reason: 'payslipNotFound' });
  const open = await prisma.finPayrollRectifyRequest.findFirst({ where: { slipId, status: 'open' } });
  if (open) throw new HttpError(409, 'A request is already open for this bulletin', { reason: 'rectifyOpen' });
  return prisma.$transaction(async (tx) => {
    const created = await tx.finPayrollRectifyRequest.create({ data: { businessId: slip.run.businessId, slipId, userId: user.id, motive: motif } });
    await journal(tx, { businessId: slip.run.businessId, actorId: user.id, action: 'payroll.rectifyAsked', objectType: 'payrollSlip', objectId: slipId, details: { period: slip.run.period } });
    return requestView({ ...created, slip: { run: { period: slip.run.period } } });
  });
}

/** The person's own requests, with their answers. */
export async function myRectifications(prisma, user) {
  const rows = await prisma.finPayrollRectifyRequest.findMany({ where: { userId: user.id }, include: withSlip, orderBy: { createdAt: 'desc' }, take: 100 });
  return rows.map(requestView);
}

/** The organisation's requests, the open ones first. */
export async function listRectifications(prisma, ctx, { status } = {}) {
  const rows = await prisma.finPayrollRectifyRequest.findMany({ where: { businessId: ctx.business.id, ...(status ? { status } : {}) }, include: withSlip, orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 200 });
  return rows.map(requestView);
}

/**
 * A payroll manager answers. Treated: the bulletin has a corrective version made after the request (its number is kept).
 * Refused: the reason is required. An answered request no longer changes.
 */
export async function answerRectification(prisma, ctx, id, decision, { reponse }) {
  const request = await prisma.finPayrollRectifyRequest.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!request) throw new HttpError(404, 'Request not found', { reason: 'requestNotFound' });
  if (request.status !== 'open') throw new HttpError(409, 'This request is answered', { reason: 'requestClosed' });
  let correctionVer = null;
  if (decision === 'traiter') {
    const correction = await prisma.finPayrollCorrection.findFirst({ where: { slipId: request.slipId, createdAt: { gte: request.createdAt } }, orderBy: { version: 'desc' } });
    if (!correction) throw new HttpError(409, 'Make the corrective bulletin first', { reason: 'correctionMissing' });
    correctionVer = correction.version;
  } else if (!reponse) throw new HttpError(422, 'A refusal says why', { reason: 'refusalReasonRequired' });
  const status = decision === 'traiter' ? 'treated' : 'refused';
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finPayrollRectifyRequest.update({ where: { id }, data: { status, answer: reponse ?? null, correctionVer, answeredById: ctx.member.userId, answeredAt: new Date() }, include: withSlip });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: status === 'treated' ? 'payroll.rectifyTreated' : 'payroll.rectifyRefused', objectType: 'payrollSlip', objectId: request.slipId, details: { requestId: id, version: correctionVer } });
    return requestView(updated);
  });
}
