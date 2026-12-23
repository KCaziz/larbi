import { statusChanges, NEAR_THRESHOLD } from './finTransition.service.js';
import { HttpError } from '../utils/httpError.js';
import { checkVersion, journal } from './finOrganization.service.js';
import { accessTo, need } from './finDiaspora.service.js';
import { cardStatus } from './finAeFormalities.service.js';
import { registerFigures } from './finRegister.service.js';

/**
 * test.txt V2-J, model GP01 (2026-12-23) — the auto-entrepreneur's project.
 * GP01-F001: the holder's file is the auto-entrepreneur's own (activity, card, start, NIF, CASNOS, account), read from
 * the organisation and never asked twice; the company's identity, partners and capital are not asked at all. A missing
 * piece blocks the execution (J4), never the idea.
 * GP01-F002: the missions (offer and quote) with the price, the hours and the time available; a mission is a forecast,
 * it never makes revenue. The hourly rate is the net price over the hours; the load is checked against the hours available.
 */

export const GP01_HOLDER_FIELDS = ['name', 'activity', 'card', 'startedAt', 'taxId', 'casnos', 'account'];
// What an auto-entrepreneur's project never asks.
export const GP01_HIDDEN = ['companyIdentity', 'partners', 'capital'];

/** The holder's file of an auto-entrepreneur's organisation: what is there and what is missing. */
export function holderFile(business, now = new Date()) {
  const ae = business.aeFormalities && typeof business.aeFormalities === 'object' ? business.aeFormalities : {};
  const card = cardStatus(ae.carte ?? null, now);
  const present = {
    name: Boolean(business.name?.trim()),
    activity: Boolean(ae.activite?.intitule || business.activity),
    card: ['valide', 'expire_bientot', 'sans_expiration'].includes(card.statut),
    startedAt: Boolean(ae.debutLe || business.activityStartedAt),
    taxId: Boolean(business.taxId?.trim()),
    casnos: Boolean(ae.etapes?.casnos),
    account: Boolean(business.linkedAccountId || business.proAccountRef),
  };
  const missing = GP01_HOLDER_FIELDS.filter((f) => !present[f]);
  return { champs: GP01_HOLDER_FIELDS.map((f) => ({ cle: f, present: present[f] })), manquants: missing, carte: card.statut, masques: GP01_HIDDEN, executionBloquee: missing.length > 0 };
}

/** Whether a project follows GP01 in an auto-entrepreneur's organisation. */
export const isGp01 = (project, business) => business.publicKey === 'PUB-02' && (project.dossier?.model ?? 'GP01') === 'GP01';

const ratio = (a, b) => (b > 0 ? Math.round((a / b) * 100) / 100 : null);

/** The missions and what they mean: the hourly rate of each, the load against the hours available. Never revenue. */
export function missionsView(stored) {
  const data = stored && typeof stored === 'object' ? stored : {};
  const missions = (data.missions ?? []).map((m) => ({
    ...m,
    // Centimes over hours: the hourly rate in centimes, « non calculé » without hours.
    tauxHoraire: m.hours > 0 && m.priceNet !== null && m.priceNet !== undefined ? Math.round(m.priceNet / m.hours) : null,
  }));
  const hours = missions.reduce((n, m) => n + (m.hours ?? 0), 0);
  const priced = missions.filter((m) => m.priceNet !== null && m.priceNet !== undefined);
  const available = data.availableHours ?? null;
  const floor = data.minHourlyRate ?? null;
  return {
    heuresDisponibles: available,
    tauxPlancher: floor,
    missions,
    heuresPrevues: hours,
    // The load is only judged against hours the person gave; none given = not judged.
    surcharge: available === null ? null : hours > available,
    chargePct: available ? ratio(hours * 100, available) : null,
    prixPrevu: priced.reduce((n, m) => n + m.priceNet, 0),
    sousLePlancher: floor === null ? [] : missions.filter((m) => m.tauxHoraire !== null && m.tauxHoraire < floor).map((m) => m.id),
    // GP01-F002: a quote or an order is a forecast; the revenue is what is cashed, in the register.
    chiffreAffaires: 0,
    budgetTest: missions.reduce((n, m) => n + (m.testBudget ?? 0), 0),
  };
}

