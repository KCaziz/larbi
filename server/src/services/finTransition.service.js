import { HttpError } from '../utils/httpError.js';
import { registerFigures } from './finRegister.service.js';
import { journal } from './finOrganization.service.js';
import { createNotification } from './finNotification.service.js';
import { confirmedValue } from './regulatoryParams.service.js';
import { STARTUP_LABEL, TAX_OBLIGATIONS, TAX_RULE_KEYS } from '../constants/finTaxRules.js';
import { IFU_AE, IFU_GENERAL } from '../constants/finFiscalSocialRules.js';

// ECR-0051 (2026-12-07) « Passage à une structure supérieure » (Auto_Entrepreneurs, Micro_Importation).
//   Entrées : CA annuel (prérempli autorisé, NULL ≠ 0), projet de développement, effectif, statut actuel
//   (choix d'une liste versionnée).
//   Actions : comparer parcours ; lister démarches (événement transitions.mis-a-jour.v1, au journal) ;
//   simuler coûts (sans écriture).
//   Résultats : feuille de transition, scénarios, documents à obtenir.
//   États : pas d'intention déclarée → exploration guidée ; données manquantes ou non confirmées ;
//   simulation sans règles validées → chiffres bloqués ; modifié ailleurs → 409.
//   Notification NOT-00051 : « Proche d'un seuil : dossier transition suggéré. »
// CMP-004 « Transition de structure »: conditions, charges, démarches, trésorerie, activité, coûts
// administratifs, risques et hypothèses — « sans recommandation ». PAR-0116: « aucune automatisation
// juridique non validée »: no figure of tax comes from a rule the administrator has not confirmed (DEC-001):
// the IFU from PARM-002 and its ceiling from PARM-003; the real regime and the social charges are never
// computed here — R45-E: their rates are those of the référentiel, shown as text. The administrative costs are the ones the person enters.
// DEFAULTS (to validate): the list of statuses and what each allows next; « proche » from 80 % of the
// ceiling; the steps and documents of each sheet (indicative, to check with a professional); the persons
// notified (owner and finance managers), once a year.

export const TRANSITION_STATUS_LIST_VERSION = '2026-12';
// rank: 1 = individual at the IFU, 2 = individual at the real regime, 3 = company.
export const TRANSITION_STATUSES = [
  { key: 'auto_entrepreneur', rank: 1, regime: 'ifu', person: 'physique', liability: 'personnelle', sheet: null },
  { key: 'personne_physique_ifu', rank: 1, regime: 'ifu', person: 'physique', liability: 'personnelle', sheet: null },
  { key: 'personne_physique_reel', rank: 2, regime: 'irg', person: 'physique', liability: 'personnelle', sheet: 'individual' },
  { key: 'eurl', rank: 3, regime: 'reel', person: 'morale', liability: 'apports', sheet: 'company' },
  { key: 'sarl', rank: 3, regime: 'reel', person: 'morale', liability: 'apports', sheet: 'company' },
  { key: 'snc', rank: 3, regime: 'irg', person: 'morale', liability: 'indefinie', sheet: 'company' },
  { key: 'spas', rank: 3, regime: 'reel', person: 'morale', liability: 'apports', sheet: 'company' },
  { key: 'spa', rank: 3, regime: 'reel', person: 'morale', liability: 'apports', sheet: 'company' },
];
// R45-E (2026-12-15): what the « Référentiel juridique, fiscal et comptable 2026 » says of each status — the fiscal
// sheet (F01 IFU, F01AE IFU of the auto-entrepreneur, F03 real IRG-BIC, F04 real IBS) and the social regimes
// (CASNOS of the self-employed, its flat rate for the auto-entrepreneur, CNAS of the employees). The client shows
// their rates (i18n regimeGuide.*): « rien n'est renseigné ni le régime ni les cotisations » no longer.
const FISCAL_CODE = { auto_entrepreneur: 'F01AE', personne_physique_ifu: 'F01', personne_physique_reel: 'F03', snc: 'F03' };
const fiscalCodeOf = (s) => FISCAL_CODE[s.key] ?? 'F04';
function socialCodesOf(s, employer) {
  const own = s.key === 'auto_entrepreneur' ? 'CASNOS_AE' : 'CASNOS';
  // A company always has its managers (CASNOS if not salaried) and, most often, employees; an individual only when
  // it employs someone.
  return s.person === 'morale' || employer ? [own, 'CNAS'] : [own];
}
// « Startup : régime du réel ; label → exonérée » — the label is for a company (SPAS is reserved to the certified
// startups, form J08 of the référentiel).
const labelOf = (s) => (s.person === 'morale' ? { annees: STARTUP_LABEL.years, renouvellement: STARTUP_LABEL.renewalYears, requis: s.key === 'spas' } : null);

