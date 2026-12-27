import { computed } from './finance/contract.js';
import { convert } from './finTradeView.service.js';

/**
 * The diaspora (P13-05, lot E, 2026-11-24), in PURE functions: the figures of
 * a project followed from abroad, and the consolidated patrimony.
 *
 * - An expense counts as realised only when VALIDATED (justified, then
 *   accepted by another person: DEC-018, CNV-13); declared is not paid.
 * - Progress is the accepted milestones, weighted — never the money spent.
 * - No sum of currencies without a dated rate (CNV-10): a missing rate makes
 *   the total « not computable ».
 */

const sum = (rows, pick) => rows.reduce((total, row) => total + pick(row), 0);

export function projectView({ project, expenses = [], milestones = [], documents = [], now = new Date() }) {
  const currency = project.currency;
  // Each expense into the project's currency, at its own dated rate.
  const lines = expenses.map((e) => ({ ...e, converted: convert(e.amount, e.currency, currency, e.rate) }));
  const live = lines.filter((e) => e.status !== 'rejected');
  // R42, ECR-0181: committed (an order, a contract) is not yet a cost; the cost is invoiced (older lines: invoiced).
  const invoicedLive = live.filter((e) => (e.stage ?? 'invoiced') === 'invoiced');
  const committedLive = live.filter((e) => e.stage === 'committed');
  const validated = invoicedLive.filter((e) => e.status === 'validated');
  const missingRates = live.filter((e) => e.converted === null).length;
  const computable = (rows) => rows.every((e) => e.converted !== null);
  const total = (rows) => (computable(rows) ? sum(rows, (e) => e.converted) : null);

  const realised = total(validated);
  const declared = total(live);
  const paid = computable(validated) ? sum(validated.filter((e) => e.paidAt), (e) => e.converted) : null;
  const remaining = realised === null ? null : project.budget - realised;
  const justified = declared === null || declared === 0 ? null : realised / declared;
  const toFinance = remaining === null ? null : Math.max(0, remaining - project.fundsConfirmed);
  const committedOnly = total(committedLive);
  const invoiced = total(invoicedLive);

  // SOC-F033 (2026-12-23): once the reference is frozen, the progress counts only the milestones of the reference (a
  // milestone added later waits for a change of reference); before it, all of them. Only an accepted one counts as done.
  const scope = (project.baseline?.jalons ?? []).filter((j) => j.id).map((j) => j.id);
  const inScope = scope.length > 0 ? milestones.filter((m) => scope.includes(m.id)) : milestones;
  const counted = inScope.filter((m) => m.status !== 'rejected');
  const weights = sum(counted, (m) => m.weight);
  const accepted = sum(inScope.filter((m) => m.status === 'accepted'), (m) => m.weight);
  const progress = weights === 0 ? null : accepted / weights;

  const today = new Date(now.toISOString().slice(0, 10));
  const late = milestones.filter((m) => m.dueAt && new Date(m.dueAt) < today && m.status !== 'accepted');
  const inputs = { devise: currency, depenses: live.length, validees: validated.length, cours_manquants: missingRates };

  // ECR-0179: the earned value needs an approved reference budget (« Budget de référence approuvé requis pour
  // calcul de valeur acquise »); it counts only the accepted milestones (« EV uniquement jalons prouvés/acceptés »).
  const approved = Boolean(project.budgetApprovedAt);
  const bac = project.budget;
  const due = sum(counted.filter((m) => m.dueAt && new Date(m.dueAt) <= today), (m) => m.weight);
  const ev = approved && weights > 0 ? round2((bac * accepted) / weights) : null;
  const pv = approved && weights > 0 && counted.some((m) => m.dueAt) ? round2((bac * due) / weights) : null;
  const cpi = ev !== null && realised !== null && realised > 0 ? round2(ev / realised) : null;
  const spi = ev !== null && pv !== null && pv > 0 ? round2(ev / pv) : null;
  const eac = cpi !== null && cpi > 0 ? round2(bac / cpi) : null;
  const evInputs = { budget_reference: approved ? bac : null, poids_acceptes: accepted, poids_echus: due, poids_total: weights };
  // « EAC signalé non fiable si CPI nul » — and while it rests on one accepted milestone only.
  const fewMilestones = milestones.filter((m) => m.status === 'accepted').length < 2;

  // test.txt MES-0076… MES-0124 (2026-12-24): the budget measures of the project, each from what the file holds.
  const initialBudget = project.baseline ? (project.baseline.historique?.[0]?.budget ?? project.baseline.budget ?? null) : null;
  const available = approved && realised !== null && committedOnly !== null ? bac - realised - committedOnly : null;
  const budgetVariation = approved && initialBudget !== null ? bac - initialBudget : null;
  const acceptedDated = milestones.filter((m) => m.status === 'accepted' && m.dueAt);
  const dayOf = (d) => new Date(d).toISOString().slice(0, 10);
  const onTime = acceptedDated.filter((m) => m.decidedAt && dayOf(m.decidedAt) <= dayOf(m.dueAt)).length;
  const onTimeRate = acceptedDated.length === 0 ? null : Math.round((onTime / acceptedDated.length) * 10000) / 10000;
  const overdue = milestones.filter((m) => m.status !== 'rejected' && m.dueAt && new Date(m.dueAt) < today);
  const delayRate = overdue.length === 0 ? null : Math.round((overdue.filter((m) => m.status !== 'accepted').length / overdue.length) * 10000) / 10000;

  // The margin of a project done for a client, and the payback of an investment: hypotheses, declared.
  const revenue = project.expectedRevenue ?? null;
  const margin = revenue === null ? null : realised === null ? null : round2(revenue - realised);
  const plannedMargin = revenue === null ? null : round2(revenue - bac);
  const payback = project.annualGain && project.annualGain > 0 && bac > 0 ? round2((bac / project.annualGain) * 12) : null;

  // test.txt B5: the final cost of the client's method — realised + committed not yet invoiced + the rest to do
  // not yet committed (declared) — and its variance to the reference budget. Each euro counted once: a committed
  // cost moves to « realised » when invoiced and validated.
  const restToDo = project.remainingToDo ?? null;
  const finalCost = realised === null || committedOnly === null || restToDo === null ? null : round2(realised + committedOnly + restToDo);
  const variance = finalCost === null ? null : round2(finalCost - bac);
  const varianceRate = finalCost === null || !(bac > 0) ? null : Math.round(((finalCost - bac) / bac) * 10000) / 10000;
  const finalInputs = { realise: realised, reste_engage: committedOnly, reste_a_faire: restToDo, budget_reference: bac };

  // test.txt B5: the invoices tied to the project by its analytic key (a cost centre of the organisation), and what
  // has been received or paid on them — in the project's currency; another currency is counted apart, not converted.
  const tied = documents.filter((d) => !d.deletedAt && !d.archivedAt && d.docType !== 'quote' && d.docType !== 'proforma' && ['issued', 'invoiced'].includes(d.state ?? 'issued'));
  const sameCurrency = tied.filter((d) => d.currency === currency);
  const signed = (d) => (d.docType === 'credit_note' ? -1 : 1);
  const settled = (d) => sum((d.payments ?? []).filter((p) => p.status === 'active' && p.currency === currency), (p) => p.value);
  const ofKind = (kind) => sameCurrency.filter((d) => d.kind === kind);
  const analytique = project.costCenterId
    ? {
        centre: project.costCenter ? { id: project.costCenter.id, nom: project.costCenter.name, code: project.costCenter.code ?? null } : { id: project.costCenterId },
        ventesHT: round2(sum(ofKind('sale'), (d) => signed(d) * d.amountExcl)),
        achatsHT: round2(sum(ofKind('purchase'), (d) => signed(d) * d.amountExcl)),
        encaisse: round2(sum(ofKind('sale'), settled)),
        decaisse: round2(sum(ofKind('purchase'), settled)),
        pieces: sameCurrency.length,
        autresDevises: tied.length - sameCurrency.length,
      }
    : null;

  return {
    coutFinal: computed('E116', finalCost, { inputs: finalInputs, currency, now }),
    ecartBudget: { montant: variance, taux: computed('E117', varianceRate, { inputs: { cout_final: finalCost, budget_reference: bac }, now }) },
    analytique,
    realise: computed('E030', realised, { inputs, currency, now }),
    reste: computed('E031', remaining, { inputs: { ...inputs, budget: project.budget }, currency, now }),
    justifie: computed('E032', justified, { inputs, currency, now }),
    avancement: computed('E033', progress, { inputs: { jalons: inScope.length, hors_reference: milestones.length - inScope.length, poids_acceptes: accepted, poids_total: weights }, currency, now }),
    aFinancer: computed('E034', toFinance, { inputs: { ...inputs, fonds_confirmes: project.fundsConfirmed }, currency, now }),
    valeurAcquise: computed('E108', ev, { inputs: evInputs, currency, now }),
    valeurPlanifiee: computed('E109', pv, { inputs: evInputs, currency, now }),
    cpi: computed('E110', cpi, { inputs: { valeur_acquise: ev, cout_reel: realised }, now }),
    spi: computed('E111', spi, { inputs: { valeur_acquise: ev, valeur_planifiee: pv }, now }),
    eac: computed('E112', eac, { inputs: { budget_reference: approved ? bac : null, cpi }, currency, now, warnings: eac !== null && fewMilestones ? ['Estimation fragile : elle repose sur un seul jalon accepté.'] : [] }),
    resteEngage: computed('E113', committedOnly, { inputs, currency, now }),
    marge: computed('E114', margin, { inputs: { revenu_attendu: revenue, cout_reel: realised }, currency, now }),
    disponibleAEngager: computed('E166', available, { inputs: { budget_reference: approved ? bac : null, realise: realised, engage: committedOnly }, currency, now }),
    margeATerminaison: computed('E167', revenue > 0 && finalCost !== null ? Math.round(((revenue - finalCost) / revenue) * 10000) / 10000 : null, { inputs: { revenu_attendu: revenue, cout_final: finalCost }, now }),
    jalonsATemps: computed('E168', onTimeRate, { inputs: { acceptes_avec_echeance: acceptedDated.length, a_temps: onTime }, now }),
    indiceRetard: computed('E169', delayRate, { inputs: { jalons_echus: overdue.length, non_acceptes: overdue.filter((m) => m.status !== 'accepted').length }, now }),
    variationBudget: computed('E170', budgetVariation, { inputs: { budget_revise: approved ? bac : null, budget_initial: initialBudget }, currency, now }),
    margePrevue: computed('E114', plannedMargin, { inputs: { revenu_attendu: revenue, budget_reference: bac }, currency, now }),
    retour: computed('E115', payback, { inputs: { budget: bac, gain_annuel: project.annualGain ?? null }, now }),
    budgetApprouve: approved,
    // Three statuses kept apart (CNV-13): declared, validated, paid — and (ECR-0181) engaged, invoiced, incurred, paid.
    declare: declared,
    engage: declared,
    facture: invoiced,
    paye: paid,
    aJustifier: live.filter((e) => e.status === 'to_justify').length,
    enAttente: live.filter((e) => e.status === 'submitted').length,
    jalonsEnRetard: late.length,
    lignes: lines,
  };
}

