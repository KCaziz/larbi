// R45-B (2026-12-15): the activity profile a professional account gives — same rules as the server
// (server/src/constants/activityProfile.js): the questions of every professional account, then those of its public.
import { PUBLIC_OF_ACCOUNT_TYPE } from '../../config/spaces.js';

export const RESIDENCES = ['resident', 'non_resident'];
export const ACTIVITY_NATURES = ['commerce', 'production', 'artisanat', 'services', 'profession_liberale', 'importation', 'exportation', 'agriculture'];
export const HOLDER_SOCIAL = ['casnos', 'cnas', 'aucun'];
export const PROFILE_REGIMES = ['ifu', 'bnc', 'irg', 'reel', 'inconnu'];
// R45: « régime fiscal → régime comptable » — VAT liability and the accounting level of the référentiel (C01 specific
// registers, C02 SCF treasury, C03 full SCF), as the person knows them.
export const VAT_STATUSES = ['assujetti', 'non_assujetti', 'inconnu'];
export const ACCOUNTING_REGIMES = ['C01', 'C02', 'C03', 'inconnu'];
export const STARTUP_STAGES = ['idee', 'prototype', 'mvp', 'commercialisation', 'croissance'];
export const TRADE_FLOWS = ['import', 'export', 'both'];
export const DIASPORA_PROJECTS = ['creation', 'investissement', 'partenariat', 'transfert'];
export const FIRM_KINDS = ['expert_comptable', 'commissaire_comptes', 'comptable_agree'];
// AE correctifs §2 (2026-12-20): « situation : projet / en cours / actif / cessation ; carte ANAE (référence, dates,
// statut), NIF, affiliation CASNOS ».
export const AE_STATUSES = ['projet', 'en_cours', 'actif', 'cessation'];
export const CASNOS_STATUSES = ['affilie', 'en_cours', 'non_affilie'];

const COMMON_REQUIRED = ['residence', 'activityNature', 'annualRevenue', 'headcount', 'holderSocial'];

export const PROFILE_OF_KIND = {
  'PUB-01': { required: ['profession'], optional: ['orderNumber'] },
  'PUB-02': { required: ['aeStatus'], requiredCreated: ['aeCard'], optional: ['aeCardAt', 'aeCardEndAt', 'casnosStatus'] },
  'PUB-03': { required: ['stage'], optional: ['innovativeLabel'] },
  'PUB-04': { required: ['stage'], optional: ['startupLabel', 'startupLabelAt', 'startupLabelRenewed'] },
  'PUB-08': { requiredCreated: ['microImportCard'], optional: ['mainCountries'] },
  'PUB-09': { required: ['tradeFlow'], optional: ['mainCountries'] },
  'PUB-10': { required: ['projectKind'] },
  cabinet: { required: ['firmKind'], requiredCreated: ['orderNumber'] },
};

/** The kind of profile of an account type: its public, the accounting firm, or the common questions only. */
export const profileKindOf = (accountType, space) => PUBLIC_OF_ACCOUNT_TYPE[accountType] ?? (space === 'cabinet' ? 'cabinet' : null);

const NUMBERS = ['annualRevenue', 'headcount'];
const BOOLEANS = ['noCompany', 'innovativeLabel', 'startupLabel', 'startupLabelRenewed'];
const given = (value) => value !== undefined && value !== null && String(value).trim() !== '';

/** The fields of the profile still missing (« profile.<field> »). */
export function missingProfileFields(profile = {}, kind, companyCreated) {
  // 2026-12-20: « pas d'entreprise » — nothing more is asked (same rule as the server).
  if (profile?.noCompany === true) return [];
  const own = PROFILE_OF_KIND[kind] ?? {};
  const required = [...COMMON_REQUIRED, ...(own.required ?? []), ...(companyCreated ? (own.requiredCreated ?? []) : [])];
  if (profile.residence === 'resident') required.push('wilaya');
  if (profile.residence === 'non_resident') required.push('residenceCountry');
  if (profile.startupLabel === true) required.push('startupLabelAt');
  return required.filter((key) => !given(profile[key])).map((key) => `profile.${key}`);
}

/** What is sent: numbers as numbers, empty fields left out (the server keeps its kind's fields only). */
export function profileBody(profile = {}) {
  if (profile?.noCompany === true) return { noCompany: true };
  const body = {};
  for (const [key, value] of Object.entries(profile)) {
    if (BOOLEANS.includes(key)) {
      if (value === true || value === false) body[key] = value;
    } else if (NUMBERS.includes(key)) {
      if (given(value) && Number.isFinite(Number(value))) body[key] = Math.round(Number(value));
    } else if (given(value)) body[key] = String(value).trim();
  }
  return body;
}

/** The server's answer turned back into the form's values. */
export const profileFromUser = (profile) => Object.fromEntries(Object.entries(profile ?? {}).map(([key, value]) => [key, NUMBERS.includes(key) ? String(value) : value]));