export const TRANSITION_STATUS_KEYS = TRANSITION_STATUSES.map((s) => s.key);
const statusOf = (key) => TRANSITION_STATUSES.find((s) => s.key === key) ?? null;
const DEFAULT_STATUS_OF_PUBLIC = { 'PUB-02': 'auto_entrepreneur', 'PUB-08': 'personne_physique_reel' };
// The ceiling is « near » from this share of it.
export const NEAR_THRESHOLD = 0.8;
const NOTIFIED = ['owner', 'finance_manager'];

// The default sheet of each kind of target: label keys (translated by the client), indicative.
const SHEETS = {
  individual: {
    step: ['regimeChange', 'registerUpdate', 'bookkeeping', 'socialUpdate', 'bankUpdate'],
    document: ['identity', 'premises', 'lastReturns', 'socialCertificate'],
  },
  company: {
    step: ['nameCertificate', 'statutes', 'capitalDeposit', 'publication', 'registration', 'taxId', 'socialAffiliation', 'bankAccount', 'transferAssets', 'closeOld'],
    document: ['identity', 'birthCertificate', 'criminalRecord', 'premises', 'nameCertificateDoc', 'statutesDoc', 'capitalCertificate', 'lastReturns', 'socialCertificate'],
  },
};

/** The structures one can move to from a status: a larger one; between companies, another form. */
export function targetsOf(current) {
  const from = statusOf(current);
  if (!from) return [];
  return TRANSITION_STATUSES.filter((s) => s.key !== from.key && (s.rank > from.rank || (from.rank === 3 && s.rank === 3))).map((s) => s.key);
}

const yearBounds = (year) => ({ gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) });

/**
 * The turnover of the year read against the ceiling; null without any sale invoice. 2026-12-20 (the client: « pour le
 * plafond, pas facturé : encaissé, avec soustraction des avoirs et des remboursements des contrats annulés »): the
 * taxable turnover of the register — the invoices collected, excluding tax, less the refunds and credit notes.
 */
async function invoicedRevenue(prisma, business, year) {
  const docs = await prisma.finBusinessDocument.findMany({
    where: { businessId: business.id, kind: 'sale', docType: { in: ['invoice', 'credit_note'] }, state: 'issued', currency: business.currency, issuedAt: yearBounds(year), archivedAt: null, deletedAt: null },
    select: { docType: true, amountExcl: true },
  });
  if (!docs.length) return null;
  return (await registerFigures(prisma, business, year)).caImposable.net;
}

/** The regulatory values this screen may use: null when not confirmed (never the candidate). */
async function rules() {
  const [rate, ceiling, forms, social] = await Promise.all([confirmedValue('PARM-002'), confirmedValue('PARM-003'), confirmedValue(TAX_RULE_KEYS.forms), confirmedValue('PARM-005')]);
  // A value that is not a number (a sentence answered by mistake) is not usable: as if not confirmed.
  const number = (v) => (v !== null && Number.isFinite(Number(v)) ? Number(v) : null);
  // 2026-12-20 (the client confirmed: « le seuil c'est 500 millions [de centimes] » = 5 000 000 DA for the
  // auto-entrepreneur, 0.5 %): the confirmed parameters when published, else the référentiel's values. The general
  // IFU has its own ceiling (8 M DA) and its rate depends on the activity: no single rate for it here.
  return {
    ifuRate: number(rate) ?? IFU_AE.rate,
    // PARM-003 is in dinars; the engine counts in centimes.
    ceiling: number(ceiling) === null ? IFU_AE.ceiling : Math.round(number(ceiling) * 100),
    generalCeiling: IFU_GENERAL.ceiling,
    formsConfirmed: forms !== null,
    social,
  };
}

