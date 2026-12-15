// R45-D (2026-12-15): the chapters of the client's manual that hold accounting schemes (E001 to E185), and the
// compartments of the organisation's space each one feeds (« des informations à intégrer dans les différents
// compartiments »). Chapter 01 and 09 to 12 have no scheme.
export const SCHEMA_CHAPTERS = ['02', '03', '04', '05', '06', '07', '08'];

export const SCHEMA_CHAPTERS_OF_TAB = {
  purchasing: ['02'],
  stock: ['02'],
  production: ['02'],
  sales: ['03'],
  hr: ['05'],
  payroll: ['05'],
  funding: ['06'],
  risks: ['06'],
  transition: ['06'],
  trade: ['07'],
  accounting: ['02', '03', '04', '05', '06', '07', '08'],
};

// The manual's conventions (« 445-D = TVA déductible ; 445-C = TVA collectée … ; ces suffixes sont internes ») mapped
// to the accounts the ledger keeps: the deductible and collected VAT have their own subdivisions, the other
// suffixes stay on the account they qualify.
const SUFFIXED = { '445-D': '4456', '445-C': '4457' };
export const ledgerAccountOf = (code) => SUFFIXED[code] ?? code.replace(/-[A-Z]$/, '');

/** The 185 schemes and the manual, loaded on demand (≈ 120 KB). */
export const loadSchemas = () => import('../../data/scf/schemas.json').then((module) => module.default);
