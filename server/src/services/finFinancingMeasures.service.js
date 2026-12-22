import { runFormula } from './finFormulas.js';

/**
 * R61-5 (2026-12-22) — the financing measures of the client's tab « Calculs d'écran » (MES): the relative own
 * contribution (CAL-0138) and the amount to finance (CAL-0139).
 *
 * PURE functions; every figure goes through `runFormula`. A missing input gives `resultat: null` and a `raison`,
 * never 0. A project cost of 0 cannot give a share: not computable. A subsidy that is not obtained yet is a
 * hypothesis: it is left out of the amount to finance, and the measure says so (`subventionEcartee`).
 */

const isAmount = (v) => typeof v === 'number' && Number.isFinite(v);

function measure(code, entrees, raison, shown = {}) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    // The engine's « % » becomes a ratio, as every rate the screens read.
    unite: run.unite === '%' ? 'ratio' : run.unite,
    resultat: value === null ? null : run.unite === '%' ? Math.round(value * 10) / 1000 : value,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

/** CAL-0138 — own contribution ÷ project cost. A cost of 0, or a missing figure, is not computable. */
export function ownContributionRate({ apport, coutProjet } = {}) {
  if (isAmount(coutProjet) && coutProjet <= 0) return measure('CAL-0138', { apport: null, coutProjet: null }, 'noCost', { apport, coutProjet });
  const missing = !isAmount(apport) ? 'noContribution' : 'noCost';
  return measure('CAL-0138', { apport, coutProjet }, missing, { apport, coutProjet });
}

/**
 * CAL-0139 — investment + initial working capital + reserve − own funds − SURE subsidies. A subsidy not obtained
 * (`subventionObtenue` false) is a hypothesis and is discarded; without any subsidy the amount is 0 (nothing to deduct).
 */
export function amountToFinance({ investissement, bfrInitial, reserve, fondsPropres, subvention = null, subventionObtenue = false } = {}) {
  const discarded = isAmount(subvention) && subvention > 0 && subventionObtenue !== true;
  const sure = isAmount(subvention) && subventionObtenue === true ? subvention : 0;
  const run = measure(
    'CAL-0139',
    { investissement, bfrInitial, reserve, fondsPropres, subventionsSures: sure },
    [investissement, bfrInitial, reserve].every(isAmount) ? 'noContribution' : 'noInvestment',
    { investissement, bfrInitial, reserve, fondsPropres, subventionsSures: sure },
  );
  // Own funds above the need: nothing to finance, never a negative amount.
  const value = run.resultat === null ? null : Math.max(0, run.resultat);
  return { ...run, resultat: value, subventionEcartee: discarded ? subvention : null };
}

/**
 * R61-9 (IND-0907, IND-0908) — CAL-0298: coverage of the preparation of a campaign = required pieces validated ÷ applicable
 * pieces. No piece applicable is not computable, never 100 %. The external validation of the platform (« statut CIP ») is
 * not done by the application: it is « verified » only when the person recorded the platform, its authorisation number and
 * the date she checked it; nothing here certifies it.
 */
export function campaignCoverage({ faits, attendus, plateformeVerifiee = false } = {}) {
  const ok = isAmount(faits) && isAmount(attendus) && attendus > 0;
  const m = measure('CAL-0298', ok ? { elementsValides: faits, elementsRequis: attendus } : { elementsValides: null, elementsRequis: null }, 'noPiece', { elementsValides: faits ?? null, elementsRequis: attendus ?? null });
  return { ...m, statutCip: plateformeVerifiee ? 'declaredChecked' : 'toVerify' };
}
