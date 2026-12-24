import { approvedEbeAdjustments, reconstitutedEbe } from './finEbeAdjustment.service.js';
import { dashboardsOf } from '../constants/finDashboards.js';
import { modulesOf } from '../constants/finPublicModules.js';
import { computed } from './finance/contract.js';
import { RISK_THRESHOLD_DEFAULT, riskScores } from '../utils/projectAlertRules.js';
import { businessCashPlan, businessDashboard } from './finBusiness.service.js';
import { listOperations } from './finTrade.service.js';
import { listPatrimony, listProjects } from './finDiaspora.service.js';
import { debtFigures } from './finBusinessDebt.service.js';
import { ledgerOverview } from './finLedger.service.js';
import { taxCalendar } from './finTax.service.js';
import { analyticsOverview } from './finErp.service.js';
import { financingCandidates } from './finPassport.service.js';
import { steeringOverview } from './finProductionSteer.service.js';
import { recurringBoard } from './finRecurring.service.js';
import { CASNOS, IFU_AE } from '../constants/finFiscalSocialRules.js';
import { OPEN_WORK_ORDER } from '../constants/finProduction.js';
import { moreIndicators } from './finMoreIndicators.service.js';
import { enteredAnswer, latestEntries } from './finIndicatorEntries.service.js';
import { registerFigures } from './finRegister.service.js';
import { reconciledReceipts } from './finPaymentBank.service.js';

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
    ...unitFigures(operations, currency, now),
  };
}

