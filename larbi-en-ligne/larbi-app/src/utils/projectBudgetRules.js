import { createHash } from 'node:crypto';

/**
 * test.txt V2-M and V2-N (2026-12-23) — the budget plan of a project and its register of measures.
 *
 * Pure rules, no database. Amounts are in major units of their own currency; a line in another currency counts only
 * with its dated, sourced rate, otherwise it is an unknown (never 0). The bases never overlap:
 *   reference (frozen at the approval, J3) / committed / realised / paid / rest to do — and the final cost forecast
 *   is realised + committed-not-invoiced + rest to do, each amount counted once.
 */

export const NATURES = ['capex', 'opex'];
export const FLOW_KINDS = ['contribution', 'withdrawal', 'transfer'];

const r2 = (value) => Math.round(value * 100) / 100;
const sum = (rows, pick) => rows.reduce((s, row) => s + pick(row), 0);

/** One amount in the project's currency; null when the rate that would be needed is missing. */
export function inCurrency(amount, currency, projectCurrency, rate) {
  if (currency === projectCurrency) return amount;
  return rate && rate > 0 ? r2(amount * rate) : null;
}

/** Problems in a whole plan that the shape of one field cannot say. */
export function planProblem(plan) {
  const ids = new Set();
  for (const group of ['lines', 'scenarios', 'flows']) {
    for (const row of plan?.[group] ?? []) {
      if (ids.has(`${group}:${row.id}`)) return { reason: 'duplicateId', path: [group, row.id] };
      ids.add(`${group}:${row.id}`);
    }
  }
  // DATA-37: one flow per source event and per key; the same event never enters twice.
  const keys = new Set();
  const events = new Set();
  for (const f of plan?.flows ?? []) {
    if (f.idempotencyKey && keys.has(f.idempotencyKey)) return { reason: 'flowKeyReused', path: ['flows', f.id] };
    if (f.sourceEventId && events.has(f.sourceEventId)) return { reason: 'flowEventReused', path: ['flows', f.id] };
    if (f.idempotencyKey) keys.add(f.idempotencyKey);
    if (f.sourceEventId) events.add(f.sourceEventId);
  }
  for (const f of plan?.flows ?? []) {
    if (f.kind === 'transfer') {
      if (!f.from || !f.to) return { reason: 'transferNeedsTwoLegs', path: ['flows', f.id] };
      if (f.from === f.to) return { reason: 'transferSameAccount', path: ['flows', f.id] };
    } else if (f.from || f.to) {
      return { reason: 'legsOnlyForTransfer', path: ['flows', f.id] };
    }
  }
  return null;
}

/** The frozen copy of the lines kept at the approval. */
export const frozenLines = (plan) => (plan?.lines ?? []).map((l) => ({ id: l.id, label: l.label, lot: l.lot ?? null, period: l.period ?? null, nature: l.nature, currency: l.currency, amount: l.amount, rate: l.rate ?? null }));

/** Ids of the lines changed, added or removed compared with the frozen copy. */
export function changedLines(frozen, lines) {
  if (!frozen) return [];
  const now = new Map(lines.map((l) => [l.id, l]));
  const before = new Map(frozen.map((l) => [l.id, l]));
  const out = [];
  for (const [id, was] of before) {
    const is = now.get(id);
    if (!is || is.amount !== was.amount || is.nature !== was.nature || is.currency !== was.currency || (is.period ?? null) !== was.period || (is.lot ?? null) !== was.lot || (is.rate ?? null) !== was.rate) out.push(id);
  }
  for (const id of now.keys()) if (!before.has(id)) out.push(id);
  return out;
}

function totalOf(rows) {
  return rows.some((r) => r.converted === null) ? null : r2(sum(rows, (r) => r.converted));
}

