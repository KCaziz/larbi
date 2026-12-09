import { HttpError } from '../utils/httpError.js';
import { computed } from './finance/contract.js';
import { journal } from './finOrganization.service.js';

// ECR-0103 « Dette et couverture » (2026-12-09, R41-04). Entrées : contrats, garanties, service de la dette.
// Résultats : dette totale, échéances à 12 mois, couverture du service de la dette. The organisation declares
// each loan from its contract (what remains owed, the instalment, its rhythm and its end); FINCLUDIA lends
// nothing, repays nothing: it adds up, projects the coming instalments and compares them with what the
// activity really brought in.

export const LOAN_KINDS = ['loan', 'leasing', 'overdraft', 'other'];
export const LOAN_FREQUENCIES = ['monthly', 'quarterly', 'yearly'];
const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
const DAY = 86_400_000;

const addMonths = (date, months) => {
  const d = new Date(date);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
};

/** The instalments of a loan due from `now` (excluded) to `now + 12 months` (included), never past its end. */
export function instalmentsWithin12Months(loan, now = new Date()) {
  if (loan.status !== 'active' || loan.installment <= 0) return { count: 0, amount: 0 };
  const step = MONTHS[loan.frequency] ?? 1;
  const horizon = addMonths(now, 12);
  const end = new Date(loan.endAt) < horizon ? new Date(loan.endAt) : horizon;
  let due = new Date(loan.startAt);
  let count = 0;
  // The first instalment falls one period after the start.
  due = addMonths(due, step);
  while (due <= end) {
    if (due > now) count += 1;
    due = addMonths(due, step);
  }
  // Never more than what remains owed.
  const amount = Math.min(count * loan.installment, loan.outstanding);
  return { count, amount };
}

/** What the activity really brought in over the last 12 months: sales received − purchases paid. */
export async function operatingCashFlow12(prisma, business, now = new Date()) {
  const since = new Date(now.getTime() - 365 * DAY);
  const payments = await prisma.finBusinessPayment.findMany({
    where: { businessId: business.id, archivedAt: null, deletedAt: null, receivedAt: { gte: since, lte: now }, currency: business.currency },
    select: { value: true, document: { select: { kind: true } } },
  });
  if (payments.length === 0) return null;
  return payments.reduce((sum, p) => sum + (p.document.kind === 'sale' ? p.value : p.document.kind === 'purchase' ? -p.value : 0), 0);
}

/** The three figures of the screen, for the dashboards too. */
export async function debtFigures(prisma, { business }, now = new Date()) {
  const loans = await prisma.finBusinessLoan.findMany({ where: { businessId: business.id, status: 'active' } });
  const currency = business.currency;
  const total = loans.reduce((sum, l) => sum + l.outstanding, 0);
  const due12 = loans.reduce((sum, l) => sum + instalmentsWithin12Months(l, now).amount, 0);
  const cashFlow = loans.length ? await operatingCashFlow12(prisma, business, now) : null;
  const inputs = { devise: currency, emprunts: loans.length };
  return {
    detteFinanciere: computed('E093', loans.length ? total : null, { inputs, currency, now }),
    echeances12Mois: computed('E094', loans.length ? due12 : null, { inputs, currency, now }),
    couvertureDette: computed('E095', due12 > 0 && cashFlow !== null ? Math.round((cashFlow / due12) * 100) / 100 : null, {
      inputs: { ...inputs, flux_exploitation_12_mois: cashFlow, echeances_12_mois: due12 },
      currency,
      now,
    }),
  };
}

const view = (loan, now) => ({ ...loan, prochaines: instalmentsWithin12Months(loan, now) });

export async function debtBoard(prisma, ctx, now = new Date()) {
  const loans = await prisma.finBusinessLoan.findMany({ where: { businessId: ctx.business.id }, orderBy: [{ status: 'asc' }, { endAt: 'asc' }] });
  return { emprunts: loans.map((l) => view(l, now)), ...(await debtFigures(prisma, ctx, now)), references: { natures: LOAN_KINDS, rythmes: LOAN_FREQUENCIES } };
}

function check(body) {
  if (body.outstanding > body.principal) throw new HttpError(422, 'What remains owed cannot exceed what was borrowed', { reason: 'outstandingAbovePrincipal' });
  if (new Date(body.endAt) <= new Date(body.startAt)) throw new HttpError(422, 'The end comes after the start', { reason: 'endBeforeStart' });
}

export async function createLoan(prisma, ctx, body) {
  check(body);
  return prisma.$transaction(async (tx) => {
    const loan = await tx.finBusinessLoan.create({
      data: {
        businessId: ctx.business.id,
        kind: body.kind,
        lender: body.lender,
        label: body.label,
        principal: body.principal,
        outstanding: body.outstanding,
        installment: body.installment,
        frequency: body.frequency,
        ratePct: body.ratePct ?? null,
        startAt: body.startAt,
        endAt: body.endAt,
        guarantee: body.guarantee ?? null,
        createdById: ctx.member.userId,
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'loan.created', objectType: 'loan', objectId: loan.id, details: { kind: loan.kind } });
    return loan;
  });
}

/** Update what remains owed, the instalment, the guarantee — or mark the loan repaid. From the version read. */
export async function updateLoan(prisma, ctx, id, body) {
  const loan = await prisma.finBusinessLoan.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!loan) throw new HttpError(404, 'Loan not found', { reason: 'loanNotFound' });
  if (body.version !== undefined && body.version !== loan.version) throw new HttpError(409, 'The loan changed meanwhile', { reason: 'staleVersion' });
  const next = { ...loan, ...body };
  check(next);
  return prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessLoan.update({
      where: { id },
      data: {
        ...(body.outstanding !== undefined ? { outstanding: body.outstanding } : {}),
        ...(body.installment !== undefined ? { installment: body.installment } : {}),
        ...(body.guarantee !== undefined ? { guarantee: body.guarantee } : {}),
        ...(body.status !== undefined ? { status: body.status, ...(body.status === 'repaid' ? { outstanding: 0 } : {}) } : {}),
        version: { increment: 1 },
      },
    });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: body.status === 'repaid' ? 'loan.repaid' : 'loan.updated', objectType: 'loan', objectId: id, details: {} });
    return updated;
  });
}
