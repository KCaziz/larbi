import { dashboardsOf } from '../constants/finDashboards.js';
import { modulesOf } from '../constants/finPublicModules.js';
import { computed } from './finance/contract.js';
import { businessCashPlan, businessDashboard } from './finBusiness.service.js';
import { listOperations } from './finTrade.service.js';
import { listPatrimony, listProjects } from './finDiaspora.service.js';

/**
 * R30 (2026-12-03), the client: « chaque dashboard est spécifique, pas de
 * dashboard standard ; la profession libérale, l'auto-entrepreneur... jusqu'à
 * la PMI, avec les extensions pour le commerce international ; la
 * micro-importation, la diaspora et le commerce international, chacun est
 * spécial ». Each public has ITS dashboards, named and filled as the
 * référentiel says (10_TABLEAUX, constants/finDashboards.js).
 *
 * Every figure is an engine answer (P4-09): computed here from the
 * organisation's own data, or « non calculé » with why — an indicator the
 * platform does not follow yet is said so, never shown as a zero.
 */

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);

/** What a figure the platform does not follow yet answers. */
function notFollowed(cle) {
  return {
    resultat: null,
    unite: 'composite',
    formule_id: null,
    formule_version: null,
    entrees_snapshot: { indicateur: cle },
    calcule_le: new Date().toISOString(),
    avertissements: ['Cet indicateur demande des données que cet espace ne suit pas encore.'],
    nonSuivi: true,
  };
}

// The organisation's operations (micro-importation, import-export), added up.
function operationsFigures(operations, currency, now) {
  const rows = operations.map((op) => op.calcul);
  const costs = rows.map((c) => c.coutRendu.resultat).filter((v) => v !== null && v !== undefined);
  const margins = rows.filter((c) => c.marge.resultat !== null && c.marge.resultat !== undefined);
  const sales = sum(margins, (c) => c.ventes ?? 0);
  const required = sum(rows, (c) => c.dossier?.required ?? 0);
  const accepted = sum(rows, (c) => c.dossier?.accepted ?? 0);
  const inputs = { devise: currency, operations: operations.length };
  return {
    opsCoutRendu: computed('E074', costs.length ? sum(costs, (v) => v) : null, { inputs: { ...inputs, calculables: costs.length }, currency, now }),
    opsMarge: computed('E075', margins.length ? sum(margins, (c) => c.marge.resultat) : null, { inputs: { ...inputs, calculables: margins.length }, currency, now }),
    opsTauxMarge: computed('E076', sales > 0 ? sum(margins, (c) => c.marge.resultat) / sales : null, { inputs: { ...inputs, ventes: sales }, currency, now }),
    opsPieces: computed('E077', required > 0 ? accepted / required : null, { inputs: { ...inputs, attendues: required, acceptees: accepted }, currency, now }),
  };
}

// The diaspora projects in the organisation's currency, added up.
function projectsFigures(projects, currency, now) {
  const same = projects.filter((p) => p.currency === currency);
  const known = same.filter((p) => p.calcul.realise.resultat !== null && p.calcul.realise.resultat !== undefined);
  const expenses = same.flatMap((p) => (p.expenses ?? []).filter((e) => e.status !== 'rejected' && e.converted !== null && e.converted !== undefined));
  const declared = sum(expenses, (e) => e.converted);
  const validated = sum(
    expenses.filter((e) => e.status === 'validated'),
    (e) => e.converted,
  );
  const milestones = same.flatMap((p) => (p.milestones ?? []).filter((m) => m.status !== 'rejected'));
  const weights = sum(milestones, (m) => m.weight);
  const acceptedWeights = sum(
    milestones.filter((m) => m.status === 'accepted'),
    (m) => m.weight,
  );
  const inputs = { devise: currency, projets: same.length, autres_devises: projects.length - same.length };
  const known0 = known.length > 0;
  return {
    projetsEcart: computed('E078', known0 ? sum(known, (p) => p.calcul.realise.resultat - p.budget) : null, { inputs, currency, now }),
    projetsDepassement: computed('E079', known0 ? known.filter((p) => p.calcul.realise.resultat > p.budget).length : null, { inputs, currency, now }),
    projetsJustifie: computed('E080', declared > 0 ? validated / declared : null, { inputs: { ...inputs, declare: declared }, currency, now }),
    projetsAvancement: computed('E081', weights > 0 ? acceptedWeights / weights : null, { inputs: { ...inputs, jalons: milestones.length }, currency, now }),
    projetsAFinancer: computed('E082', known0 ? sum(known, (p) => Math.max(0, p.budget - p.calcul.realise.resultat - (p.fundsConfirmed ?? 0))) : null, { inputs, currency, now }),
    projetsNonJustifie: computed('E083', expenses.length > 0 ? declared - validated : null, { inputs, currency, now }),
    projetsDisponible: computed('E084', known0 ? sum(known, (p) => p.budget - p.calcul.realise.resultat) : null, { inputs, currency, now }),
  };
}

/** The dashboards of the organisation's public, each indicator answered. */
export async function publicDashboards(prisma, ctx, { from, to } = {}) {
  const { business } = ctx;
  const boards = dashboardsOf(business.publicKey);
  const currency = business.currency;
  const now = new Date();
  const modules = modulesOf(business.publicKey);
  const [dashboard, plan, operations, projects, patrimony] = await Promise.all([
    businessDashboard(prisma, ctx, { from, to }),
    businessCashPlan(prisma, ctx),
    modules.includes('trade') ? listOperations(prisma, ctx) : [],
    modules.includes('projects') ? listProjects(prisma, ctx) : [],
    modules.includes('projects') ? listPatrimony(prisma, ctx) : null,
  ]);
  const bag = {
    ...dashboard,
    ...dashboard.pilotage,
    besoin13: plan.besoin,
    ...(operations.length ? operationsFigures(operations, currency, now) : {}),
    ...(projects.length ? projectsFigures(projects, currency, now) : {}),
    ...(patrimony ? { patrimoineNet: patrimony.net } : {}),
  };
  const answer = (indicator) => {
    const figure = indicator.source ? bag[indicator.source] : null;
    // A module the organisation has, with nothing in it yet: the engine's own « not computable ».
    if (figure && typeof figure === 'object' && 'resultat' in figure) return figure;
    return indicator.source ? { ...notFollowed(indicator.cle), nonSuivi: false, avertissements: ['Aucune donnée encore saisie pour ce chiffre dans cet espace.'] } : notFollowed(indicator.cle);
  };
  return {
    public: business.publicKey ?? null,
    devise: currency,
    tableaux: boards.map((board) => ({
      id: board.id,
      indicateurs: board.indicateurs.map((indicator) => ({ cle: indicator.cle, source: indicator.source, reponse: answer(indicator) })),
    })),
  };
}