// The warning steps of the ceiling (the client, 2026-12-20): 70, 80, 90 and 100 %, and beyond.
export const CEILING_STEPS = [0.7, 0.8, 0.9, 1];

const ceilingOf = (status, r) => (status.key === 'auto_entrepreneur' ? r.ceiling : r.generalCeiling);

function thresholdOf(status, revenue, r) {
  if (!status || status.regime !== 'ifu') return { statut: 'non_applicable' };
  const ceiling = ceilingOf(status, r);
  if (revenue === null) return { statut: 'inconnu', plafond: ceiling };
  const part = ceiling > 0 ? revenue / ceiling : 1;
  const step = [...CEILING_STEPS].reverse().find((s) => part >= s) ?? null;
  return {
    statut: revenue > ceiling ? 'depasse' : part >= NEAR_THRESHOLD ? 'proche' : 'ok',
    plafond: ceiling,
    chiffreAffaires: revenue,
    part: Math.round(part * 1000) / 1000,
    palier: revenue > ceiling ? 'depasse' : step === null ? null : Math.round(step * 100),
    marge: ceiling - revenue,
    seuilProche: NEAR_THRESHOLD,
  };
}

/** One path of the comparison (CMP-004): conditions, charges, obligations, costs, hypotheses. No recommendation. */
function pathOf(key, { revenue, headcount, items, current }, r) {
  const s = statusOf(key);
  const employer = (headcount ?? 0) > 0;
  const forms = [...new Set(TAX_OBLIGATIONS.filter((o) => o.regimes.includes(s.regime) && (!o.employer || employer)).map((o) => o.form))];
  const pending = [];
  let tax;
  if (s.regime === 'ifu') {
    const ceiling = ceilingOf(s, r);
    if (revenue === null) tax = { statut: 'donnees_manquantes' };
    else if (revenue > ceiling) tax = { statut: 'hors_plafond' };
    else if (s.key !== 'auto_entrepreneur') tax = { statut: 'referentiel', code: fiscalCodeOf(s) };
    else tax = { statut: 'estime', montant: Math.max(IFU_AE.minimum, Math.round(revenue * r.ifuRate)), taux: r.ifuRate, minimum: IFU_AE.minimum };
  } else {
    // The real regime taxes the result, not the turnover: no figure here, the rates of the référentiel (R45-E).
    tax = { statut: 'referentiel', code: fiscalCodeOf(s) };
  }
  if (!r.formsConfirmed) pending.push(TAX_RULE_KEYS.forms);
  if (r.social === null) pending.push('PARM-005');
  const mine = items.filter((i) => i.target === key && i.status !== 'na');
  const withCost = mine.filter((i) => i.cost !== null);
  return {
    statut: key,
    actuel: key === current,
    personne: s.person,
    responsabilite: s.liability,
    regime: s.regime,
    chargesFiscales: tax,
    chargesSociales: r.social === null ? { statut: 'referentiel', codes: socialCodesOf(s, employer) } : { statut: 'texte', texte: r.social, codes: socialCodesOf(s, employer) },
    referentiel: { fiscal: fiscalCodeOf(s), social: socialCodesOf(s, employer), labelStartup: labelOf(s) },
    obligations: { formulaires: forms, aVerifier: !r.formsConfirmed },
    activite: { effectif: headcount, employeur: employer },
    // Paid once, out of the cash: what the person entered on the sheet.
    coutsAdministratifs: key === current ? null : { total: withCost.reduce((n, i) => n + i.cost, 0), renseignes: withCost.length, aRenseigner: mine.length - withCost.length },
    reglesEnAttente: [...new Set(pending)],
  };
}

function itemView(i) {
  return { id: i.id, cible: i.target, nature: i.kind, libelle: i.label, personnalise: i.custom, statut: i.status, cout: i.cost, faitLe: i.doneAt };
}

async function load(prisma, ctx) {
  return prisma.finBusinessTransition.findUnique({ where: { businessId: ctx.business.id }, include: { items: { orderBy: [{ target: 'asc' }, { position: 'asc' }] } } });
}

