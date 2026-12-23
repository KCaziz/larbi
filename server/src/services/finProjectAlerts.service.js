import { repatriationState, tradeModelOf } from './finProjectTrade.service.js';
import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need, realRollingCash } from './finDiaspora.service.js';
import { projectView } from './finDiasporaView.service.js';
import { alertSummary, projectAlerts, riskSummary, thresholdsOf } from '../utils/projectAlertRules.js';
import { loadOf } from '../utils/capacityRules.js';

/**
 * test.txt V2-O and V2-P (2026-12-23): the centre of alerts of a project and the register of its risks seen with the
 * project's threshold. The alerts come from figures the server already computes; each has its owner, its reason, an
 * action and a status. Every threshold is an internal setting, never a legal notice.
 */

const over = (project) => project.phase === 'closed' || project.phase === 'abandoned';

async function gather(prisma, project, config, now) {
  const risks = await prisma.finBusinessProjectRisk.findMany({ where: { projectId: project.id }, orderBy: { createdAt: 'asc' } });
  const view = projectView({ project, expenses: project.expenses, milestones: project.milestones, documents: project.costCenter?.documents ?? [], now });
  const cash = realRollingCash(project, now);
  const minCash = cash ? Math.min(...cash.semaines.map((w) => w.cash)) : null;
  const thresholds = thresholdsOf(config);
  // SOC-F026: the overloads, only against a declared capacity.
  const tasks = await prisma.finProjectTask.findMany({ where: { projectId: project.id }, select: { ownerName: true, effortHours: true, status: true } });
  const load = loadOf(tasks, project.capacity?.people ?? []);
  const alerts = projectAlerts({
    budget: project.baseline?.budget ?? project.budget,
    realised: view.realise.resultat,
    finalCost: view.coutFinal.resultat,
    milestones: project.milestones,
    risks,
    minCash,
    thresholds,
    states: config?.states ?? {},
    managerName: project.managerName ?? null,
    repatriation: tradeModelOf(project) === 'GP12' ? repatriationState(project.tradeFile ?? {}, now) : null,
    // MOD13 (2026-12-23): an alert shows only in the public and the context that use its module: the capacity is hidden
    // in the essential mode (MOD08), so is its overload; the data stay and the alert returns with the mode.
    overloaded: (project.dossier?.mode ?? 'essentiel') === 'essentiel' ? [] : load.people.filter((p) => p.status === 'overload'),
    now,
  });
  return { alerts, thresholds, risks };
}

/** GP-F07: the counts of a project's alerts, for its card on the steering view. */
export async function alertCountsOf(prisma, project, now = new Date()) {
  const { alerts } = await gather(prisma, project, project.alertConfig, now);
  return alertSummary(alerts);
}

export async function alertsView(prisma, ctx, projectId, now = new Date()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const { alerts, thresholds, risks } = await gather(prisma, project, project.alertConfig, now);
  return { version: project.version, seuils: thresholds, resume: alertSummary(alerts), alertes: alerts, risques: riskSummary(risks, thresholds.riskThreshold), interne: true };
}

export async function saveAlertConfig(prisma, ctx, projectId, body, ifMatch, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  if (over(project)) throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const before = thresholdsOf(project.alertConfig);
  const next = body.thresholds ? { ...before, ...body.thresholds } : before;
  const config = { thresholds: next, states: body.states ?? project.alertConfig?.states ?? {} };
  // Moving a threshold changes what the whole team is told: it asks for the right to manage.
  if (JSON.stringify(thresholdsOf(config)) !== JSON.stringify(before)) need(access, 'manage');
  const { alerts } = await gather(prisma, project, config, now);
  const unknown = Object.keys(config.states).filter((k) => !alerts.some((a) => a.key === k));
  if (unknown.length > 0) throw new HttpError(422, 'These alerts do not exist', { reason: 'unknownAlert', keys: unknown });
  const stamped = Object.fromEntries(Object.entries(config.states).map(([k, v]) => [k, { ...v, by: v.by ?? ctx.member.userId, at: v.at ?? now.toISOString() }]));
  const saved = { thresholds: next, states: stamped };
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { alertConfig: saved, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.alertConfig', objectType: 'project', objectId: projectId, details: { avant: project.alertConfig ?? null, apres: saved } });
    return { seuils: thresholdsOf(saved) };
  });
}
