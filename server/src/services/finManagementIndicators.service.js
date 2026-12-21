import { taxCalendar } from './finTax.service.js';
import { listProjects } from './finDiaspora.service.js';

/**
 * test.txt E9 (2026-12-22) — the cross-cutting management indicators of the client's référentiel (12_INDICATEURS) that an
 * organisation's own data can answer: the share of decided actions done, the compliance proven, the freshness of the key
 * data, the data-quality index, the constant-annuity of the loans, the full-time equivalents and the missions in progress.
 *
 * Every answer says what it was computed from. A figure that cannot be computed is `null` with the reason — never 0.
 */

const DAY = 86_400_000;
// The client gives no freshness limit (« SLA »): 35 days — a monthly entry and its delay — until the client sets one.
export const FRESHNESS_DAYS = 35;

const share = (num, den) => (den > 0 ? Math.round((num / den) * 10000) / 10000 : null);

function answer(cle, result, { unite = 'ratio', inputs = {}, warnings = [], now }) {
  return { cle, reponse: { resultat: result, unite, formule_id: null, formule_version: null, entrees_snapshot: inputs, calcule_le: now.toISOString(), avertissements: result === null ? [...warnings, 'Pas encore assez de données pour ce chiffre.'] : warnings, nonSuivi: false } };
}

/** Constant annuity: capital × r / (1 − (1 + r)^−n), and capital / n when the rate is nil. */
export function constantAnnuity(capital, monthlyRate, periods) {
  if (!(capital > 0) || !(periods > 0)) return null;
  if (!(monthlyRate > 0)) return capital / periods;
  return (capital * monthlyRate) / (1 - (1 + monthlyRate) ** -periods);
}