async function notifyNear(prisma, ctx, threshold, year) {
  if (!threshold.palier) return;
  const members = await prisma.finOrganizationMember.findMany({ where: { businessId: ctx.business.id, status: 'active', role: { in: NOTIFIED }, userId: { not: null } }, select: { userId: true } });
  for (const { userId } of members) {
    // Once a year per organisation and per step (70, 80, 90, 100 %, beyond): each step is new information.
    await createNotification(prisma, userId, { type: 'transition_threshold', params: { organisation: ctx.business.name, part: Math.round(threshold.part * 100) }, link: '/entreprise', referenceId: `${ctx.business.id}:transition:${year}:${threshold.palier}` });
  }
}

/** « Comparer parcours »: the profile (or the exploration), the ceiling, the paths and the sheet. */
export async function transitionView(prisma, ctx, now = new Date()) {
  const year = now.getUTCFullYear();
  const [profile, invoiced, r] = await Promise.all([load(prisma, ctx), invoicedRevenue(prisma, ctx.business, year), rules()]);
  const current = profile?.currentStatus ?? DEFAULT_STATUS_OF_PUBLIC[ctx.business.publicKey] ?? null;
  // 2026-12-20 (the client: « j'ai émis une facture mais ça n'a rien donné »): the invoices of the year, when there
  // are any, are the real figure; the declared amount serves only when there is no invoice yet.
  const revenue = invoiced ?? profile?.annualRevenue ?? null;
  const status = statusOf(current);
  const threshold = thresholdOf(status, revenue, r);
  await notifyNear(prisma, ctx, threshold, year);

  const missing = [];
  if (!profile) missing.push('profile');
  if (revenue === null) missing.push('annualRevenue');
  if (profile && profile.headcount === null) missing.push('headcount');
  const unconfirmed = [];
  if (profile && profile.statusListVersion !== TRANSITION_STATUS_LIST_VERSION) unconfirmed.push('currentStatus');
  if (profile && profile.revenueYear !== year) unconfirmed.push('revenueYear');

  const items = profile?.items ?? [];
  const targets = targetsOf(current);
  const inputs = { revenue, headcount: profile?.headcount ?? null, items, current };
  const target = profile?.targetStatus ?? null;
  const sheetItems = target ? items.filter((i) => i.target === target).map(itemView) : [];
  const live = sheetItems.filter((i) => i.statut !== 'na');
  return {
    exploration: !profile,
    profil: profile
      ? { chiffreAffaires: profile.annualRevenue, source: profile.revenueSource, annee: profile.revenueYear, projet: profile.project, effectif: profile.headcount, statutActuel: profile.currentStatus, versionListe: profile.statusListVersion, version: profile.version }
      : null,
    prerempli: { chiffreAffairesFactures: invoiced, annee: year, statutActuel: current },
    statuts: { version: TRANSITION_STATUS_LIST_VERSION, liste: TRANSITION_STATUSES.map((s) => ({ cle: s.key, rang: s.rank, regime: s.regime })) },
    manquants: missing,
    nonConfirmes: unconfirmed,
    seuil: threshold,
    cibles: targets,
    parcours: status ? [current, ...targets].map((key) => pathOf(key, inputs, r)) : [],
    feuille: target
      ? {
          cible: target,
          demarches: sheetItems.filter((i) => i.nature === 'step'),
          documents: sheetItems.filter((i) => i.nature === 'document'),
          avancement: { faits: live.filter((i) => i.statut === 'done').length, total: live.length },
          couts: { total: live.reduce((n, i) => n + (i.cout ?? 0), 0), aRenseigner: live.filter((i) => i.cout === null).length },
        }
      : null,
    feuillesOuvertes: [...new Set(items.map((i) => i.target))],
    peutModifier: ctx.permissions.includes('transition.write'),
    // AE correctifs T12: the statuses the organisation evolved to, and what the decision may choose.
    historique: await statusChanges(prisma, ctx.business),
    evolutions: targets.filter((key) => EVOLUTION_TARGETS[key]),
    espaceApres: publicAfter(profile),
  };
}

const assertStatus = (key) => {
  if (!statusOf(key)) throw new HttpError(422, 'Unknown status', { reason: 'statusUnknown' });
};