const round2 = (value) => Math.round(value * 100) / 100;

/**
 * The patrimony across countries: the latest valuation of each holding, its
 * mode (declared, estimated, verified), and the consolidated net in the
 * organisation's currency — only with a dated rate for each foreign value.
 */
export function patrimonyView({ holdings = [], base, now = new Date() }) {
  const rows = holdings
    .filter((h) => !h.archivedAt)
    .map((holding) => {
      const values = [...(holding.values ?? [])].sort((a, b) => new Date(b.valuedAt) - new Date(a.valuedAt) || new Date(b.createdAt) - new Date(a.createdAt));
      const latest = values[0] ?? null;
      return {
        ...holding,
        values,
        latest,
        converted: latest ? convert(latest.value, holding.currency, base, latest.rate) : null,
      };
    });
  const valued = rows.filter((r) => r.latest);
  const missingRates = valued.filter((r) => r.converted === null).length;
  const assets = valued.filter((r) => r.kind === 'asset');
  const debts = valued.filter((r) => r.kind === 'debt');
  const net = valued.length === 0 || missingRates > 0 ? null : sum(assets, (r) => r.converted) - sum(debts, (r) => r.converted);

  // By country and currency, in their own currency: never summed across currencies.
  const groups = new Map();
  for (const r of valued) {
    const key = `${r.country}|${r.currency}`;
    const group = groups.get(key) ?? { country: r.country, currency: r.currency, assets: 0, debts: 0 };
    if (r.kind === 'asset') group.assets += r.latest.value;
    else group.debts += r.latest.value;
    groups.set(key, group);
  }
  const byMode = { declared: 0, estimated: 0, verified: 0 };
  for (const r of valued) byMode[r.latest.mode] += 1;

  return {
    lignes: rows,
    parPays: [...groups.values()].map((g) => ({ ...g, net: g.assets - g.debts })),
    parMode: byMode,
    net: computed('E035', net, { inputs: { devise: base, biens: assets.length, dettes: debts.length, cours_manquants: missingRates }, currency: base, now }),
  };
}

