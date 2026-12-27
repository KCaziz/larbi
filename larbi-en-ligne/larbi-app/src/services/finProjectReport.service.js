import { accessTo, need } from './finDiaspora.service.js';
import { budgetView } from './finProjectBudget.service.js';
import { ganttView } from './finProjectGantt.service.js';
import { changesView } from './finProjectChange.service.js';
import { allocationsView } from './finProjectAllocation.service.js';
import { reviewsView } from './finProjectReview.service.js';
import { alertsView } from './finProjectAlerts.service.js';
import { capacityView } from './finProjectCapacity.service.js';
import { reportPlan, reconcile } from '../utils/projectReportRules.js';

/**
 * test.txt V2-X, SOC-F046 (2026-12-23): the report of a project, for its public and its mode. It reads what the other panels
 * already show (nothing is recomputed here), leaves out what the public does not use, and says whether its figures agree.
 */
export async function projectReport(prisma, ctx, projectId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const mode = project.dossier?.mode ?? null;
  const plan = reportPlan(ctx.business.publicKey ?? null, mode);
  const has = (s) => plan.sections.includes(s);
  const budget = await budgetView(prisma, ctx, projectId);
  // A plan nobody entered is « non calculé », not a gap of the whole budget.
  const planTotal = (project.budgetPlan?.lines ?? []).length > 0 ? budget.plan.total ?? null : null;
  const costs = await prisma.finBusinessProjectExpense.findMany({ where: { projectId }, select: { amount: true, currency: true, paidAt: true, status: true, stage: true } });
  const content = {
    cadrage: { nom: project.name, nature: project.nature, responsable: project.managerName ?? null, phase: project.phase, devise: project.currency, modele: project.dossier?.model ?? null, mode },
    objectifs: (project.dossier?.smart ?? []).map((o) => ({ libelle: o.label, cible: o.target ?? null, mesure: o.measure ?? null })),
    jalons: (await prisma.finBusinessProjectMilestone.findMany({ where: { projectId }, orderBy: { dueAt: 'asc' }, select: { label: true, weight: true, dueAt: true, status: true } })),
    budget: { reference: budget.bases.reference, realise: budget.bases.realised, engage: budget.bases.committed, paye: budget.bases.paid, planTotal, ecartPlanReference: planTotal === null ? null : budget.ecartPlanReference },
  };
  if (has('risques')) {
    const risks = await prisma.finBusinessProjectRisk.findMany({ where: { projectId }, select: { title: true, probability: true, impact: true, status: true } });
    content.risques = risks.map((r) => ({ titre: r.title, score: r.probability * r.impact, statut: r.status }));
  }
  if (has('revues')) {
    const r = await reviewsView(prisma, ctx, projectId, now);
    content.revues = { total: r.synthese.total, derniere: r.synthese.derniere ?? null, actionsOuvertes: r.synthese.actionsOuvertes.length };
  }
  if (has('planning')) content.planning = await ganttView(prisma, ctx, projectId);
  if (has('alertes')) {
    const a = await alertsView(prisma, ctx, projectId, now);
    content.alertes = a.alertes.filter((x) => x.status !== 'resolved').map((x) => ({ cle: x.key, gravite: x.severity ?? null }));
  }
  if (has('changements')) {
    const c = await changesView(prisma, ctx, projectId);
    content.changements = { total: c.changements.length, enAttente: c.enAttente, versionReference: c.referenceVersion };
  }
  if (has('analytique')) {
    const a = await allocationsView(prisma, ctx, projectId);
    content.analytique = { lignes: a.allocations?.length ?? 0, totaux: a.totaux ?? null };
  }
  if (has('capacite')) {
    const c = await capacityView(prisma, ctx, projectId);
    content.capacite = { surcharges: c.overloaded, sansCapacite: c.people.filter((p) => p.status === 'unknown').length };
  }
  const reconciliation = reconcile({ budget: { reference: budget.bases.reference, plan: planTotal, paid: budget.bases.paid }, costs, currency: project.currency });
  return { genereLe: now.toISOString(), public: ctx.business.publicKey ?? null, mode, sections: plan.sections, exclus: plan.excluded, contenu: content, reconciliation };
}