/** Declare or correct the profile, from the version read (409 if it changed meanwhile). */
export async function saveTransitionProfile(prisma, ctx, body, now = new Date()) {
  assertStatus(body.currentStatus);
  const existing = await load(prisma, ctx);
  if (existing && body.version !== existing.version) throw new HttpError(409, 'Changed meanwhile', { reason: 'versionConflict' });
  const data = {
    annualRevenue: body.annualRevenue,
    revenueSource: body.revenueSource ?? 'saisi',
    revenueYear: now.getUTCFullYear(),
    project: body.project ?? null,
    headcount: body.headcount ?? null,
    currentStatus: body.currentStatus,
    statusListVersion: TRANSITION_STATUS_LIST_VERSION,
  };
  // A new current status makes the target of the sheet meaningless when it is no longer above it.
  if (existing?.targetStatus && !targetsOf(body.currentStatus).includes(existing.targetStatus)) data.targetStatus = null;
  await prisma.$transaction(async (tx) => {
    const saved = existing
      ? await tx.finBusinessTransition.update({ where: { id: existing.id }, data: { ...data, version: { increment: 1 } } })
      : await tx.finBusinessTransition.create({ data: { ...data, businessId: ctx.business.id, createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'transition.profile', objectType: 'transition', objectId: saved.id, details: { event: 'transitions.mis-a-jour.v1', currentStatus: saved.currentStatus } });
  });
  return transitionView(prisma, ctx, now);
}

async function requireProfile(prisma, ctx) {
  const profile = await load(prisma, ctx);
  if (!profile) throw new HttpError(409, 'Declare the situation first', { reason: 'profileRequired' });
  return profile;
}

/** « Lister démarches »: the sheet of a target structure, with its default steps and documents the first time. */
export async function listTransitionSteps(prisma, ctx, { target }) {
  const profile = await requireProfile(prisma, ctx);
  if (!targetsOf(profile.currentStatus).includes(target)) throw new HttpError(422, 'Not a structure to move to', { reason: 'targetNotAllowed' });
  const already = profile.items.some((i) => i.target === target);
  await prisma.$transaction(async (tx) => {
    if (!already) {
      const sheet = SHEETS[statusOf(target).sheet];
      // From the auto-entrepreneur status, its own register is closed or updated first.
      const steps = profile.currentStatus === 'auto_entrepreneur' ? ['aeRegister', ...sheet.step] : sheet.step;
      const rows = [...steps.map((label) => ({ kind: 'step', label })), ...sheet.document.map((label) => ({ kind: 'document', label }))];
      await tx.finBusinessTransitionItem.createMany({ data: rows.map((row, position) => ({ transitionId: profile.id, target, ...row, position })) });
    }
    await tx.finBusinessTransition.update({ where: { id: profile.id }, data: { targetStatus: target, version: { increment: 1 } } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'transition.listed', objectType: 'transition', objectId: profile.id, details: { event: 'transitions.mis-a-jour.v1', target } });
  });
  return transitionView(prisma, ctx);
}

/** A step or a document of one's own on the current sheet. */
export async function addTransitionItem(prisma, ctx, body) {
  const profile = await requireProfile(prisma, ctx);
  if (!profile.targetStatus) throw new HttpError(409, 'List the steps of a structure first', { reason: 'noTarget' });
  const position = profile.items.filter((i) => i.target === profile.targetStatus).reduce((n, i) => Math.max(n, i.position + 1), 0);
  await prisma.$transaction(async (tx) => {
    const item = await tx.finBusinessTransitionItem.create({ data: { transitionId: profile.id, target: profile.targetStatus, kind: body.kind, label: body.label, custom: true, position, cost: body.cost ?? null } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'transition.item.added', objectType: 'transition', objectId: profile.id, details: { event: 'transitions.mis-a-jour.v1', item: item.id } });
  });
  return transitionView(prisma, ctx);
}

/** Done, not applicable or to do again; the indicative cost the person was quoted. */
export async function updateTransitionItem(prisma, ctx, itemId, body) {
  const profile = await requireProfile(prisma, ctx);
  const item = profile.items.find((i) => i.id === itemId);
  if (!item) throw new HttpError(404, 'Item not found', { reason: 'itemNotFound' });
  const data = {};
  if (body.status !== undefined) {
    data.status = body.status;
    data.doneAt = body.status === 'done' ? new Date() : null;
  }
  if (body.cost !== undefined) data.cost = body.cost;
  await prisma.$transaction(async (tx) => {
    await tx.finBusinessTransitionItem.update({ where: { id: item.id }, data });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'transition.item.updated', objectType: 'transition', objectId: profile.id, details: { event: 'transitions.mis-a-jour.v1', item: item.id, status: data.status ?? item.status } });
  });
  return transitionView(prisma, ctx);
}