// test.txt D2: the micro-importer's unit figures (« coût rendu par lot »), from the lots its receptions made.
function unitFigures(operations, currency, now) {
  const lots = operations.flatMap((op) => op.calcul.lots ?? []);
  const received = sum(lots, (l) => l.received ?? 0);
  const losses = sum(lots, (l) => l.losses ?? 0);
  const costed = operations.filter((op) => (op.calcul.lots ?? []).length > 0 && op.calcul.coutRendu.resultat !== null && op.calcul.coutRendu.resultat !== undefined);
  const netUnits = sum(costed, (op) => sum(op.calcul.lots, (l) => l.net ?? 0));
  const sold = operations.filter((op) => op.calcul.marge.resultat !== null && op.calcul.marge.resultat !== undefined && (op.calcul.lots ?? []).length > 0);
  const unitsSold = sum(sold, (op) => sum(op.calcul.lots, (l) => l.outs ?? 0));
  const inputs = { devise: currency, lots: lots.length, unites_recues: received };
  return {
    opsCoutUnitaire: computed('E132', netUnits > 0 ? Math.round(sum(costed, (op) => op.calcul.coutRendu.resultat) / netUnits) : null, { inputs: { ...inputs, unites_nettes: netUnits }, currency, now }),
    opsMargeUnitaire: computed('E133', unitsSold > 0 ? Math.round(sum(sold, (op) => op.calcul.marge.resultat) / unitsSold) : null, { inputs: { ...inputs, unites_vendues: unitsSold }, currency, now }),
    opsAvarie: computed('E134', received > 0 ? Math.round((losses / received) * 10000) / 10000 : null, { inputs: { ...inputs, pertes: losses }, currency, now }),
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

// R41-04 (2026-12-09): the figures of the PME dashboards that come from other parts of the space — the debts
// (ECR-0103), the simplified accounting, the risk register, the projects, the tax calendar, the financing
// file, the cost centres. Each is read only when a dashboard of the public asks for it.
const LEDGER_SOURCES = ['ebe', 'ebeReconstitue', 'resultatOperationnel', 'resultatNet', 'fondsDeRoulement', 'liquidite', 'solvabilite', 'rentabiliteNette'];
async function moreFigures(prisma, ctx, needed, { modules, plan, now }) {
  const { business } = ctx;
  const currency = business.currency;
  const want = (...keys) => keys.some((k) => needed.has(k));
  const out = {};
  if (want('encaissementsRapproches')) out.encaissementsRapproches = await reconciledReceipts(prisma, ctx, { now });
  if (want('detteFinanciere', 'echeances12Mois', 'couvertureDette') && modules.includes('debt')) Object.assign(out, await debtFigures(prisma, ctx, now));
  if (want('semainesEnTension')) {
    const known = plan.semaines?.length > 0;
    out.semainesEnTension = computed('E090', known ? plan.semaines.filter((w) => w.tension).length : null, { inputs: { devise: currency, semaines: plan.semaines?.length ?? 0 }, currency, now });
  }
  if (want('plansSuivis', 'risquesEleves')) {
    const risks = await prisma.finBusinessProjectRisk.findMany({ where: { businessId: business.id, status: 'open' }, include: { actions: true } });
    const openActions = risks.reduce((sum, r) => sum + r.actions.filter((a) => !a.doneAt).length, 0);
    out.plansSuivis = computed('E091', risks.length ? openActions : null, { inputs: { risques_ouverts: risks.length }, currency, now });
    const registerKept = risks.length > 0 || (await prisma.finBusinessProjectRisk.count({ where: { businessId: business.id } })) > 0;
    // SOC-F027 (2026-12-23): the same rule as the project — the effective score (the residual only with its evidence) at or
    // above the internal threshold of 15/25, or a mandatory control whatever its score.
    out.risquesEleves = computed('E092', registerKept ? risks.filter((r) => r.blocker === true || riskScores(r).effective >= RISK_THRESHOLD_DEFAULT).length : null, { inputs: { risques_ouverts: risks.length, seuil: RISK_THRESHOLD_DEFAULT }, currency, now });
  }
  if (want(...LEDGER_SOURCES) && modules.includes('ledger')) {
    const ledger = await ledgerOverview(prisma, ctx);
    const kept = ledger.compteurs.validees > 0;
    const r = ledger.etats.resultat;
    const { actif, passif } = ledger.etats.bilan;
    const equity = passif.capital + passif.primesReserves + passif.reportNouveau + passif.resultatExercice + passif.autresCapitaux;
    const fixed = actif.immoIncorporelles + actif.immoCorporelles + actif.immoFinancieres;
    const current = actif.stocks + actif.clients + actif.autresDebiteurs + actif.impotsActif + actif.tresorerie;
    const shortTerm = passif.fournisseurs + passif.impotsPassif + passif.autresDettes + passif.tresoreriePassif;
    const inputs = { ecritures_validees: ledger.compteurs.validees };
    const warnings = ledger.provisoire ? ['Comptabilité sur des règles provisoires.'] : [];
    const ratio = (a, b) => (kept && b > 0 ? Math.round((a / b) * 10000) / 10000 : null);
    out.ebe = computed('E096', kept ? r.ebe : null, { inputs, currency, warnings, now });
    if (want('ebeReconstitue')) {
      // IND-0389: the EBE plus the restatements approved for the current year; none approved leaves the EBE itself, said so.
      const adjustments = await approvedEbeAdjustments(prisma, business.id, now.getUTCFullYear());
      out.ebeReconstitue = computed('E096', kept ? reconstitutedEbe(r.ebe, adjustments) : null, { inputs: { ...inputs, retraitements_approuves: adjustments.length }, currency, warnings, now });
    }
    out.resultatOperationnel = computed('E097', kept ? r.resultatOperationnel : null, { inputs, currency, warnings, now });
    out.resultatNet = ledger.etats.resultatNet;
    out.fondsDeRoulement = computed('E098', kept ? equity + passif.emprunts + passif.provisions - fixed : null, { inputs, currency, warnings, now });
    out.liquidite = computed('E099', ratio(current, shortTerm), { inputs, currency, warnings, now });
    out.solvabilite = computed('E100', ratio(equity, passif.total), { inputs, currency, warnings, now });
    out.rentabiliteNette = computed('E101', ratio(r.resultat, r.ventes), { inputs, currency, warnings, now });
  }
  if (want('projetsEnRetard') && modules.includes('projects')) {
    const milestones = await prisma.finBusinessProjectMilestone.findMany({ where: { project: { businessId: business.id }, dueAt: { not: null } }, select: { projectId: true, dueAt: true, status: true } });
    const late = new Set(milestones.filter((m) => m.status !== 'accepted' && m.status !== 'rejected' && new Date(m.dueAt) < now).map((m) => m.projectId));
    out.projetsEnRetard = computed('E102', milestones.length ? late.size : null, { inputs: { jalons_dates: milestones.length }, currency, now });
  }
  if (want('obligations30', 'obligationsEnRetard')) {
    const cal = await taxCalendar(prisma, ctx);
    const soon = new Date(now.getTime() + 30 * 86_400_000);
    const inputs = { regime: cal.regime, annee: cal.annee };
    out.obligations30 = computed('E103', cal.regime ? cal.echeances.filter((e) => e.status === 'upcoming' && new Date(e.dueAt) <= soon).length : null, { inputs, currency, now });
    out.obligationsEnRetard = computed('E104', cal.regime ? cal.enRetard : null, { inputs, currency, now });
  }
  if (want('completudeDossier')) {
    const [invoices, positions, entries] = await Promise.all([
      prisma.finBusinessDocument.count({ where: { businessId: business.id, kind: 'sale', docType: 'invoice', state: 'issued', deletedAt: null, archivedAt: null } }),
      prisma.finBusinessCashPosition.count({ where: { businessId: business.id } }),
      prisma.finLedgerEntry.count({ where: { businessId: business.id, status: 'validated' } }),
    ]);
    const present = { nif: Boolean(business.taxId), registre: Boolean(business.tradeRegister), factures: invoices > 0, solde: positions > 0, ecritures: entries > 0 };
    out.completudeDossier = computed('E105', Object.values(present).filter(Boolean).length / 5, { inputs: present, currency, now });
  }
  if (want('facturesCandidates') && modules.includes('factoring')) out.facturesCandidates = (await financingCandidates(prisma, ctx, { now })).montantEligible;
  if (want('coutsCentres') && modules.includes('analytics')) {
    const a = await analyticsOverview(prisma, ctx);
    out.coutsCentres = computed('E107', a.centres.length ? a.centres.reduce((sum, c) => sum + c.coutsDirects, 0) : null, { inputs: { mois: a.mois, centres: a.centres.length }, currency, now });
  }
  // test.txt D2: the auto-entrepreneur's threshold and its indicative tax and social provision.
  if (want('aeSeuil', 'aeProvision', 'aeCotisations')) {
    const year = now.getUTCFullYear();
    const invoices = await prisma.finBusinessDocument.findMany({
      where: { businessId: business.id, kind: 'sale', docType: { in: ['invoice', 'credit_note'] }, state: 'issued', archivedAt: null, deletedAt: null, issuedAt: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) }, currency },
      select: { docType: true, amountExcl: true, taxAmount: true },
    });
    // The same turnover as the register (finRegister.service.js): invoiced, credit notes deducted, excluding tax.
    const revenue = invoices.length ? sum(invoices, (d) => (d.docType === 'credit_note' ? -1 : 1) * d.amountExcl) : null;
    // The provision takes the IFU of the register: on the invoices collected less the refunds and credit notes (2026-12-20).
    const reg = await registerFigures(prisma, business, year);
    const inputs = { annee: year, factures_emises: invoices.length, ca_annee: revenue, plafond: IFU_AE.ceiling };
    const warnings = ['Règle provisoire : taux et plafond de la LF 2026, à confirmer.'];
    // The ceiling against the taxable turnover — collected, less the refunds and credit notes (the client, 2026-12-20).
    const taxable = reg.caImposable?.net ?? 0;
    out.aeSeuil = computed('E118', revenue === null ? null : Math.round((taxable / IFU_AE.ceiling) * 10000) / 10000, { inputs: { ...inputs, ca_imposable: taxable }, currency, warnings, now });
    out.aeProvision = computed('E119', revenue === null || reg.ifu?.montant == null ? null : reg.ifu.montant + CASNOS.aeFlat, { inputs: { ...inputs, base_nette_ifu: reg.ifu?.base?.net ?? null, taux_ifu: IFU_AE.rate, minimum_ifu: IFU_AE.minimum, forfait_casnos: CASNOS.aeFlat }, currency, warnings, now });
    out.aeCotisations = computed('E120', CASNOS.aeFlat, { inputs: { annee: year, forfait_casnos: CASNOS.aeFlat }, currency, warnings, now });
  }
  // test.txt D2: the PMI's capacity, scrap, work orders and standard costs (production steering of the month).
  const PMI = ['pmiUtilisation', 'pmiRebut', 'pmiCoutMatiereUnitaire', 'pmiEcartStandard', 'pmiCapex', 'pmiOfOuverts', 'pmiOfRetard', 'pmiUnitesPrevues', 'pmiUnitesConformes'];
  if (want(...PMI) && modules.includes('production')) {
    const steer = await steeringOverview(prisma, ctx);
    const c = steer.consolide ?? {};
    const inputs = { mois: steer.mois };
    const share = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 10000);
    out.pmiUtilisation = computed('E121', share(c.utilisationCapacite), { inputs: { ...inputs, ateliers: steer.capacite?.length ?? 0 }, currency, now });
    out.pmiRebut = computed('E122', share(c.tauxRebut), { inputs, currency, now });
    out.pmiCoutMatiereUnitaire = computed('E127', c.coutMatiereUnitaire ?? null, { inputs, currency, now });
    out.pmiEcartStandard = computed('E128', c.ecartCoutStandard ?? null, { inputs, currency, now });
    out.pmiCapex = computed('E129', c.projets?.nombre ? c.projets.budget : null, { inputs: { ...inputs, projets: c.projets?.nombre ?? 0 }, currency, now });
    const orders = await prisma.finBusinessWorkOrder.findMany({ where: { businessId: business.id }, select: { status: true, dueAt: true, targetQuantity: true, goodQuantity: true, closedAt: true } });
    const open = orders.filter((o) => OPEN_WORK_ORDER.includes(o.status));
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const closed = orders.filter((o) => o.status === 'done' && o.closedAt && new Date(o.closedAt) >= monthStart);
    const oInputs = { ordres: orders.length, ouverts: open.length };
    out.pmiOfOuverts = computed('E123', orders.length ? open.length : null, { inputs: oInputs, currency, now });
    out.pmiOfRetard = computed('E124', orders.length ? open.filter((o) => new Date(o.dueAt) < now).length : null, { inputs: oInputs, currency, now });
    out.pmiUnitesPrevues = computed('E125', open.length ? sum(open, (o) => o.targetQuantity) : null, { inputs: oInputs, currency, now });
    out.pmiUnitesConformes = computed('E126', closed.length ? sum(closed, (o) => o.goodQuantity ?? 0) : null, { inputs: { ...oInputs, clotures_du_mois: closed.length }, currency, now });
  }
  // test.txt D2: the startup's recurring revenue and its churn.
  if (want('mrr', 'attrition', 'attritionClients') && modules.includes('recurring')) {
    const board = await recurringBoard(prisma, ctx, now);
    const yearAgo = new Date(now.getTime() - 365 * 86_400_000);
    const ended = board.contrats.filter((c) => c.statut === 'termine' && (!c.fin || new Date(c.fin) >= yearAgo)).length;
    const active = board.indicateurs.contratsActifs;
    const inputs = { contrats: board.contrats.length, actifs: active, termines_12_mois: ended };
    out.mrr = computed('E131', board.indicateurs.mrr, { inputs, currency, now });
    // IND-0313: the monthly client churn, on the last full month.
    const churn = board.attritionClients;
    out.attritionClients = computed('E165', churn.taux, { inputs: { mois: churn.mois, clients_actifs_debut: churn.actifsDebut, clients_perdus: churn.perdus, contrats_sans_historique: churn.sansHistorique }, currency, now });
    out.attrition = computed('E130', active + ended > 0 ? Math.round((ended / (active + ended)) * 10000) / 10000 : null, { inputs, currency, now });
  }
  return out;
}

