import { runFormula } from './finFormulas.js';

/**
 * R61-6 (2026-12-22) — the industrial measures of the client's tab « Calculs d'écran » (MES): material yield (CAL-0204,
 * « unités comparables ») and execution delay index (CAL-0134, « périodes de référence »).
 *
 * PURE functions; every figure goes through `runFormula`. A missing input gives `resultat: null` and a `raison`, never 0.
 *   - the material yield is good quantity ÷ material consumed, and only when both are in the SAME unit (kg of paste for
 *     kg of biscuits): with another unit, or with several units among the materials, the ratio would compare things that
 *     do not compare — said, not computed;
 *   - the execution delay index is the work orders due within the period and already past due that are not done, over
 *     the work orders due within the period and already past due (the cancelled ones are not due any more).
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function measure(code, entrees, raison, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    unite: 'ratio',
    // The engine's « % » becomes a ratio, as every rate the screens read.
    resultat: value === null ? null : run.unite === '%' ? Math.round(value * 10) / 1000 : Math.round(value * 1000) / 1000,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

/** CAL-0204 — good quantity ÷ material consumed, for one work order or one group of them, in a single unit. */
export function materialYield({ quantiteBonne, unite, consommations, termine = true } = {}) {
  const shown = { quantiteBonne: quantiteBonne ?? null, unite: unite ?? null };
  if (!termine || !isNum(quantiteBonne)) return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, 'notDone', shown);
  const lines = (consommations ?? []).filter((c) => isNum(c.consomme) && c.consomme > 0);
  if (lines.length === 0) return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, 'noConsumption', shown);
  if (!unite || lines.some((c) => c.unite !== unite)) return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, 'unitsDiffer', shown);
  const consumed = lines.reduce((sum, c) => sum + c.consomme, 0);
  return measure('CAL-0204', { quantiteBonne, matiereConsommee: consumed }, 'noConsumption', { ...shown, matiereConsommee: consumed });
}

/** The yield of a month: every done order closed in it, only when they all share one unit (a single product unit). */
export function monthlyMaterialYield(orders) {
  const done = orders.filter((o) => o.statut === 'done');
  if (done.length === 0) return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, 'notDone');
  const units = new Set(done.map((o) => o.unite));
  if (units.size !== 1) return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, 'unitsDiffer');
  const rows = done.map((o) => o.rendementMatiere?.entrees);
  if (done.some((o) => o.rendementMatiere?.resultat === null || o.rendementMatiere?.resultat === undefined)) {
    const first = done.find((o) => o.rendementMatiere?.resultat === null);
    return measure('CAL-0204', { quantiteBonne: null, matiereConsommee: null }, first?.rendementMatiere?.raison ?? 'noConsumption');
  }
  const good = rows.reduce((sum, r) => sum + r.quantiteBonne, 0);
  const consumed = rows.reduce((sum, r) => sum + r.matiereConsommee, 0);
  return measure('CAL-0204', { quantiteBonne: good, matiereConsommee: consumed }, 'noConsumption', { quantiteBonne: good, matiereConsommee: consumed, unite: [...units][0] });
}

/**
 * CAL-0134 — work orders due in [from, to) and already past due at `now`, not cancelled: how many are not done.
 * Nothing due yet in the period is not 0 %: not computable.
 */
export function executionDelay(orders, { from, to, now = new Date() }) {
  const due = orders.filter((o) => o.statut !== 'cancelled' && o.finPrevue && new Date(o.finPrevue) >= from && new Date(o.finPrevue) < to && new Date(o.finPrevue) <= now);
  const late = due.filter((o) => o.statut !== 'done');
  const m = measure('CAL-0134', { tachesEchuesNonValidees: late.length, tachesExigibles: due.length }, 'noDueOrder', { tachesEchuesNonValidees: late.length, tachesExigibles: due.length });
  return m;
}