/** « Simuler coûts »: the paths for another turnover or headcount. Nothing is written, no financial event. */
export async function simulateTransition(prisma, ctx, body) {
  const profile = await load(prisma, ctx);
  const current = body.currentStatus ?? profile?.currentStatus ?? DEFAULT_STATUS_OF_PUBLIC[ctx.business.publicKey] ?? null;
  assertStatus(current);
  const r = await rules();
  const inputs = { revenue: body.annualRevenue, headcount: body.headcount ?? profile?.headcount ?? null, items: profile?.items ?? [], current };
  return {
    simulation: true,
    hypotheses: { chiffreAffaires: body.annualRevenue, effectif: inputs.headcount, statutActuel: current },
    seuil: thresholdOf(statusOf(current), body.annualRevenue, r),
    parcours: [current, ...targetsOf(current)].map((key) => pathOf(key, inputs, r)),
  };
}

// ---- AE correctifs T12 (2026-12-20): the status evolved on the same organisation -------------------------------------
// The decision of the user: « la même organisation à qui on fait évoluer son statut ». What each target becomes: its
// public (its modules), its form on the organisation file and its tax regime (DEFAULTS, to validate: an individual
// moves to the micro-enterprise / TPE public; a company to the PME public, whose books are the SCF ones).
export const EVOLUTION_TARGETS = {
  personne_physique_ifu: { legalForm: 'micro_entreprise', taxRegime: 'ifu' },
  personne_physique_reel: { legalForm: 'micro_entreprise', taxRegime: 'irg' },
  eurl: { legalForm: 'entreprise', taxRegime: 'reel' },
  sarl: { legalForm: 'entreprise', taxRegime: 'reel' },
  snc: { legalForm: 'entreprise', taxRegime: 'irg' },
  spas: { legalForm: 'entreprise', taxRegime: 'reel' },
  spa: { legalForm: 'entreprise', taxRegime: 'reel' },
};
// The space the organisation moves to follows its size (loi 17-02 du 10/01/2017, art. 5–10): a very small enterprise
// (TPE: fewer than 10 people and a turnover under 40 million DA) is a micro-entreprise; above, a PME. The headcount
// and the turnover come from the transition profile (unknown → the usual case of an AE that grows: a TPE).
export const TPE_MAX_HEADCOUNT = 9;
export const TPE_MAX_REVENUE = 4_000_000_000; // 40 000 000 DA, in centimes
export const publicAfter = (profile) => ((profile?.headcount ?? 0) > TPE_MAX_HEADCOUNT || (profile?.annualRevenue ?? 0) > TPE_MAX_REVENUE ? 'PUB-06' : 'PUB-05');
const monthStart = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const ym = (d) => d.toISOString().slice(0, 7);

/**
 * AE correctifs §7 « Passage niveau supérieur » and T12: « changer statut/parcours après décision ; archive AE, transfert
 * contrôlé des soldes ouverts, aucune duplication facture/CA/paiement ; rapport/passeport AE avant date de transition,
 * nouveau parcours ensuite » — « ne pas basculer rétroactivement ni modifier l'historique ».
 *
 * The owner confirms the decision and its reason; the new status applies from a date of the current month (never
 * earlier, never later than today). Every full month before it is closed (the AE history cannot be changed any more);
 * the invoices, payments and balances still open simply carry on — nothing is copied, so nothing is counted twice. The
 * change is kept (from, to, date, reason, who) and the register reads the years before it under the old regime.
 */
