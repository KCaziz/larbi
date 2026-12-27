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

/** The instalments due each calendar month, from the month of `now` over `months` months (never more than what remains owed). */
export function instalmentsByMonth(loans, now = new Date(), months = 12) {
  const monthKey = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const keys = Array.from({ length: months }, (_, i) => monthKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1))));
  const amounts = new Map(keys.map((k) => [k, 0]));
  for (const loan of loans) {
    if (loan.status !== 'active' || loan.installment <= 0) continue;
    const step = MONTHS[loan.frequency] ?? 1;
    let remaining = loan.outstanding;
    let due = addMonths(new Date(loan.startAt), step);
    // The instalments already past are not counted again in what remains owed: `outstanding` is what is left today.
    while (due <= new Date(loan.endAt) && remaining > 0) {
      if (due > now) {
        const key = monthKey(due);
        if (amounts.has(key)) amounts.set(key, amounts.get(key) + Math.min(loan.installment, remaining));
        remaining -= Math.min(loan.installment, remaining);
      }
      due = addMonths(due, step);
    }
  }
  return keys.map((month) => ({ month, amount: amounts.get(month) }));
}

/**
 * QUESTIONS_AU_CLIENT point 3 (2026-12-23), what the financer sees: for each of the next 12 months, the cash the plan foresees at
 * the end of the month divided by that month's instalment. « Indicatif » — never a credit decision. A month the plan does not reach,
 * or with no instalment, is not computed, and says why; without a cash plan nothing is.
 */
export function coverageByMonth({ plan, loans, now = new Date() }) {
  const weeks = plan?.semaines ?? [];
  const instalments = instalmentsByMonth(loans, now);
  const months = instalments.map(({ month, amount }) => {
    const [y, m] = month.split('-').map(Number);
    const endOfMonth = new Date(Date.UTC(y, m, 1) - 1);
    // The plan must go past the end of the month; the balance is the last week that ends inside it.
    const reaches = weeks.some((w) => new Date(w.fin) > endOfMonth);
    const inside = weeks.filter((w) => new Date(w.fin) <= endOfMonth && new Date(w.fin) >= new Date(Date.UTC(y, m - 1, 1)));
    const cash = reaches && inside.length ? inside[inside.length - 1].solde : null;
    const base = { month, instalment: amount, cash };
    if (weeks.length === 0) return { ...base, coverage: null, reason: 'noCashPlan' };
    if (cash === null) return { ...base, coverage: null, reason: 'beyondPlan' };
    if (amount <= 0) return { ...base, coverage: null, reason: 'noInstalment' };
    return { ...base, coverage: Math.round((cash / amount) * 100) / 100, reason: null };
  });
  const computedMonths = months.filter((x) => x.coverage !== null);
  return { indicatif: true, months, below1: computedMonths.filter((x) => x.coverage < 1).length, computedCount: computedMonths.length };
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

/** MES-0615 (23/12): the instalments that fell due from the start (one period after it) up to `now`, never past the end. */
export function instalmentsDueToDate(loan, now = new Date()) {
  if (!(loan.installment > 0)) return 0;
  const step = MONTHS[loan.frequency] ?? 1;
  const end = new Date(loan.endAt) < now ? new Date(loan.endAt) : now;
  let due = addMonths(new Date(loan.startAt), step);
  let count = 0;
  while (due <= end) {
    count += 1;
    due = addMonths(due, step);
  }
  return count;
}

/**
 * MES-0615 (23/12): what was really paid on a loan (the payments the organisation recorded), against what the
 * contract made due to date (instalments fallen due × instalment). The gap is « indicatif »: with no payment
 * recorded, nothing is compared (never a gap made up from an empty history).
 */
export function paymentFollowUp(loan, payments, now = new Date()) {
  const paid = payments.reduce((s, p) => s + p.amount, 0);
  const capital = payments.reduce((s, p) => s + (p.principalPart ?? 0), 0);
  const dueCount = instalmentsDueToDate(loan, now);
  const expected = dueCount * loan.installment;
  return {
    cumulPaye: payments.length ? Math.round(paid) : null,
    cumulCapital: payments.some((p) => p.principalPart !== null) ? Math.round(capital) : null,
    echeancesEchues: dueCount,
    attenduADate: Math.round(expected),
    ecartADate: payments.length ? Math.round(expected - paid) : null,
    indicatif: true,
  };
}

const view = (loan, now) => {
  const payments = loan.payments ?? [];
  return {
    ...loan,
    payments: undefined,
    prochaines: instalmentsWithin12Months(loan, now),
    remboursements: [...payments].sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt)).slice(0, 24).map((p) => ({ id: p.id, paidAt: p.paidAt, amount: p.amount, principalPart: p.principalPart, note: p.note })),
    suivi: paymentFollowUp(loan, payments, now),
  };
};

export async function debtBoard(prisma, ctx, now = new Date()) {
  const loans = await prisma.finBusinessLoan.findMany({ where: { businessId: ctx.business.id }, orderBy: [{ status: 'asc' }, { endAt: 'asc' }], include: { payments: true } });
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

/**
 * MES-0615 (23/12): records an instalment the bank took. Its part of capital (optional) lowers what remains owed,
 * never below zero; a payment is never before the start of the loan, nor on a repaid loan.
 */
export async function recordLoanPayment(prisma, ctx, id, body) {
  const loan = await prisma.finBusinessLoan.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!loan) throw new HttpError(404, 'Loan not found', { reason: 'loanNotFound' });
  if (loan.status !== 'active') throw new HttpError(422, 'This loan is repaid', { reason: 'loanRepaid' });
  if (new Date(body.paidAt) < new Date(loan.startAt)) throw new HttpError(422, 'A payment does not come before the loan', { reason: 'paymentBeforeStart' });
  const principal = body.principalPart ?? null;
  if (principal !== null && principal > body.amount) throw new HttpError(422, 'The capital repaid cannot exceed the payment', { reason: 'principalAbovePayment' });
  if (principal !== null && principal > loan.outstanding) throw new HttpError(422, 'The capital repaid cannot exceed what remains owed', { reason: 'principalAboveOutstanding' });
  return prisma.$transaction(async (tx) => {
    const payment = await tx.finBusinessLoanPayment.create({
      data: { loanId: id, businessId: ctx.business.id, paidAt: body.paidAt, amount: body.amount, principalPart: principal, note: body.note ?? null, createdById: ctx.member.userId },
    });
    if (principal) await tx.finBusinessLoan.update({ where: { id }, data: { outstanding: { decrement: principal }, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'loan.paymentRecorded', objectType: 'loan', objectId: id, details: { amount: body.amount, principalPart: principal } });
    return payment;
  });
}

/** MES-0615: removes a payment recorded by mistake; its part of capital is owed again. */
export async function removeLoanPayment(prisma, ctx, id, paymentId) {
  const payment = await prisma.finBusinessLoanPayment.findFirst({ where: { id: paymentId, loanId: id, businessId: ctx.business.id } });
  if (!payment) throw new HttpError(404, 'Payment not found', { reason: 'paymentNotFound' });
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessLoanPayment.delete({ where: { id: paymentId } });
    if (payment.principalPart) await tx.finBusinessLoan.update({ where: { id }, data: { outstanding: { increment: payment.principalPart }, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'loan.paymentRemoved', objectType: 'loan', objectId: id, details: { amount: payment.amount, principalPart: payment.principalPart } });
  });
  return { ok: true };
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
