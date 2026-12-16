// R45-D (2026-12-15): the chapters of the client's manual that hold accounting schemes (E001 to E185), and the
// compartments of the organisation's space each one feeds (« des informations à intégrer dans les différents
// compartiments »). Chapter 01 and 09 to 12 have no scheme.
export const SCHEMA_CHAPTERS = ['02', '03', '04', '05', '06', '07', '08'];

// 2026-12-16 (test.txt A3): every compartment with operations — the cash book of the home (treasury, 03), the fixed
// assets and contracts (04) beside the financing and the patrimony, the closing (08) beside the reports.
export const SCHEMA_CHAPTERS_OF_TAB = {
  home: ['03', '08'],
  purchasing: ['02'],
  stock: ['02', '08'],
  production: ['02'],
  sales: ['03'],
  documents: ['03'],
  hr: ['05'],
  payroll: ['05'],
  funding: ['06', '04'],
  investors: ['06'],
  risks: ['06'],
  transition: ['06'],
  formalities: ['06'],
  patrimony: ['04'],
  trade: ['07', '02'],
  reports: ['08'],
  accounting: ['02', '03', '04', '05', '06', '07', '08'],
};

// 2026-12-16 (test.txt A4): the publics that keep a cash accounting, not the full SCF (manual, ch. 11.1 « Matrice
// des parcours »), see only the schemes of their operations — not the 185. Auto-entrepreneur: register of receipts
// and expenses, IFU 0,5 %, CASNOS, invoices TTC. Liberal profession: fees, BNC or IFU, VAT if applicable, fixed
// assets. Micro / TPE: stock, purchases, cash, invoices and third parties, IFU or real regime, payroll if employer.
// Micro-importer: trips, lots, purchase price, duties, customs proof and resale.
const HOLDER = ['E097', 'E098', 'E119', 'E134', 'E135'];
const CASH = ['E036', 'E037', 'E046', 'E052', 'E053'];
export const SCHEMAS_OF_PUBLIC = {
  'PUB-02': ['E010', 'E031', 'E033', 'E034', ...CASH, 'E117', 'E118', ...HOLDER],
  'PUB-01': ['E030', 'E031', 'E032', 'E034', 'E042', 'E043', 'E045', ...CASH, 'E060', 'E070', 'E102', 'E103', 'E117', 'E118', ...HOLDER],
  'PUB-05': ['E001', 'E002', 'E003', 'E010', 'E013', 'E015', 'E018', 'E027', 'E028', 'E033', 'E034', 'E038', 'E042', 'E045', ...CASH, 'E054', 'E060', 'E070', 'E089', 'E090', 'E091', 'E092', 'E093', 'E102', 'E103', 'E117', 'E118', ...HOLDER, 'E142', 'E143'],
  'PUB-08': ['E003', 'E011', 'E012', 'E028', 'E033', 'E034', ...CASH, 'E153', 'E154', 'E156', 'E157', ...HOLDER],
};
/** The chapters that hold at least one of these schemes. */
export const chaptersOfSubset = (ids, chapters) => chapters.filter((c) => ids.some((id) => chapterOfScheme(id) === c));
// The chapter of a scheme from its number (E001–E027: 02, E028–E059: 03, E060–E088: 04, E089–E119: 05,
// E120–E152: 06, E153–E169: 07, E170–E185: 08), so the links need not load the 185 schemes.
const CHAPTER_BOUNDS = [
  [27, '02'],
  [59, '03'],
  [88, '04'],
  [119, '05'],
  [152, '06'],
  [169, '07'],
  [185, '08'],
];
function chapterOfScheme(id) {
  const n = Number(id.slice(1));
  return CHAPTER_BOUNDS.find(([last]) => n <= last)?.[1] ?? null;
}

// The manual's conventions (« 445-D = TVA déductible ; 445-C = TVA collectée … ; ces suffixes sont internes ») mapped
// to the accounts the ledger keeps: the deductible and collected VAT have their own subdivisions, the other
// suffixes stay on the account they qualify.
const SUFFIXED = { '445-D': '4456', '445-C': '4457' };
export const ledgerAccountOf = (code) => SUFFIXED[code] ?? code.replace(/-[A-Z]$/, '');

/** The 185 schemes and the manual, loaded on demand (≈ 120 KB), in the reader's language (I.6, 2026-12-16: the client's
 * French text, translated into English and Arabic; codes, accounts and amounts are the same in the three files). */
const contentLang = (language) => (['en', 'ar'].includes(String(language ?? '').slice(0, 2)) ? String(language).slice(0, 2) : 'fr');
const SCHEMA_FILES = {
  fr: () => import('../../data/scf/schemas.json'),
  en: () => import('../../data/scf/schemas.en.json'),
  ar: () => import('../../data/scf/schemas.ar.json'),
};
export const loadSchemas = (language) => SCHEMA_FILES[contentLang(language)]().then((module) => module.default);