/**
 * test.txt D2 (2026-12-20) — the financing plan of a project (SIM-130 « Besoin financement », SIM-180 « Besoin de
 * financement projet Algérie », CMP-062 « Apport vs crédit vs subvention »):
 * - the need: the budget plus the initial working capital;
 * - the resources by state — received, confirmed, still planned — each in the project's currency at its own dated
 *   rate (no rate: the totals are « not computable », never a guess);
 * - the gap on what is secured (received + confirmed) and on everything planned;
 * - the mix: own funds (sent from abroad, in dinars, partners), debt (loan, Islamic financing, leasing), public schemes;
 * - the calendar: month by month, what comes in and the cumulated resources against the need — the month the need
 *   is covered, or « not covered » with what lacks;
 * - for each debt with a cost and a duration, its indicative monthly instalment (constant, rate per year / 12).
 */
export const FUNDING_KINDS = ['apport_devises', 'apport_dinars', 'associe', 'credit', 'islamique', 'leasing', 'aide_publique', 'autre'];
export const FUNDING_FAMILY = { apport_devises: 'own', apport_dinars: 'own', associe: 'own', credit: 'debt', islamique: 'debt', leasing: 'debt', aide_publique: 'grant', autre: 'other' };

export function instalment(principal, annualRate, months) {
  if (!(principal > 0) || !(months > 0) || annualRate === null || annualRate === undefined || annualRate < 0) return null;
  const r = annualRate / 12;
  return Math.round(r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months));
}

