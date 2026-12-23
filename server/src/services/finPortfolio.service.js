import { HttpError } from '../utils/httpError.js';
import { activeShare } from './finDiaspora.service.js';
import { consolidate, consolidateRisks } from '../utils/portfolioRules.js';

/**
 * test.txt V2-U, SOC-F045 (2026-12-23): a read-only consolidation of the projects the member can see. Nothing is stored:
 * the rates and the shared costs are given with the request and the answer says which ones it used.
 */
export async function portfolioView(prisma, ctx, body) {
  const manage = ctx.permissions.includes('project.manage');
  const projects = await prisma.finBusinessProject.findMany({
    where: { businessId: ctx.business.id, ...(manage ? {} : { shares: { some: activeShare(ctx.member.id) } }) },
    select: { id: true, name: true, currency: true, budget: true, phase: true, projectRisks: { select: { id: true, kind: true, title: true, category: true, probability: true, impact: true, residualProbability: true, residualImpact: true, evidence: true, blocker: true, ownerName: true, status: true } }, expenses: { select: { amount: true, currency: true, status: true, paidAt: true } } },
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
  return { ...consolidate(rows, { currency: target, rates: body.rates, commonCosts: body.commonCosts }), risques: consolidateRisks(projects.map((p) => ({ id: p.id, title: p.name, risks: p.projectRisks }))) };
}
