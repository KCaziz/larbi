// R45-B (2026-12-15, complément 2): « j'ai vu que tu n'as pas intégré les renseignements pour intégrer un compte :
// il faut lui insérer l'ensemble des informations pour chaque public cible ». The « Référentiel juridique, fiscal et
// comptable 2026 » names them — its qualification grid (« Personne et résidence → activité et autorisation → forme
// juridique → régime fiscal → régime comptable → statut social → obligations ») and its « Dossier entité » (« Forme J,
// activité, profil(s) P, résidence, identifiants, régime F, niveau C, social, date d'effet »). The professional
// identity (proIdentity.js) gives the form and the identifiers; this activity profile gives the rest, common to every
// professional account, plus what each public of the référentiel needs (its checklist's first actions: the ANAE card
// of the auto-entrepreneur, the card of the micro-importer, the stage and labels of a startup, the order of a liberal
// profession or of an accountant, the flows of an importer-exporter, the project of the diaspora).
//
// The client mirrors these rules (client/src/components/account/activityProfile.js).

import { PUBLIC_OF_ACCOUNT_TYPE } from './finPublicModules.js';

export const RESIDENCES = ['resident', 'non_resident'];
// « Commerce, production, artisanat, profession non commerciale, importation ? » (qualification, Activité).
export const ACTIVITY_NATURES = ['commerce', 'production', 'artisanat', 'services', 'profession_liberale', 'importation', 'exportation', 'agriculture'];
// « Exploitant, dirigeant, salarié ? » → CASNOS / CNAS.
export const HOLDER_SOCIAL = ['casnos', 'cnas', 'aucun'];
// « F01 IFU, F02 BNC, F03 réel-BIC ou F04 réel-IBS » — the regime as the person knows it (the company file decides).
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

// The questions of every professional account. `created`: only once the company exists.
const COMMON = {
  required: ['residence', 'activityNature', 'annualRevenue', 'headcount', 'holderSocial'],
  optional: ['wilaya', 'residenceCountry', 'activityCode', 'taxRegime', 'vatStatus', 'accountingRegime', 'startedAt'],
};

// What each public adds: `required`, `requiredCreated` (once created), `optional`.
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

/** The kind of profile of an account: its public, the accounting firm, or the common questions only (null). */
export function profileKindOf(accountType, spaces = []) {
  return PUBLIC_OF_ACCOUNT_TYPE[accountType] ?? (spaces.includes('cabinet') ? 'cabinet' : null);
}

/** Every field a profile of this kind may hold. */
export function profileFieldsOf(kind) {
  const own = PROFILE_OF_KIND[kind] ?? {};
  return ['noCompany', ...COMMON.required, ...COMMON.optional, ...(own.required ?? []), ...(own.requiredCreated ?? []), ...(own.optional ?? [])];
}

const given = (value) => value !== undefined && value !== null && value !== '';

/** The fields of the profile still missing (« profile.<field> »), for a company created or not. */
export function missingProfile(profile, kind, companyCreated) {
  const p = profile ?? {};
  // 2026-12-20 (the client): « un client n'a pas besoin d'avoir une entreprise pour accéder à la gestion budgétaire —
  // il faut ajouter l'option juste pas d'entreprise »: nothing more is asked of it.
  if (p.noCompany === true) return [];
  const own = PROFILE_OF_KIND[kind] ?? {};
  const required = [...COMMON.required, ...(own.required ?? []), ...(companyCreated ? (own.requiredCreated ?? []) : [])];
  // Living in Algeria: the wilaya; abroad: the country.
  if (p.residence === 'resident') required.push('wilaya');
  if (p.residence === 'non_resident') required.push('residenceCountry');
  // A startup with the label says when it obtained it (R45-E: it exonerates the tax on the result).
  if (p.startupLabel === true) required.push('startupLabelAt');
  return required.filter((key) => !given(p[key])).map((key) => `profile.${key}`);
}

/** What is stored: the fields of this kind only, empty ones left out, the residence's other half dropped. */
export function cleanProfile(profile, kind) {
  if (!profile) return null;
  if (profile.noCompany === true) return { noCompany: true };
  const allowed = new Set(profileFieldsOf(kind));
  if (profile.residence === 'resident') allowed.delete('residenceCountry');
  if (profile.residence === 'non_resident') allowed.delete('wilaya');
  if (profile.startupLabel !== true) {
    allowed.delete('startupLabelAt');
    allowed.delete('startupLabelRenewed');
  }
  return Object.fromEntries(Object.entries(profile).filter(([key, value]) => allowed.has(key) && given(value)));
}