/**
 * GP01-F003 to F008 and F020: the project reads the auto-entrepreneur's register, never a second ledger — the collected
 * turnover net of refunds, the expenses paid TTC, the cash margin, the receivables and payables still due, the cash, the
 * taxable turnover and the ceiling. The real hourly rate is the collected turnover over the hours really worked (GP01-T007:
 * 92 000 over 40 h = 2 300 DA/h). The ceiling ratio is « à vérifier » until the year is closed by its owner (GP01-T008).
 */
export function registerOf(r, missions) {
  const g = r.gestion;
  const hoursDone = (missions ?? []).reduce((n, m) => n + (m.hoursDone ?? 0), 0);
  const closed = r.cloture?.fermee === true;
  return {
    annee: r.annee,
    caEncaisseNet: g.caEncaisseNet,
    caFactureNet: g.caFactureNet,
    depensesNettes: g.depensesNettes,
    marge: g.marge,
    creances: g.creances?.reste ?? null,
    dettes: g.dettes?.reste ?? null,
    aRembourser: g.aRembourser?.clients ?? 0,
    tresorerie: g.tresorerie?.fin?.total ?? null,
    heuresReelles: hoursDone > 0 ? hoursDone : null,
    tauxHoraireReel: hoursDone > 0 ? Math.round(g.caEncaisseNet / hoursDone) : null,
    caImposable: r.caImposable?.net ?? null,
    seuil: r.seuil ? { ...r.seuil, statut: closed ? 'valide' : 'a_verifier' } : null,
    vide: r.vide,
  };
}

export async function gp01View(prisma, ctx, projectId, now = new Date(), year = now.getUTCFullYear()) {
  const { project } = await accessTo(prisma, ctx, projectId);
  const business = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id } });
  if (!isGp01(project, business)) return { applicable: false };
  const figures = await registerFigures(prisma, business, year);
  const registre = registerOf(figures, project.missions?.missions);
  // GP01-F009 (2026-12-23): the project shows how close the ceiling is and the status history; preparing the move stays in the status screen, never automatic.
  const changes = await statusChanges(prisma, business);
  const part = registre.seuil?.part ?? null;
  const evolution = { part, aPreparer: part != null && part >= NEAR_THRESHOLD, historique: changes.map((c) => ({ de: c.fromStatus, vers: c.toStatus, effectiveAt: c.effectiveAt })) };
  return { applicable: true, dossierTitulaire: holderFile(business, now), missions: missionsView(project.missions), registre, evolution, version: project.version };
}

export async function saveGp01Missions(prisma, ctx, projectId, body, ifMatch) {
  const { project, access } = await accessTo(prisma, ctx, projectId);
  need(access, 'contribute');
  checkVersion(project, ifMatch);
  const business = await prisma.finBusiness.findUnique({ where: { id: ctx.business.id } });
  if (!isGp01(project, business)) throw new HttpError(422, 'Only an auto-entrepreneur project has missions here', { reason: 'notGp01' });
  if (project.phase === 'closed' || project.phase === 'abandoned') throw new HttpError(422, 'The project is over', { reason: 'projectOver' });
  const ids = body.missions.map((m) => m.id);
  if (new Set(ids).size !== ids.length) throw new HttpError(422, 'Each mission once', { reason: 'duplicateMission' });
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.finBusinessProject.updateMany({ where: { id: projectId, version: project.version }, data: { missions: body, version: { increment: 1 } } });
    if (count === 0) throw new HttpError(409, 'Changed since you read it', { reason: 'staleVersion' });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'project.missions', objectType: 'project', objectId: projectId, details: { avant: project.missions ?? null, missions: ids.length } });
    return missionsView(body);
  });
}
