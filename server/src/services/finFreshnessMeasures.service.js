import { runFormula } from './finFormulas.js';

/**
 * R61-4 (2026-12-22) — the freshness and progress measures of the client's tab « Calculs d'écran » (MES): age of an
 * information (CAL-0078), age of a regulatory source since its official check (CAL-0244, CAL-0322), administrative
 * progress of a file (CAL-0079) and the gap between a bank statement and the platform balance (CAL-0111).
 *
 * PURE functions; every figure goes through `runFormula`. A missing date gives `resultat: null` and a `raison`, never
 * 0 days. Ages are whole days (« stocker jours entiers »); a date in the future is not an age.
 */

const dayOf = (date) => new Date(date).toISOString().slice(0, 10);

function measure(code, entrees, raison, unite, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    unite: unite ?? (run.unite === '%' ? 'ratio' : run.unite),
    resultat: value === null ? null : run.unite === '%' ? Math.round(value * 10) / 1000 : run.unite === 'montant' ? Math.round(value) : value,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

/** CAL-0078 — days between the day an information was collected and today. */
export function informationAge(collectedAt, now = new Date()) {
  const m = measure('CAL-0078', { dateArrete: dayOf(now), dateReference: collectedAt ? dayOf(collectedAt) : null }, 'neverCollected', 'jours', { collecte: collectedAt ? dayOf(collectedAt) : null });
  return m.resultat !== null && m.resultat < 0 ? { ...m, resultat: null, raison: 'future' } : m;
}

/**
 * CAL-0244 / CAL-0322 — days since a regulatory source was last checked against the official text. `perimee` follows
 * the source's own frequency (a never-checked source is out of date); null when there is no frequency to compare with.
 */
export function sourceAge(lastCheckedAt, frequencyDays = null, now = new Date()) {
  const m = measure('CAL-0244', { dateArrete: dayOf(now), dateReference: lastCheckedAt ? dayOf(lastCheckedAt) : null }, 'neverChecked', 'jours', { verifiee: lastCheckedAt ? dayOf(lastCheckedAt) : null, frequenceJours: frequencyDays });
  const age = m.resultat !== null && m.resultat < 0 ? { ...m, resultat: null, raison: 'future' } : m;
  return { ...age, perimee: age.resultat === null ? (age.raison === 'neverChecked' ? true : null) : typeof frequencyDays === 'number' ? age.resultat > frequencyDays : null };
}

/** CAL-0079 — steps validated ÷ steps due. Not a regulatory validation nor a guarantee: the screens say so. */
export function administrativeProgress(validated, due) {
  return measure('CAL-0079', { etapesValidees: due > 0 ? validated : null, etapesExigibles: due > 0 ? due : null }, 'noStepDue', 'ratio', { validees: validated, exigibles: due });
}

/** CAL-0111 — statement balance − platform balance, with the account and the date of the check. */
export function bankGap(check, currency) {
  if (!check) return measure('CAL-0111', { soldeBanque: null, soldeComptable: null }, 'noCheck', currency, {});
  return measure('CAL-0111', { soldeBanque: check.statementBalance, soldeComptable: check.bookBalance }, 'noCheck', currency, { compte: check.account, date: dayOf(check.checkedAt) });
}
