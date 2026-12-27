import { listProjects } from './finDiaspora.service.js';
import { alertCountsOf } from './finProjectAlerts.service.js';
import { GATE_OF } from './finProjectLifecycle.service.js';

/**
 * GP-F07, SOC-F008 (2026-12-23) — the steering view of the projects: one card per project the person may read (the server
 * restricts the list: the managers see every project, the others only those shared with them in force). Each card carries
 * its progress, its milestones, its budget against the real, its alerts and its indicators, every figure computed here by
 * the same functions as the project's own screens — the screen only filters and sorts what it receives.
 *
 * A figure that cannot be computed is null (« non calculé »), never 0.
 */

const ACCEPTED = 'accepted';

function milestonesOf(project, now) {
  const list = project.milestones ?? [];
  const open = list.filter((m) => m.status !== ACCEPTED && m.dueAt);
  const next = open.filter((m) => new Date(m.dueAt) >= now).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))[0] ?? null;
  return {
    total: list.length,
    acceptes: list.filter((m) => m.status === ACCEPTED).length,
    enRetard: project.calcul.jalonsEnRetard,
    prochain: next ? { libelle: next.label, echeance: next.dueAt } : null,
  };
}

export async function steeringView(prisma, ctx, now = new Date()) {
  const projects = await listProjects(prisma, ctx);
  const cards = [];
  for (const p of projects) {
    const alerts = await alertCountsOf(prisma, p, now);
    const budget = p.baseline?.budget ?? p.budget;
    const realised = p.calcul.realise.resultat;
    cards.push({
      id: p.id,
      nom: p.name,
      code: p.code ?? null,
      type: p.kind ?? p.nature ?? null,
      modele: p.dossier?.model ?? null,
      mode: p.dossier?.mode ?? null,
      phase: p.phase,
      jalon: GATE_OF[p.phase] ?? null,
      statut: p.status,
      acces: p.acces,
      responsable: p.managerName ?? null,
      devise: p.currency,
      echeance: p.targetAt ?? null,
      avancement: p.calcul.avancement.resultat,
      budget: { reference: budget, approuve: Boolean(p.budgetApprovedAt), realise: realised, part: budget > 0 && realised !== null ? Math.round((realised / budget) * 1000) / 1000 : null, coutFinal: p.calcul.coutFinal.resultat },
      jalons: milestonesOf(p, now),
      alertes: { actives: alerts.actives, hautes: alerts.hautes },
      indicateurs: { cpi: p.calcul.cpi.resultat, spi: p.calcul.spi.resultat },
      majLe: p.updatedAt,
    });
  }
  return { projets: cards, calculeLe: now.toISOString() };
}
