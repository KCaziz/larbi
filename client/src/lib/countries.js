import { formatDate } from './format.js';

// R45-A (2026-12-14): the register of countries (FATF, EU lists, Algeria's agreements) as the client reads it —
// the public page (/outils/pays), the trade operations and the global search. The register itself is the server's
// (GET /tools/pays), maintained in the administration.

const SHORT = (language) => (['fr', 'en', 'ar'].includes(String(language).slice(0, 2)) ? String(language).slice(0, 2) : 'fr');

/** The name of a country in the interface's language: the register's own name if it gives one, else the browser's. */
export function countryName(row, language) {
  const lang = SHORT(language);
  const own = row?.[`name${lang[0].toUpperCase()}${lang[1]}`];
  if (own) return own;
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(row.iso) ?? row.iso;
  } catch {
    return row.iso;
  }
}

/** The points of vigilance of a country, most serious first: { level: 'danger' | 'warning' | 'info', text }. */
export function countryAlerts(row, t, language) {
  const out = [];
  if (row.fatf === 'call_action') out.push({ level: 'danger', text: `${t('countries.columns.fatf')} : ${t('countries.fatf.call_action')}${row.fatfMeasure ? ` (${t(`countries.measure.${row.fatfMeasure}`)})` : ''}` });
  if (row.fatf === 'grey') out.push({ level: 'warning', text: `${t('countries.columns.fatf')} : ${t('countries.fatf.grey')}` });
  if (row.euListed || row.euChange === 'addition') out.push({ level: 'warning', text: `${t('countries.columns.eu')} : ${euText(row, t)}` });
  for (const text of agreementTexts(row, t, language)) out.push({ level: 'info', text });
  return out;
}

export function euText(row, t) {
  const base = row.euListed ? t('countries.eu.listed', { section: row.euSection ?? '—' }) : t('countries.eu.notListed');
  return row.euChange !== 'none' ? `${base} — ${t(`countries.eu.${row.euChange}`)}` : base;
}

export function agreementTexts(row, t, language) {
  const out = [];
  if (row.euAgreement) out.push(t('countries.agreements.euAgreement'));
  if (row.gzale) out.push(t('countries.agreements.gzale'));
  if (row.bilateral) out.push(t('countries.agreements.bilateral'));
  if (row.zlecafDgd) {
    const date = (day) => formatDate(language, `${day}T00:00:00.000Z`);
    const base = !row.zlecafSigned
      ? t('countries.agreements.zlecafNotSigned')
      : row.zlecafRatified
        ? t('countries.agreements.zlecaf', { signed: date(row.zlecafSigned), ratified: date(row.zlecafRatified) })
        : t('countries.agreements.zlecafNotRatified', { signed: date(row.zlecafSigned) });
    out.push(`${base} (${t(`countries.agreements.dgd.${row.zlecafDgd}`)})`);
  }
  return out;
}

// The document's official sources (R1–R13), their addresses.
export const COUNTRY_SOURCES = [
  ['R1', 'https://www.fatf-gafi.org/content/fatf-gafi/en/countries/black-and-grey-lists.html'],
  ['R2', 'https://www.fatf-gafi.org/en/publications/High-risk-and-other-monitored-jurisdictions/call-for-action-october-2026.html'],
  ['R3', 'https://www.fatf-gafi.org/content/fatf-gafi/fr/publications/High-risk-and-other-monitored-jurisdictions/increased-monitoring-october-2026.html'],
  ['R3b', 'https://www.fatf-gafi.org/content/fatf-gafi/en/publications/Fatfgeneral/outcomes-fatf-plenary-june-2026.html'],
  ['R4', 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:02016R1675-20260129'],
  ['R5', 'https://finance.ec.europa.eu/news/commission-updates-list-high-risk-third-countries-support-international-fight-against-financial-2026-12-07_en'],
  ['R6', 'https://www.douane.gov.dz/spip.php?rubrique50=&var_mode=calcul'],
  ['R7', 'https://www.commerce.gov.dz/fr/zone-arabe-de-libre-echange'],
  ['R8', 'https://www.commerce.gov.dz/fr/e-accord-d-association-entre-l-algerie-et-l-union-europeenne'],
  ['R9', 'https://commerce.gov.dz/fr/accord-commercial-preferentiel-algero-tunisien'],
  ['R10', 'https://www.douane.gov.dz/IMG/pdf/manuel_sur_les_regles_d_origine_applicables_en_algerie-2.pdf'],
  ['R11', 'https://au.int/sites/default/files/treaties/36437-sl-AGREEMENT_ESTABLISHING_THE_AFRICAN_CONTINENTAL_FREE_TRADE_AREA_1.pdf'],
  ['R12', 'https://douane.gov.dz/spip.php?article805=&debut_documents_joints=0'],
  ['R13', 'https://www.commerce.gov.dz/fr/certificat-d-origine'],
];