function groupBy(rows, key) {
  const map = new Map();
  for (const r of rows) {
    const k = r[key] ?? '—';
    map.set(k, [...(map.get(k) ?? []), r]);
  }
  return [...map.entries()].map(([name, list]) => ({ name, total: totalOf(list), lignes: list.length })).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

/** The plan as the screen draws it: totals by nature, period and lot; scenarios; financing; owner flows. */
/**
 * MOD10 (2026-12-23): how many months the cash forecast covers. A creation is followed over 36 months; another project over
 * its real duration (start to target date, at least 1 month, at most 36); without a known duration, 36 by DEFAULT.
 */
export function cashHorizon({ context = null, startAt = null, targetAt = null } = {}) {
  if (context === 'creation') return { mois: 36, motif: 'creation' };
  if (startAt && targetAt) {
    const s = new Date(startAt);
    const e = new Date(targetAt);
    const months = (e.getUTCFullYear() - s.getUTCFullYear()) * 12 + (e.getUTCMonth() - s.getUTCMonth()) + 1;
    if (months >= 1) return { mois: Math.min(36, months), motif: 'dureeReelle' };
  }
  return { mois: 36, motif: 'defaut' };
}

export function planView({ plan, currency, frozen, fundings = [], horizon = { mois: 36, motif: 'defaut' } }) {
  const lines = (plan?.lines ?? []).map((l) => ({ ...l, converted: inCurrency(l.amount, l.currency, currency, l.rate) }));
  const missingRates = lines.filter((l) => l.converted === null).length;
  const byNature = Object.fromEntries(NATURES.map((n) => [n, totalOf(lines.filter((l) => l.nature === n))]));
  const total = totalOf(lines);

  // A scenario moves each nature by its own percentage; it writes nothing and is never an official entry.
  const scenarios = (plan?.scenarios ?? []).map((s) => {
    const capex = byNature.capex;
    const opex = byNature.opex;
    const value = capex === null || opex === null ? null : r2(capex * (1 + (s.capexPct ?? 0) / 100) + opex * (1 + (s.opexPct ?? 0) / 100));
    return { id: s.id, name: s.name, capexPct: s.capexPct ?? 0, opexPct: s.opexPct ?? 0, note: s.note ?? null, total: value, ecart: value === null || total === null ? null : r2(value - total), officiel: false };
  });

  // Requested and confirmed financing stay apart; a foreign amount without a rate stays unknown.
  const convertFunding = (f) => inCurrency(f.amount, f.currency, currency, f.rate);
  const requested = fundings.filter((f) => f.status === 'planned');
  const confirmed = fundings.filter((f) => f.status === 'confirmed' || f.status === 'received');
  const sumFunding = (rows) => (rows.some((f) => convertFunding(f) === null) ? null : r2(sum(rows, convertFunding)));

  // The owner's own contributions and withdrawals are not revenue; a transfer has two legs and changes no total.
  const flows = plan?.flows ?? [];
  const contributions = r2(sum(flows.filter((f) => f.kind === 'contribution'), (f) => f.amount));
  const withdrawals = r2(sum(flows.filter((f) => f.kind === 'withdrawal'), (f) => f.amount));
  const transfers = flows.filter((f) => f.kind === 'transfer');

  const frozenCopy = frozen ?? null;
  return {
    lignes: lines,
    total,
    cours_manquants: missingRates,
    parNature: byNature,
    parPeriode: groupBy(lines, 'period'),
    parLot: groupBy(lines, 'lot'),
    figeLe: frozenCopy ? true : false,
    scenarios,
    financement: { demande: sumFunding(requested), confirme: sumFunding(confirmed), lignesDemandees: requested.length, lignesConfirmees: confirmed.length },
    flux: { apports: contributions, retraits: withdrawals, net: r2(contributions - withdrawals), virements: transfers.length, horsChiffreAffaires: true, liste: flows },
    previsionnel: { ecritureOfficielle: false },
    // SOC-F028: direct and indirect costs apart; the VAT apart, and the non-recoverable part shown as a cost on top.
    parTypeCout: { direct: totalOf(lines.filter((l) => l.costType === 'direct')), indirect: totalOf(lines.filter((l) => l.costType === 'indirect')), nonClasse: totalOf(lines.filter((l) => !l.costType)) },
    tva: vatOf(lines, currency),
    // SOC-F029, GP-F18: the cash forecast month by month over 36 months, for the base and each scenario.
    tresorerie: { ...cashForecast({ lines, scenarios: plan?.scenarios ?? [], fundings, flows, currency, months: horizon.mois }), horizon },
  };
}

function vatOf(lines, currency) {
  const withVat = lines.filter((l) => typeof l.vat === 'number' && l.vat > 0);
  const conv = (l) => inCurrency(l.vat, l.currency, currency, l.rate);
  if (withVat.some((l) => conv(l) === null)) return { recuperable: null, nonRecuperable: null, coutAvecTvaNonRecuperable: null };
  const recoverable = r2(sum(withVat.filter((l) => l.vatRecoverable === true), conv));
  const lost = r2(sum(withVat.filter((l) => l.vatRecoverable !== true), conv));
  const total = totalOf(lines);
  return { recuperable: recoverable, nonRecuperable: lost, coutAvecTvaNonRecuperable: total === null ? null : r2(total + lost) };
}

const monthOf = (d) => (typeof d === 'string' ? d.slice(0, 7) : d instanceof Date ? d.toISOString().slice(0, 7) : null);
const addMonths = (ym, n) => {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
};

/**
 * The cash forecast of the plan: for each month, the planned spending (moved by the scenario), the confirmed financing
 * at its expected month, the owner's contributions less withdrawals (a transfer changes nothing), and the running balance.
 * Requested financing is a hypothesis: it is never counted. What has no month is counted apart, never guessed.
 */
export function cashForecast({ lines, scenarios = [], fundings = [], flows = [], currency, months = 36 }) {
  if (lines.some((l) => l.converted === null)) return { suffisant: false, motif: 'rateMissing' };
  const confirmed = fundings.filter((f) => f.status === 'confirmed' || f.status === 'received');
  const fundingIn = confirmed.map((f) => ({ month: monthOf(f.expectedAt), amount: inCurrency(f.amount, f.currency, currency, f.rate) }));
  if (fundingIn.some((f) => f.amount === null)) return { suffisant: false, motif: 'rateMissing' };
  const ownFlows = flows.filter((f) => f.kind !== 'transfer').map((f) => ({ month: monthOf(f.date), amount: inCurrency(f.kind === 'withdrawal' ? -f.amount : f.amount, f.currency, currency, f.rate) }));
  const known = [...lines.map((l) => l.period), ...fundingIn.map((f) => f.month), ...ownFlows.map((f) => f.month)].filter(Boolean).sort();
  if (known.length === 0) return { suffisant: false, motif: 'noPeriod' };
  const start = known[0];
  const periods = Array.from({ length: months }, (_, i) => addMonths(start, i));
  const inside = new Set(periods);
  const run = (capexPct, opexPct) => {
    let balance = 0;
    let firstNegative = null;
    const rows = periods.map((p) => {
      const out = r2(sum(lines.filter((l) => l.period === p), (l) => l.converted * (1 + ((l.nature === 'capex' ? capexPct : opexPct) ?? 0) / 100)));
      const fin = r2(sum(fundingIn.filter((f) => f.month === p), (f) => f.amount));
      const own = r2(sum(ownFlows.filter((f) => f.month === p && f.amount !== null), (f) => f.amount));
      balance = r2(balance + fin + own - out);
      if (balance < 0 && firstNegative === null) firstNegative = p;
      return { periode: p, sorties: out, financement: fin, apportsNets: own, solde: balance };
    });
    return { mois: rows, soldeFinal: balance, premierMoisNegatif: firstNegative, besoinMax: r2(Math.max(0, ...rows.map((r) => -r.solde))) };
  };
  return {
    suffisant: true,
    debut: start,
    fin: periods[periods.length - 1],
    base: run(0, 0),
    scenarios: scenarios.map((s) => ({ id: s.id, name: s.name, ...run(s.capexPct ?? 0, s.opexPct ?? 0) })),
    horsPeriode: {
      depenses: r2(sum(lines.filter((l) => !l.period || !inside.has(l.period)), (l) => l.converted)),
      financements: fundingIn.filter((f) => !f.month || !inside.has(f.month)).length,
      flux: ownFlows.filter((f) => !f.month || !inside.has(f.month)).length,
    },
    financementDemandeNonCompte: true,
    ecritureOfficielle: false,
  };
}

/** The final cost and its pieces — one base each, nothing counted twice. */
export function basesOf({ referenceBudget, realised, committed, restToDo, paid }) {
  const known = (v) => v !== null && v !== undefined;
  const final = known(realised) && known(committed) && known(restToDo) ? r2(realised + committed + restToDo) : null;
  return {
    reference: referenceBudget,
    engage: committed ?? null,
    realise: realised ?? null,
    paye: paid ?? null,
    resteAFaire: restToDo ?? null,
    coutFinalPrevu: final,
    ecart: final === null ? null : r2(final - referenceBudget),
  };
}

// --- V2-N: the register of measures -------------------------------------------------------------------------------

/**
 * One definition per measure and scope: its formula in words, its version, its period, its unit, its source, and where
 * the detail sits. A measure whose base is missing is « non calculable » and names what is missing.
 */
export const PROJECT_MEASURES = [
  { code: 'M-REAL', key: 'realise', label: 'Réalisé', formula: 'somme des dépenses facturées et validées, dans la devise du projet', section: 'depenses', period: 'cumul' },
  { code: 'M-ENGAGE', key: 'resteEngage', label: 'Engagé non facturé', formula: 'somme des dépenses engagées (commande ou contrat) pas encore facturées', section: 'depenses', period: 'cumul' },
  { code: 'M-RESTE', key: 'reste', label: 'Reste du budget', formula: 'budget de référence moins réalisé', section: 'budget', period: 'cumul' },
  { code: 'M-JUST', key: 'justifie', label: 'Part justifiée', formula: 'réalisé divisé par déclaré', section: 'depenses', period: 'cumul' },
  { code: 'M-AVANC', key: 'avancement', label: 'Avancement', formula: 'poids des jalons acceptés divisé par le poids total des jalons', section: 'jalons', period: 'cumul' },
  { code: 'M-FINANCER', key: 'aFinancer', label: 'Reste à financer', formula: 'reste du budget moins fonds confirmés, jamais négatif', section: 'financement', period: 'cumul' },
  { code: 'M-EV', key: 'valeurAcquise', label: 'Valeur acquise', formula: 'budget de référence approuvé multiplié par l’avancement des jalons acceptés', section: 'jalons', period: 'cumul' },
  { code: 'M-PV', key: 'valeurPlanifiee', label: 'Valeur planifiée', formula: 'budget de référence approuvé multiplié par le poids des jalons échus', section: 'jalons', period: 'cumul' },
  { code: 'M-CPI', key: 'cpi', label: 'Indice de coût', formula: 'valeur acquise divisée par réalisé', section: 'budget', period: 'cumul' },
  { code: 'M-SPI', key: 'spi', label: 'Indice de délai', formula: 'valeur acquise divisée par valeur planifiée', section: 'jalons', period: 'cumul' },
  { code: 'M-EAC', key: 'eac', label: 'Estimation à terminaison', formula: 'budget de référence divisé par l’indice de coût', section: 'budget', period: 'cumul' },
  { code: 'M-CFE', key: 'coutFinal', label: 'Coût final prévu', formula: 'réalisé plus engagé non facturé plus reste à faire', section: 'budget', period: 'cumul' },
];

export const MEASURE_VERSION = '1.0';

/**
 * DATA-50 (2026-12-23): the versions of each measure's formula, oldest first. A new version is ADDED here with its date and
 * what changed — never written over — so a value recorded earlier can still say which formula produced it. The last one is
 * the formula in force. Every measure starts at 1.0, the definition of the 23/12/2026.
 */
export const MEASURE_FORMULA_HISTORY = Object.fromEntries(PROJECT_MEASURES.map((m) => [m.code, [{ version: '1.0', depuis: '2026-12-23', formule: m.formula, changement: 'première définition' }]]));

/** The version in force of a measure, and its history. */
export function formulaOf(code) {
  const versions = MEASURE_FORMULA_HISTORY[code] ?? [{ version: MEASURE_VERSION, depuis: null, formule: null, changement: null }];
  const current = versions[versions.length - 1];
  return { version: current.version, depuis: current.depuis, historique: versions };
}

/** What a recorded register keeps of each measure: its value, its unit and the version of the formula that gave it. */
export const measureSnapshot = (register) => register.mesures.map((m) => ({ code: m.code, valeur: m.value, unite: m.unit, version: m.version }));

/** A recorded register read again: each measure says whether its formula has changed since it was recorded. */
export function snapshotView(rows) {
  return rows.map((r) => ({
    ...r,
    mesures: (r.mesures ?? []).map((m) => ({ ...m, formuleChangee: formulaOf(m.code).version !== m.version })),
  }));
}

/**
 * Build the register from the project's computed figures (the same ones the home and the report read).
 * `view` is the output of projectView; the register adds nothing of its own to the numbers.
 */
/**
 * DATA-30 (2026-12-23): how fresh the facts behind a measure are — the date of the last expense, milestone or financing of
 * its section; older than 30 days (a DEFAULT) the measure is « ancien », with no fact at all « sansDonnee ». A value is
 * never refreshed by itself.
 */
export const FRESH_DAYS = 30;
const SECTION_FACTS = { depenses: ['depenses'], budget: ['depenses'], jalons: ['jalons'], financement: ['financements', 'depenses'] };
export function freshnessOf(section, lastFacts = {}, now = new Date()) {
  const dates = (SECTION_FACTS[section] ?? []).map((k) => lastFacts[k]).filter(Boolean).map((d) => new Date(d));
  if (dates.length === 0) return { dernierFait: null, ageJours: null, etat: 'sansDonnee' };
  const last = new Date(Math.max(...dates.map((d) => d.getTime())));
  const age = Math.floor((now - last) / 86_400_000);
  return { dernierFait: last.toISOString().slice(0, 10), ageJours: age, etat: age > FRESH_DAYS ? 'ancien' : 'frais' };
}

export function measureRegistry({ view, lastFacts = {}, now = new Date() }) {
  const measures = PROJECT_MEASURES.map((def) => {
    const answer = view[def.key];
    const value = answer?.resultat ?? null;
    const inputs = answer?.entrees_snapshot ?? {};
    const missing = value === null ? Object.entries(inputs).filter(([, v]) => v === null || v === undefined).map(([k]) => k) : [];
    return {
      code: def.code,
      scope: 'project',
      label: def.label,
      formula: formulaOf(def.code).historique.at(-1).formule ?? def.formula,
      version: formulaOf(def.code).version,
      versionDepuis: formulaOf(def.code).depuis,
      versions: formulaOf(def.code).historique,
      period: def.period,
      unit: answer?.unite ?? null,
      source: 'dépenses, jalons et financements du projet',
      freshness: { calculeLe: answer?.calcule_le ?? now.toISOString(), ...freshnessOf(def.section, lastFacts, now) },
      value,
      computable: value !== null,
      missing,
      detail: { section: def.section },
      warnings: answer?.avertissements ?? [],
    };
  });
  // One event for the whole register: the home and the report quote the same fingerprint, so a difference is visible.
  const eventId = createHash('sha256').update(JSON.stringify(measures.map((m) => [m.code, m.value]))).digest('hex').slice(0, 16);
  return { eventId, calculeLe: now.toISOString(), mesures: measures };
}

/** The realised measure's detail, reconciled: the lines it adds up and whether they equal the figure. */
export function reconcile(view) {
  const lines = (view.lignes ?? []).filter((e) => e.status === 'validated' && (e.stage ?? 'invoiced') === 'invoiced');
  const value = view.realise?.resultat ?? null;
  const detailTotal = lines.some((e) => e.converted === null) ? null : r2(sum(lines, (e) => e.converted));
  return {
    mesure: 'M-REAL',
    lignes: lines.map((e) => ({ id: e.id, label: e.label, supplier: e.supplier ?? null, date: e.spentAt, montant: e.converted, devise: e.currency })),
    totalDetail: detailTotal,
    valeur: value,
    reconcilie: value !== null && detailTotal !== null && Math.abs(value - detailTotal) < 0.005,
  };
}

/**
 * SOC-F031, DATA-38 (2026-12-23): the owner's flows against the real payments of the organisation. A flow linked to a
 * payment is reconciled when the payment exists, in the same currency, and is not used by another flow; the gap in amount
 * and in days is shown, never corrected. A flow with no payment stays « declared », not real.
 */
export function linkProblem(flows, payments) {
  const byId = new Map(payments.map((p) => [p.id, p]));
  const seen = new Set();
  for (const f of flows ?? []) {
    if (!f.paymentId) continue;
    const p = byId.get(f.paymentId);
    if (!p) return { reason: 'paymentUnknown', path: ['flows', f.id] };
    if (seen.has(f.paymentId)) return { reason: 'paymentReused', path: ['flows', f.id] };
    seen.add(f.paymentId);
    if (p.currency !== f.currency) return { reason: 'paymentCurrency', path: ['flows', f.id] };
  }
  return null;
}

const dayOf = (d) => Math.floor(new Date(d).getTime() / 86_400_000);

export function flowReconciliation(flows, payments) {
  const byId = new Map(payments.map((p) => [p.id, p]));
  const lignes = (flows ?? []).map((f) => {
    const p = f.paymentId ? byId.get(f.paymentId) : null;
    if (!p) return { id: f.id, statut: f.paymentId ? 'paiementIntrouvable' : 'declare', paiement: null, ecartMontant: null, ecartJours: null };
    const ecartMontant = Math.round((f.amount - p.value) * 100) / 100;
    const ecartJours = dayOf(p.receivedAt) - dayOf(`${f.date}T12:00:00Z`);
    return { id: f.id, statut: ecartMontant === 0 ? 'rapproche' : 'ecart', paiement: { id: p.id, montant: p.value, le: p.receivedAt }, ecartMontant, ecartJours };
  });
  return { lignes, rapproches: lignes.filter((l) => l.statut === 'rapproche').length, ecarts: lignes.filter((l) => l.statut === 'ecart').length, declares: lignes.filter((l) => l.statut === 'declare').length };
}
