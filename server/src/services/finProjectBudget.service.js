import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { projectView } from './finDiasporaView.service.js';
import { basesOf, cashHorizon, changedLines, flowReconciliation, frozenLines, linkProblem, measureRegistry, measureSnapshot, planProblem, planView, reconcile, snapshotView } from '../utils/projectBudgetRules.js';

// SOC-F031: the real payments of the organisation the owner's flows name.
async function paymentsOf(prisma, ctx, flows) {
  const ids = [...new Set((flows ?? []).map((f) => f.paymentId).filter(Boolean))];
  if (ids.length === 0) return [];
  return prisma.finBusinessPayment.findMany({ where: { id: { in: ids }, businessId: ctx.business.id, deletedAt: null }, select: { id: true, value: true, currency: true, receivedAt: true } });
}

/**
 * test.txt V2-M and V2-N (2026-12-23): the budget plan of a project and its register of measures. The plan is a JSON
 * kept on the project (lines by lot, period and nature, scenarios, the owner's flows); the figures it is compared with
 * come from the project's own expenses, fundings and milestones, computed once by `projectView`. Nothing here writes
 * an accounting entry: a forecast stays a forecast.
 */

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';

function figures(project) {
  return projectView({ project, expenses: project.expenses, milestones: project.milestones, documents: project.costCenter?.documents ?? [] });
}

const horizonOf = (p) => cashHorizon({ context: p.qualification?.context ?? null, startAt: p.startAt ?? p.dossier?.chrono?.startAt ?? null, targetAt: p.targetAt ?? null });

export async function budgetView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const view = figures(project);
  const frozen = project.baseline?.budgetPlan ?? null;
  const plan = planView({ plan: project.budgetPlan ?? { lines: [], scenarios: [], flows: [] }, currency: project.currency, frozen, fundings: project.fundings ?? [], horizon: horizonOf(project) });
  const bases = basesOf({
    referenceBudget: project.baseline?.budget ?? project.budget,
    realised: view.realise.resultat,
    committed: view.resteEngage.resultat,
    restToDo: project.remainingToDo ?? null,
    paid: view.paye,
  });
  // The plan compared with the reference budget: a plan that does not add up to it is shown, never silently corrected.
  const gap = plan.total === null ? null : Math.round((plan.total - bases.reference) * 100) / 100;
  const flows = project.budgetPlan?.flows ?? [];
  // The recent real payments a flow can be matched with (newest first).
  const recent = await prisma.finBusinessPayment.findMany({ where: { businessId: ctx.business.id, deletedAt: null }, orderBy: { receivedAt: 'desc' }, take: 200, select: { id: true, value: true, currency: true, receivedAt: true, document: { select: { number: true, kind: true } } } });
  const paiements = recent.map((p) => ({ id: p.id, montant: p.value, devise: p.currency, le: p.receivedAt, piece: p.document?.number ?? null, sens: p.document?.kind ?? null }));
  return { devise: project.currency, version: project.version, approuve: Boolean(project.budgetApprovedAt), plan, bases, ecartPlanReference: gap, rapprochementFlux: flowReconciliation(flows, await paymentsOf(prisma, ctx, flows)), paiements };
}

export async function saveBudgetPlan(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const problem = planProblem(body);
  if (problem) throw new HttpError(422, 'The budget plan is not consistent', problem);
  const linked = linkProblem(body.flows, await paymentsOf(prisma, ctx, body.flows));
  if (linked) throw new HttpError(422, 'A flow names a payment that cannot be its own', linked);
  for (const l of body.lines) {
    if (l.currency !== project.currency && !(l.rate && l.rateDate && l.rateSource)) {
      throw new HttpError(422, 'An amount in another currency needs its dated and sourced rate', { reason: 'rateRequired', path: ['lines', l.id] });
    }
  }
  // Since the approval (J3) the lines are the reference: they can no longer move, scenarios and flows still can.
  const frozen = project.baseline?.budgetPlan ?? null;
  const changed = changedLines(frozen, body.lines);
  if (changed.length > 0) throw new HttpError(422, 'The reference budget lines are frozen since the approval', { reason: 'budgetPlanFrozen', ids: changed });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { budgetPlan: body, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.budgetPlan', objectType: 'project', objectId: projectId, details: { avant: project.budgetPlan ?? null, apres: body } });
    return planView({ plan: body, currency: project.currency, frozen, fundings: project.fundings ?? [], horizon: horizonOf(project) });
  });
}

/** The copy of the lines to freeze at the approval. */
export const budgetPlanForBaseline = (project) => (project.budgetPlan ? frozenLines(project.budgetPlan) : null);

// DATA-30: the date of the last fact of each kind, for the freshness of the measures.
const latest = (rows, pick) => rows.map(pick).filter(Boolean).map((d) => new Date(d)).sort((a, b) => b - a)[0] ?? null;
const lastFactsOf = (project) => ({
  depenses: latest(project.expenses ?? [], (e) => e.updatedAt ?? e.spentAt),
  jalons: latest(project.milestones ?? [], (m) => m.updatedAt ?? m.acceptedAt ?? m.createdAt),
  financements: latest(project.fundings ?? [], (f) => f.updatedAt ?? f.createdAt),
});

export async function measuresView(prisma, ctx, projectId) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const view = figures(project);
  return { ...measureRegistry({ view, lastFacts: lastFactsOf(project) }), devise: project.currency, rapprochement: reconcile(view), releves: await snapshotsOf(prisma, ctx, projectId) };
}

/** DATA-50: the registers recorded for this project, newest first, each measure with the version of its formula. */
async function snapshotsOf(prisma, ctx, projectId) {
  const rows = await prisma.finOrganizationJournal.findMany({
    where: { businessId: ctx.business.id, objectType: 'project', objectId: projectId, action: 'project.measures' },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { name: true } } },
    take: 50,
  });
  return snapshotView(rows.map((r) => ({ le: r.createdAt, par: r.actor?.name ?? null, origine: r.details?.origine ?? 'manuel', empreinte: r.details?.eventId ?? null, mesures: r.details?.mesures ?? [] })));
}

/**
 * DATA-50 (2026-12-23): record the register as it stands — each value with the version of the formula that gave it — so a
 * later change of formula never rewrites what was measured. Recorded on request and with each review of the project.
 */
export async function recordMeasures(tx, ctx, project, origine = 'manuel', now = new Date()) {
  const register = measureRegistry({ view: figures(project), lastFacts: lastFactsOf(project), now });
  await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.measures', objectType: 'project', objectId: project.id, details: { origine, eventId: register.eventId, mesures: measureSnapshot(register) } });
  return register;
}

export async function snapshotMeasures(prisma, ctx, projectId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  const register = await recordMeasures(prisma, ctx, project, 'manuel', now);
  return { empreinte: register.eventId, calculeLe: register.calculeLe, releves: await snapshotsOf(prisma, ctx, projectId) };
}
