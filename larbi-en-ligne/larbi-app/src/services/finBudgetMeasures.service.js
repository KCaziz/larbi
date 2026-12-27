import { runFormula } from './finFormulas.js';

/**
 * R61-7 (2026-12-22) — the budget measures of the client's tab « Calculs d'écran » (MES): budget variation (CAL-0091) and
 * landing gap (CAL-0117), on the monthly budgets of the organisation (`FinBusinessBudget`).
 *
 * PURE functions; every figure goes through `runFormula`. A missing input gives `resultat: null` and a `raison`, never 0.
 *   - the variation is the budget as REVISED minus the budget as first set, over the lines whose first amount is known
 *     (a line revised before the first amount was kept has none: it is left out and counted, never guessed);
 *   - the landing gap is the forecast for the end of the year minus the INITIAL annual budget. The forecast is what the
 *     person really spent in the months already over, plus the revised budget of the current month and of the months to
 *     come: a method of ours, shown with its inputs — it predicts nothing beyond what is budgeted;
 *   - spending is the purchase invoices of the family, excluding tax, net of credit notes.
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function measure(code, entrees, raison, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? Math.round(run.resultat) : null;
  return { formule_id: run.formule_id, nom: run.nom, unite: run.unite, resultat: value, raison: value === null ? raison : null, entrees: shown };
}

/** CAL-0091 — over the budget lines given. */
export function budgetVariation(rows) {
  if (rows.length === 0) return { ...measure('CAL-0091', { budgetRevise: null, budgetInitial: null }, 'noBudget'), lignes: 0, revisees: 0, sansInitial: 0 };
  const known = rows.filter((r) => isNum(r.initialAmount));
  const revised = known.reduce((sum, r) => sum + r.amount, 0);
  const initial = known.reduce((sum, r) => sum + r.initialAmount, 0);
  const base = known.length === 0 ? measure('CAL-0091', { budgetRevise: null, budgetInitial: null }, 'noInitial') : measure('CAL-0091', { budgetRevise: revised, budgetInitial: initial }, 'noInitial', { budgetRevise: revised, budgetInitial: initial });
  return { ...base, lignes: rows.length, revisees: known.filter((r) => r.amount !== r.initialAmount).length, sansInitial: rows.length - known.length };
}

/**
 * CAL-0117 — for the year. `actual(category, month)` is what was really spent (excluding tax, net of credit notes).
 * Every line of the year must have its first amount, else the initial annual budget is not known.
 */
export function landingGap(rows, { year, currentMonth, actual }) {
  const mine = rows.filter((r) => r.month.startsWith(`${year}-`));
  if (mine.length === 0) return measure('CAL-0117', { forecastFinAnnee: null, budgetAnnuel: null }, 'noBudget');
  if (mine.some((r) => !isNum(r.initialAmount))) return measure('CAL-0117', { forecastFinAnnee: null, budgetAnnuel: null }, 'noInitial');
  const initial = mine.reduce((sum, r) => sum + r.initialAmount, 0);
  const forecast = mine.reduce((sum, r) => sum + (r.month < currentMonth ? actual(r.category, r.month) : r.amount), 0);
  return measure('CAL-0117', { forecastFinAnnee: forecast, budgetAnnuel: initial }, 'noInitial', { forecastFinAnnee: forecast, budgetAnnuel: initial });
}

/** What the dashboards read: the variation of the month and of the year, and the landing gap of the year. */
export function budgetMeasures({ rows, documents, creditNotesOf, year, month, now = new Date() }) {
  const spent = new Map();
  for (const d of documents) {
    if (d.kind !== 'purchase' || !d.category || !d.issuedAt) continue;
    const key = `${d.category}|${new Date(d.issuedAt).toISOString().slice(0, 7)}`;
    spent.set(key, (spent.get(key) ?? 0) + d.amountExcl - creditNotesOf(d, documents).reduce((sum, c) => sum + c.amountExcl, 0));
  }
  const currentMonth = now.toISOString().slice(0, 7);
  return {
    annee: year,
    mois: month,
    variationMois: budgetVariation(rows.filter((r) => r.month === month)),
    variationAnnee: budgetVariation(rows.filter((r) => r.month.startsWith(`${year}-`))),
    ecartAtterrissage: landingGap(rows, { year, currentMonth, actual: (category, m) => spent.get(`${category}|${m}`) ?? 0 }),
  };
}
