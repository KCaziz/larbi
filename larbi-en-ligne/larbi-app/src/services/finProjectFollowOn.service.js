import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { budgetView } from './finProjectBudget.service.js';

/**
 * GP03-F008, GP04-F007, GP06-F008, GP07-F008 (workbook, 2026-12-23): a project that ends opens the next one — the idea
 * becomes a startup being created (GP03 → GP04), the startup being created hands over to its operation (GP04 → GP05), a shop
 * extends to a new activity or premises (GP06 → GP06), a professional opens the next mission (GP07 → GP07). The workbook's
 * rule: « seules les données admissibles sont reprises, sans ressaisie », and the costs are never counted twice.
 *
 * So the new project carries, once: the confirmed SWOT factors, the confirmed hypotheses and the strategies — never the
 * plan, the objectives or the tasks of the old one. The costs stay where they were spent; the new project only shows
 * them « pour mémoire ». The section of the old file that allows the move is the gate, and gets the new project's id.
 */

const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';

export const FOLLOW_ON = {
  GP03: { section: 'GP03-F008', to: 'GP04', link: 'gp04Ref', ready: (r) => r.costsValidated === true, missing: 'Coûts admissibles validés' },
  GP04: { section: 'GP04-F007', to: 'GP05', link: 'target', ready: (r) => r.constitutionProof === true && known(r.validatedBy), missing: 'Preuve de constitution et visa' },
  GP06: { section: 'GP06-F008', to: 'GP06', link: null, ready: (r) => r.currentValid === true && r.changesActivity !== true, missing: 'Situation actuelle valide, sans changement d’activité' },
  GP07: { section: 'GP07-F008', to: 'GP07', link: null, ready: (r) => r.accepted === true, missing: 'Mission acceptée' },
  // GP05-F007 (2026-12-23): « extension scale-up distincte » — the scale-up is its own project, never an extension of this one;
  // a label expired or absent gives a warning: no advantage is presumed for the new project.
  GP05: {
    section: 'GP05-F007', to: 'GP05', link: 'scaleUpRef', ready: (r) => r.scaleUp === true, missing: 'Extension scale-up demandée',
    warning: (r, now) => (r.status !== 'acquis' || !r.validUntil || new Date(r.validUntil) < now ? 'Label expiré ou absent : aucun avantage n’est présumé pour le projet scale-up.' : null),
  },
};

/** What the next project takes from the old file: confirmed knowledge only. */
export function carriedDossier(dossier, to) {
  const d = dossier ?? {};
  return {
    model: to,
    mode: d.mode ?? 'essentiel',
    tools: d.tools ?? [],
    swot: (d.swot ?? []).filter((f) => f.confirmed === true),
    strategies: d.strategies ?? [],
    smart: [],
    bmc: d.bmc ?? { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' },
    hypotheses: (d.hypotheses ?? []).filter((h) => h.decision === 'confirmee'),
    chrono: { startAt: null, unit: d.chrono?.unit ?? 'semaine', items: [] },
    checklist: [],
    indicators: [],
  };
}

export async function followOnView(prisma, ctx, projectId, now = new Date()) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'read');
  const rule = FOLLOW_ON[project.dossier?.model];
  const origin = project.originProjectId ? await prisma.finBusinessProject.findFirst({ where: { id: project.originProjectId, businessId: ctx.business.id }, select: { id: true, name: true, currency: true } }) : null;
  const memo = origin ? (await budgetView(prisma, ctx, origin.id)).bases.realised ?? 0 : null;
  const next = await prisma.finBusinessProject.findMany({ where: { businessId: ctx.business.id, originProjectId: projectId }, select: { id: true, name: true, createdAt: true } });
  if (!rule) return { applicable: false, origine: origin && { ...origin, coutsPourMemoire: memo }, suivants: next };
  const section = project.modelFile?.[rule.section] ?? {};
  return { applicable: true, vers: rule.to, section: rule.section, avertissement: rule.warning ? rule.warning(section, now) : null, pret: rule.ready(section), manquant: rule.ready(section) ? null : rule.missing, origine: origin && { ...origin, coutsPourMemoire: memo }, suivants: next };
}

export async function openFollowOn(prisma, ctx, projectId, { name }) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'manage');
  const rule = FOLLOW_ON[project.dossier?.model];
  if (!rule) throw new HttpError(422, 'This model opens no follow-on project', { reason: 'noFollowOn' });
  const section = project.modelFile?.[rule.section] ?? {};
  if (!rule.ready(section)) throw new HttpError(422, 'The project file does not allow the move yet', { reason: 'followOnNotReady', missing: rule.missing });
  return prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessProject.create({
      data: { businessId: ctx.business.id, name, kind: project.kind, nature: project.nature, currency: project.currency, budget: 0, originProjectId: project.id, dossier: carriedDossier(project.dossier, rule.to), ...(rule.to === 'GP05' ? { modelFile: { 'GP05-F007': { status: 'sans' } } } : {}) },
    });
    // The gate of the old file now names the project it opened (no second follow-on from a filled link by mistake).
    if (rule.link) {
      await tx.finBusinessProject.update({ where: { id: project.id }, data: { modelFile: { ...(project.modelFile ?? {}), [rule.section]: { ...section, [rule.link]: created.id } }, version: { increment: 1 } } });
    }
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.followOn', objectType: 'project', objectId: created.id, details: { from: project.id, model: rule.to } });
    return { projet: created };
  });
}