export async function publicDashboards(prisma, ctx, { from, to } = {}) {
  const { business } = ctx;
  const boards = dashboardsOf(business.publicKey);
  const currency = business.currency;
  const now = new Date();
  const modules = modulesOf(business.publicKey);
  const [dashboard, plan, operations, projects, patrimony, entries] = await Promise.all([
    businessDashboard(prisma, ctx, { from, to }),
    businessCashPlan(prisma, ctx),
    modules.includes('trade') ? listOperations(prisma, ctx) : [],
    modules.includes('projects') ? listProjects(prisma, ctx) : [],
    modules.includes('patrimony') ? listPatrimony(prisma, ctx) : null,
    latestEntries(prisma, business.id),
  ]);
  const needed = new Set(boards.flatMap((board) => board.indicateurs.map((i) => i.source).filter(Boolean)));
  const more = {
    ...(await moreFigures(prisma, ctx, needed, { modules, plan, now })),
    ...(await moreIndicators(prisma, ctx, needed, { modules, operations, patrimony, now })),
  };
  const bag = {
    ...more,
    ...dashboard,
    ...dashboard.pilotage,
    besoin13: plan.besoin,
    ...(operations.length ? operationsFigures(operations, currency, now) : {}),
    ...(projects.length ? projectsFigures(projects, currency, now) : {}),
    ...(patrimony ? { patrimoineNet: patrimony.net } : {}),
  };
  // 2026-12-20: a computed figure is never hidden by a raw list of the same name (the steering's « chargesParFamille »
  // is the list of families; the dashboard's is the computed E142) — it read « non calculé » with purchases entered.
  const isAnswer = (v) => v && typeof v === 'object' && 'resultat' in v;
  for (const [key, value] of Object.entries(more)) if (isAnswer(value) && !isAnswer(bag[key])) bag[key] = value;
  const answer = (indicator) => {
    // test.txt I.8: an indicator the platform does not compute shows the latest value the organisation entered.
    if (!indicator.source && entries.has(indicator.cle)) return enteredAnswer(entries.get(indicator.cle), currency);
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