export async function evolveStatus(prisma, ctx, body, now = new Date()) {
  const { business } = ctx;
  if (ctx.member?.role !== 'owner') throw new HttpError(403, 'Only the owner changes the status', { reason: 'ownerOnly' });
  if (body.confirm !== true) throw new HttpError(422, 'The owner confirms the decision', { reason: 'confirmationRequired' });
  const profile = await load(prisma, ctx);
  const current = profile?.currentStatus ?? DEFAULT_STATUS_OF_PUBLIC[business.publicKey] ?? null;
  if (!current) throw new HttpError(422, 'This organisation has no status to evolve from', { reason: 'noCurrentStatus' });
  if (!targetsOf(current).includes(body.target) || !EVOLUTION_TARGETS[body.target]) throw new HttpError(422, 'Not a structure this status moves to', { reason: 'targetNotAllowed', allowed: targetsOf(current) });
  const effectiveAt = new Date(`${body.effectiveAt}T00:00:00.000Z`);
  if (effectiveAt < monthStart(now) || effectiveAt > now) throw new HttpError(422, 'The change applies from a date of the current month, not later than today', { reason: 'effectiveDateOutOfRange' });
  const closedThere = await prisma.finLedgerPeriod.findFirst({ where: { businessId: business.id, status: 'closed', period: ym(effectiveAt) } });
  if (closedThere) throw new HttpError(409, 'This period is closed', { reason: 'periodClosed', period: ym(effectiveAt) });
  const to = { ...EVOLUTION_TARGETS[body.target], publicKey: publicAfter(profile) };
  // The full months before the date, from the organisation's first month: closed (its history is the AE's).
  const [firstDoc, firstMove] = await Promise.all([
    prisma.finBusinessDocument.findFirst({ where: { businessId: business.id, deletedAt: null }, orderBy: { issuedAt: 'asc' }, select: { issuedAt: true } }),
    prisma.finBusinessOwnerMove.findFirst({ where: { businessId: business.id, deletedAt: null }, orderBy: { movedAt: 'asc' }, select: { movedAt: true } }),
  ]);
  const first = new Date(Math.min(new Date(business.createdAt).getTime(), firstDoc ? new Date(firstDoc.issuedAt).getTime() : Infinity, firstMove ? new Date(firstMove.movedAt).getTime() : Infinity));
  const months = [];
  for (let m = monthStart(first); m < monthStart(effectiveAt); m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))) months.push(ym(m));
  const existing = months.length ? await prisma.finLedgerPeriod.findMany({ where: { businessId: business.id, period: { in: months } } }) : [];
  const change = await prisma.$transaction(async (tx) => {
    for (const period of months) {
      const row = existing.find((r) => r.period === period);
      const data = { status: 'closed', closedById: ctx.member.userId, closedAt: now };
      if (!row) await tx.finLedgerPeriod.create({ data: { businessId: business.id, period, ...data } });
      else if (row.status !== 'closed') await tx.finLedgerPeriod.update({ where: { id: row.id }, data });
    }
    const created = await tx.finBusinessStatusChange.create({
      data: {
        businessId: business.id,
        fromPublic: business.publicKey ?? null,
        toPublic: to.publicKey,
        fromStatus: current,
        toStatus: body.target,
        fromRegime: business.taxRegime ?? null,
        toRegime: to.taxRegime,
        fromLegalForm: business.legalForm ?? null,
        toLegalForm: to.legalForm,
        effectiveAt,
        reason: body.reason.trim(),
        byUserId: ctx.member.userId,
      },
    });
    await tx.finBusiness.update({ where: { id: business.id }, data: { publicKey: to.publicKey, legalForm: to.legalForm, taxRegime: to.taxRegime } });
    await journal(tx, { businessId: business.id, actorId: ctx.member.userId, action: 'status.evolved', objectType: 'business', objectId: business.id, details: { from: current, to: body.target, effectiveAt: body.effectiveAt, reason: body.reason.trim() } });
    return created;
  });
  return { changement: change, moisClotures: months.length };
}

/** The status changes of the organisation, oldest first. */
export const statusChanges = (prisma, business) => prisma.finBusinessStatusChange.findMany({ where: { businessId: business.id }, orderBy: { effectiveAt: 'asc' } });
