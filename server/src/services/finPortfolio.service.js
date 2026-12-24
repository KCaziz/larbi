import { HttpError } from '../utils/httpError.js';
import { activeShare } from './finDiaspora.service.js';
import { consolidate, consolidateRisks } from '../utils/portfolioRules.js';
import { projectCashPlan } from '../utils/projectCashRules.js';

/**
 * test.txt V2-U, SOC-F045 (2026-12-23): a read-only consolidation of the projects the member can see. Nothing is stored:
 * the rates and the shared costs are given with the request and the answer says which ones it used.
 */
export async function portfolioView(prisma, ctx, body) {
  const manage = ctx.permissions.includes('project.manage');
  const projects = await prisma.finBusinessProject.findMany({
    where: { businessId: ctx.business.id, ...(manage ? {} : { shares: { some: activeShare(ctx.member.id) } }) },
    select: { id: true, name: true, currency: true, budget: true, phase: true, projectRisks: { select: { id: true, kind: true, title: true, category: true, probability: true, impact: true, residualProbability: true, residualImpact: true, evidence: true, blocker: true, ownerName: true, status: true } }, expenses: { select: { label: true, amount: true, currency: true, status: true, paidAt: true, spentAt: true } }, fundings: true, milestones: { select: { label: true, dueAt: true, status: true } } },
    orderBy: { createdAt: 'asc' },
  });
  const known = new Set(projects.map((p) => p.id));
  const unknown = body.commonCosts.flatMap((c) => c.projectIds).filter((id) => !known.has(id));
  if (unknown.length > 0) throw new HttpError(422, 'A shared cost names a project you cannot see', { reason: 'unknownProject', ids: [...new Set(unknown)] });
  const target = body.currency ?? ctx.business.currency;
  const rows = projects.map((p) => {
    const pending = p.expenses.filter((e) => e.status !== 'rejected' && !e.paidAt);
    return {
      id: p.id, title: p.name, currency: p.currency, budget: Math.round(p.budget), phase: p.phase,
      // Commitments are summed in the project's own currency; an expense in another currency is counted, not converted.
      commitments: { amount: Math.round(pending.filter((e) => e.currency === p.currency).reduce((s, e) => s + e.amount, 0)), otherCurrency: pending.filter((e) => e.currency !== p.currency).length },
    };
  });
  return { ...consolidate(rows, { currency: target, rates: body.rates, commonCosts: body.commonCosts }), tresorerie: consolidatedCash(projects, target), risques: consolidateRisks(projects.map((p) => ({ id: p.id, title: p.name, risks: p.projectRisks }))) };
}

/**
 * MOD11, public A (2026-12-24): the 13-week cash of the portfolio — the sum, week by week, of the plans of the open projects in
 * the portfolio currency. A project in another currency is listed apart, never converted; a closed or abandoned one is left out.
 * Forecast and real stay apart as in each plan (already received and already paid are not in the weeks).
 */
export function consolidatedCash(projects, currency, now = new Date()) {
  const open = projects.filter((p) => p.phase !== 'closed' && p.phase !== 'abandoned');
  const same = open.filter((p) => p.currency === currency);
  const plans = same.map((p) => projectCashPlan({ currency, fundings: p.fundings ?? [], expenses: p.expenses ?? [], milestones: p.milestones ?? [], now }));
  if (plans.length === 0) return { devise: currency, projets: 0, semaines: [], autreDevise: open.filter((p) => p.currency !== currency).map((p) => p.id), calcule: false };
  let cash = 0;
  const semaines = plans[0].semaines.map((w, i) => {
    const receipts = plans.reduce((s, pl) => s + pl.semaines[i].receipts, 0);
    const payments = plans.reduce((s, pl) => s + pl.semaines[i].payments, 0);
    cash += receipts - payments;
    return { week: w.week, from: w.from, receipts: Math.round(receipts), payments: Math.round(payments), cumul: Math.round(cash) };
  });
  return {
    devise: currency, projets: plans.length, semaines, calcule: true,
    dejaEncaisse: Math.round(plans.reduce((s, pl) => s + pl.dejaEncaisse, 0)), dejaPaye: Math.round(plans.reduce((s, pl) => s + pl.dejaPaye, 0)),
    pireSemaine: semaines.reduce((m, w) => (m === null || w.cumul < m.cumul ? w : m), null),
    autreDevise: open.filter((p) => p.currency !== currency).map((p) => p.id),
  };
}
