import { runFormula } from './finFormulas.js';

/**
 * R61-2 (2026-12-22) — the accounting measures of the client's tab « Calculs d'écran » (MES) on the accounting
 * screens: balance of an entry and of the books (CAL-0211, 0256), automatic entries balanced and never doubled
 * (CAL-0259), mapping coverage (CAL-0255), bank reconciliation gap (CAL-0215) and correction rate of the anomalies
 * (CAL-0262).
 *
 * PURE functions over rows already read; every figure goes through `runFormula`. A missing input gives
 * `resultat: null` and a `raison`, never 0. Amounts are in minor units of `currency`.
 */

function measure(code, entrees, raison, currency, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    unite: run.unite === 'montant' ? currency : run.unite,
    resultat: value === null ? null : run.unite === 'montant' ? Math.round(value) : Math.round(value * 1000) / 1000,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

const debitsOf = (lines) => lines.map((l) => l.debit ?? 0);
const creditsOf = (lines) => lines.map((l) => l.credit ?? 0);

/** CAL-0211 — Σ debits − Σ credits of one entry (0 when it balances). */
export function entryGap(lines, currency) {
  return measure('CAL-0211', { debits: debitsOf(lines), credits: creditsOf(lines) }, 'noLine', currency, { lignes: lines.length });
}

/**
 * The checks of the books, shown above every view of the accounting screen.
 * `entries`: all entries with their lines (drafts included); the balance of the books reads the validated ones.
 */
export function ledgerMeasures({ entries = [], checks = [], mappings = [], currency }) {
  const validated = entries.filter((e) => e.status === 'validated');
  const lines = validated.flatMap((e) => e.lines);
  const equilibre = validated.length
    ? measure('CAL-0256', { debits: debitsOf(lines), credits: creditsOf(lines) }, 'noEntry', currency, { ecritures: validated.length })
    : measure('CAL-0256', { debits: null, credits: null }, 'noEntry', currency, { ecritures: 0 });
  const unbalanced = entries.filter((e) => Math.round(entryGap(e.lines, currency).resultat ?? 0) !== 0 || e.lines.length < 2);

  // CAL-0259 — the automatic entries (proposed from an event and accepted): balanced, and one per event.
  const auto = entries.filter((e) => e.source === 'auto');
  const autoLines = auto.flatMap((e) => e.lines);
  const keys = auto.map((e) => e.sourceKey).filter(Boolean);
  const automatiques = auto.length
    ? measure('CAL-0259', { debits: debitsOf(autoLines), credits: creditsOf(autoLines) }, 'noAutoEntry', currency, { ecritures: auto.length, doublons: keys.length - new Set(keys).size })
    : measure('CAL-0259', { debits: null, credits: null }, 'noAutoEntry', currency, { ecritures: 0, doublons: 0 });

  // CAL-0255 — imported accounts mapped to the chart.
  const mapped = mappings.filter((m) => m.account).length;
  const couverture = measure('CAL-0255', { comptesMappes: mappings.length ? mapped : null, comptesImportes: mappings.length || null }, 'noImport', currency, {
    comptesImportes: mappings.length,
    comptesMappes: mapped,
  });

  // CAL-0215 — the latest reconciliation: statement balance − book balance at its date.
  const last = [...checks].sort((a, b) => new Date(b.checkedAt) - new Date(a.checkedAt))[0] ?? null;
  const rapprochement = last
    ? measure('CAL-0215', { soldeBanque: last.statementBalance, soldeComptable: last.bookBalance }, 'noCheck', currency, { compte: last.account, date: new Date(last.checkedAt).toISOString().slice(0, 10) })
    : measure('CAL-0215', { soldeBanque: null, soldeComptable: null }, 'noCheck', currency, {});

  return {
    devise: currency,
    equilibre,
    ecrituresDesequilibrees: unbalanced.length,
    automatiques,
    couverture,
    rapprochement,
  };
}

/** CAL-0262 — anomalies closed ÷ anomalies found (a cabinet's controls keep both). */
export function correctionRate(anomalies = []) {
  const closed = anomalies.filter((a) => a.status === 'closed').length;
  return measure('CAL-0262', { anomaliesCorrigees: anomalies.length ? closed : null, anomaliesConstatees: anomalies.length || null }, 'noAnomaly', null, {
    constatees: anomalies.length,
    corrigees: closed,
  });
}
