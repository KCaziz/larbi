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

  const counted = milestones.filter((m) => m.status !== 'rejected');
  const weights = sum(counted, (m) => m.weight);
  const accepted = sum(milestones.filter((m) => m.status === 'accepted'), (m) => m.weight);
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
    avancement: computed('E033', progress, { inputs: { jalons: milestones.length, poids_acceptes: accepted, poids_total: weights }, currency, now }),
    aFinancer: computed('E034', toFinance, { inputs: { ...inputs, fonds_confirmes: project.fundsConfirmed }, currency, now }),
    valeurAcquise: computed('E108', ev, { inputs: evInputs, currency, now }),
    valeurPlanifiee: computed('E109', pv, { inputs: evInputs, currency, now }),
    cpi: computed('E110', cpi, { inputs: { valeur_acquise: ev, cout_reel: realised }, now }),
    spi: computed('E111', spi, { inputs: { valeur_acquise: ev, valeur_planifiee: pv }, now }),
    eac: computed('E112', eac, { inputs: { budget_reference: approved ? bac : null, cpi }, currency, now, warnings: eac !== null && fewMilestones ? ['Estimation fragile : elle repose sur un seul jalon accepté.'] : [] }),
    resteEngage: computed('E113', committedOnly, { inputs, currency, now }),
    marge: computed('E114', margin, { inputs: { revenu_attendu: revenue, cout_reel: realised }, currency, now }),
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