export function fundingPlan({ project, fundings = [], now = new Date() }) {
  const currency = project.currency;
  const lines = fundings.map((f) => {
    const converted = convert(f.amount, f.currency, currency, f.rate);
    return { ...f, family: FUNDING_FAMILY[f.kind] ?? 'other', converted, mensualite: FUNDING_FAMILY[f.kind] === 'debt' && converted !== null ? instalment(converted, f.annualCostRate, f.durationMonths) : null };
  });
  const missingRates = lines.filter((l) => l.converted === null).length;
  const total = (rows) => (rows.every((l) => l.converted !== null) ? sum(rows, (l) => l.converted) : null);
  const need = round2(project.budget + (project.initialWorkingCapital ?? 0));
  const received = total(lines.filter((l) => l.status === 'received'));
  const confirmed = total(lines.filter((l) => l.status === 'confirmed'));
  const planned = total(lines.filter((l) => l.status === 'planned'));
  const secured = received === null || confirmed === null ? null : received + confirmed;
  const all = secured === null || planned === null ? null : secured + planned;
  const gap = secured === null ? null : round2(Math.max(0, need - secured));
  const gapIfPlanned = all === null ? null : round2(Math.max(0, need - all));
  const surplus = all === null ? null : round2(Math.max(0, all - need));

  const families = ['own', 'debt', 'grant', 'other'];
  const mix =
    all === null || all === 0
      ? null
      : Object.fromEntries(families.map((fam) => [fam, { montant: round2(sum(lines.filter((l) => l.family === fam), (l) => l.converted)), part: Math.round((sum(lines.filter((l) => l.family === fam), (l) => l.converted) / all) * 10000) / 10000 }]));
  const monthlyDebt = lines.some((l) => l.family === 'debt' && l.mensualite === null) ? null : sum(lines.filter((l) => l.family === 'debt'), (l) => l.mensualite);

  // The calendar: a source counts at its expected month (received without a date: now; planned without a date: apart).
  const month = (d) => new Date(d).toISOString().slice(0, 7);
  const thisMonth = now.toISOString().slice(0, 7);
  const dated = lines.filter((l) => l.converted !== null && (l.expectedAt || l.status === 'received'));
  const undated = lines.filter((l) => l.converted !== null && !l.expectedAt && l.status !== 'received');
  const byMonth = new Map();
  for (const l of dated) {
    const m = l.status === 'received' && !l.expectedAt ? thisMonth : month(l.expectedAt);
    byMonth.set(m, [...(byMonth.get(m) ?? []), l]);
  }
  let cumul = 0;
  let coveredAt = null;
  const calendar = [...byMonth.keys()].sort().map((m) => {
    const rows = byMonth.get(m);
    const entrees = sum(rows, (l) => l.converted);
    cumul += entrees;
    if (coveredAt === null && cumul >= need) coveredAt = m;
    return { mois: m, entrees: round2(entrees), cumul: round2(cumul), manque: round2(Math.max(0, need - cumul)), sources: rows.map((l) => ({ id: l.id, libelle: l.label, statut: l.status })) };
  });

  const inputs = { besoin: need, budget: project.budget, bfr_initial: project.initialWorkingCapital ?? 0, sources: lines.length, cours_manquants: missingRates };
  return {
    besoin: need,
    recu: received,
    confirme: confirmed,
    prevu: planned,
    securise: secured,
    manque: computed('E163', gap, { inputs: { ...inputs, securise: secured }, currency, now }),
    manqueSiTout: gapIfPlanned,
    excedent: surplus,
    mix,
    mensualitesDette: monthlyDebt === null ? null : round2(monthlyDebt),
    calendrier: calendar,
    couvertLe: coveredAt,
    sansDate: undated.map((l) => ({ id: l.id, libelle: l.label, montant: l.converted })),
    coursManquants: missingRates,
    lignes: lines,
  };
}