export async function managementIndicators(prisma, ctx, now = new Date()) {
  const { business } = ctx;
  const where = { businessId: business.id };
  const out = [];

  // Decided actions done / due.
  const actions = await prisma.finBusinessProjectRiskAction.findMany({ where: { risk: where }, select: { dueAt: true, doneAt: true } });
  const due = actions.filter((a) => a.dueAt && new Date(a.dueAt) <= now);
  out.push(answer('actionsDecidees', share(due.filter((a) => a.doneAt).length, due.length), { inputs: { actions_dues: due.length, actions_terminees: due.filter((a) => a.doneAt).length }, warnings: ['Une action « terminée » est celle dont la date de réalisation est saisie ; aucune validation séparée n\'existe.'], now }));

  // Compliance: obligations filed / obligations due.
  let calendar = null;
  try {
    calendar = await taxCalendar(prisma, ctx);
  } catch {
    calendar = null;
  }
  const dueObligations = calendar?.regime ? calendar.echeances.filter((e) => e.status === 'filed' || e.status === 'late') : [];
  const filed = dueObligations.filter((e) => e.status === 'filed').length;
  out.push(answer('completudeConformite', share(filed, dueObligations.length), { inputs: { regime: calendar?.regime ?? null, obligations_echues: dueObligations.length, deposees: filed }, warnings: ['Une obligation « déposée » est celle que l\'organisation a marquée comme telle ; sa preuve n\'est pas exigée par ce calendrier.'], now }));

  // Freshness of the key data: those present and dated within the limit.
  const [position, document, entry] = await Promise.all([
    prisma.finBusinessCashPosition.findFirst({ where, orderBy: { observedAt: 'desc' }, select: { observedAt: true } }),
    prisma.finBusinessDocument.findFirst({ where: { ...where, deletedAt: null }, orderBy: { issuedAt: 'desc' }, select: { issuedAt: true } }),
    prisma.finLedgerEntry.findFirst({ where: { ...where, status: 'validated' }, orderBy: { date: 'desc' }, select: { date: true } }),
  ]);
  const dates = { solde: position?.observedAt, facture: document?.issuedAt, ecriture: entry?.date };
  const present = Object.entries(dates).filter(([, v]) => v);
  const fresh = present.filter(([, v]) => now.getTime() - new Date(v).getTime() <= FRESHNESS_DAYS * DAY);
  const freshness = share(fresh.length, present.length);
  out.push(answer('fraicheurSources', freshness, { inputs: { donnees_presentes: present.map(([k]) => k), donnees_a_jour: fresh.map(([k]) => k), limite_jours: FRESHNESS_DAYS }, warnings: [`Limite de fraîcheur provisoire : ${FRESHNESS_DAYS} jours, à confirmer.`], now }));

  // Data-quality index: the mean of the components that can be measured, equal weights (the weights are not given).
  const [invoices, entries] = await Promise.all([
    prisma.finBusinessDocument.count({ where: { ...where, kind: 'sale', docType: 'invoice', state: 'issued', deletedAt: null, archivedAt: null } }),
    prisma.finLedgerEntry.count({ where: { ...where, status: 'validated' } }),
  ]);
  const completeness = [Boolean(business.taxId), Boolean(business.tradeRegister), invoices > 0, Boolean(position), entries > 0].filter(Boolean).length / 5;
  const components = { completude: completeness, fraicheur: freshness, conformite: share(filed, dueObligations.length) };
  const measured = Object.entries(components).filter(([, v]) => v !== null);
  out.push(answer('qualiteDonnees', measured.length ? Math.round((measured.reduce((s, [, v]) => s + v, 0) / measured.length) * 10000) / 10000 : null, { inputs: { composantes: Object.fromEntries(measured) }, warnings: ['Pondérations non précisées : égales. La cohérence et les sources ne sont pas encore mesurées.'], now }));

  // Constant annuity of the active loans, per payment period.
  const loans = await prisma.finBusinessLoan.findMany({ where: { ...where, status: 'active' } });
  const MONTHS = { monthly: 1, quarterly: 3, yearly: 12 };
  const annuities = loans.map((l) => {
    const step = MONTHS[l.frequency] ?? 1;
    const periods = Math.max(1, Math.round((new Date(l.endAt) - new Date(l.startAt)) / (30.4375 * DAY * step)));
    const rate = l.ratePct == null ? null : l.ratePct / 100 / (12 / step);
    return rate === null ? null : constantAnnuity(l.principal, rate, periods);
  });
  const known = annuities.filter((v) => v !== null);
  out.push(answer('annuiteCredit', known.length ? Math.round(known.reduce((s, v) => s + v, 0)) : null, { unite: business.currency, inputs: { emprunts: loans.length, avec_taux: known.length }, warnings: loans.length > known.length ? ['Un emprunt sans taux n\'est pas compté.'] : [], now }));

  // Full-time equivalents: the active employees; a part-time employee has no stored activity rate, so the figure is not given then.
  const staff = await prisma.finBusinessEmployee.findMany({ where: { ...where, startedAt: { lte: now }, OR: [{ endedAt: null }, { endedAt: { gt: now } }] }, select: { partTime: true } });
  out.push(answer('etp', staff.length === 0 || staff.some((e) => e.partTime) ? null : staff.length, { unite: 'etp', inputs: { salaries_actifs: staff.length, temps_partiel: staff.filter((e) => e.partTime).length }, warnings: staff.some((e) => e.partTime) ? ['Un salarié à temps partiel n\'a pas de taux d\'activité enregistré : le total n\'est pas donné.'] : [], now }));

  // Missions in progress and their weighted progress.
  const projects = await prisma.finBusinessProject.findMany({ where: { ...where, status: 'active' }, select: { id: true, milestones: { select: { weight: true, status: true } } } });
  const weights = projects.flatMap((p) => p.milestones);
  const total = weights.reduce((s, m) => s + m.weight, 0);
  const accepted = weights.filter((m) => m.status === 'accepted').reduce((s, m) => s + m.weight, 0);
  out.push(answer('portefeuilleMissions', projects.length ? projects.length : null, { unite: 'nombre', inputs: { missions_actives: projects.length, avancement_pondere: share(accepted, total) }, now }));

  // IND-0220 « Commandes livrées » (auto-entrepreneur): delivered ÷ accepted orders. NULL if no order was accepted.
  if (ctx.permissions.includes('stock.read')) {
    const orders = await prisma.finBusinessSalesOrder.findMany({ where: { ...where, status: { in: ['confirmed', 'partial', 'delivered'] } }, select: { status: true } });
    const delivered = orders.filter((o) => o.status === 'delivered').length;
    out.push(answer('commandesLivrees', share(delivered, orders.length), { inputs: { commandes_acceptees: orders.length, commandes_livrees: delivered }, warnings: ['Aucune commande acceptée : le ratio n\'a pas de dénominateur.'], now }));
  }

  // IND-0716 / 0717 / 0718 « Assiette cotisable », « Cotisation salariale », « Cotisation patronale » (paie): the sums of the latest
  // validated payroll run, slip by slip. « Bloqué si règle externe non homologuée »: a run made on provisional rules answers nothing.
  if (ctx.permissions.includes('payroll.read')) {
    const run = await prisma.finPayrollRun.findFirst({ where: { ...where, status: { in: ['validated', 'closed'] } }, orderBy: { period: 'desc' }, include: { slips: { select: { contributionBase: true, employeeContrib: true, employerContrib: true } } } });
    const usable = run && !run.provisional && run.slips.length > 0;
    const total = (field) => (usable ? run.slips.reduce((s, x) => s + x[field], 0) : null);
    const payInputs = { periode: run?.period ?? null, bulletins: run?.slips.length ?? 0, regles_provisoires: run ? run.provisional : null };
    const payWarnings = [run?.provisional ? 'Le dernier lot de paie repose sur des règles provisoires : rien n\'est calculé tant qu\'elles ne sont pas homologuées.' : 'Aucun lot de paie validé.'];
    out.push(answer('assietteCotisable', total('contributionBase'), { unite: business.currency, inputs: payInputs, warnings: payWarnings, now }));
    out.push(answer('cotisationSalariale', total('employeeContrib'), { unite: business.currency, inputs: payInputs, warnings: payWarnings, now }));
    out.push(answer('cotisationPatronale', total('employerContrib'), { unite: business.currency, inputs: payInputs, warnings: payWarnings, now }));
  }

  // IND-0415 « Coût à terminaison portefeuille »: the sum of the estimates at completion of the compatible projects — the active ones in
  // the organisation's currency whose estimate can be computed (an approved reference budget and a positive cost index).
  if (ctx.permissions.includes('project.manage')) {
    const active = (await listProjects(prisma, ctx)).filter((p) => p.status === 'active' && p.currency === business.currency);
    // The figures of a project are in its `calcul` (finDiasporaView.service.js).
    const known = active.filter((p) => p.calcul?.eac?.resultat !== null && p.calcul?.eac?.resultat !== undefined);
    out.push(answer('coutATerminaison', known.length ? known.reduce((s, p) => s + p.calcul.eac.resultat, 0) : null, { unite: business.currency, inputs: { projets_actifs: active.length, projets_estimes: known.length }, warnings: ['Aucun projet actif n\'a d\'estimation : il faut un budget de référence approuvé et des jalons acceptés.'], now }));
  }
  // IND-0339 « Investissement et surcoût » — « Engagé − budget et cash payé séparés »: of the active projects in the organisation's currency,
  // what is committed or incurred beyond the reference budget, and, apart, the cash really paid. A project whose cost cannot be computed
  // (a missing rate) is left out and said so; with no project, nothing is computed.
  if (ctx.permissions.includes('project.manage')) {
    const active = (await listProjects(prisma, ctx)).filter((p) => p.status === 'active' && p.currency === business.currency);
    const figure = (p) => (p.calcul?.realise?.resultat === null || p.calcul?.realise?.resultat === undefined || p.calcul?.resteEngage?.resultat === null || p.calcul?.resteEngage?.resultat === undefined ? null : p.calcul.realise.resultat + p.calcul.resteEngage.resultat);
    const known = active.filter((p) => figure(p) !== null);
    const inputs = { projets_actifs: active.length, projets_calcules: known.length, budget_total: known.reduce((s, p) => s + p.budget, 0) };
    const warnings = ['Aucun projet actif n\'a un coût calculable (cours de change manquant ou aucune dépense).'];
    out.push(answer('surcoutEngage', known.length ? known.reduce((s, p) => s + figure(p) - p.budget, 0) : null, { unite: business.currency, inputs: { ...inputs, engage_total: known.reduce((s, p) => s + figure(p), 0) }, warnings, now }));
    const paid = active.filter((p) => p.calcul?.paye !== null && p.calcul?.paye !== undefined);
    out.push(answer('investissementPaye', paid.length ? paid.reduce((s, p) => s + p.calcul.paye, 0) : null, { unite: business.currency, inputs: { projets_actifs: active.length, projets_avec_paiement_calculable: paid.length }, warnings: ['Aucun projet actif n\'a un paiement calculable.'], now }));
  }
  return out;
}
