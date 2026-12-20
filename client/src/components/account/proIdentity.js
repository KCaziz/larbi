// 2026-12-12 (the client): the professional identity's rules, as the server's
// (constants/proIdentity.js) — shared by the registration, the completion page
// and the fields themselves.
import { missingProfileFields, profileBody, profileFromUser } from './activityProfile.js';

export const PRO_IDENTITY_SPACES = ['professionnel', 'international', 'cabinet'];
// R45-0 (2026-12-14): the forms J01–J21 of the « Référentiel juridique, fiscal et comptable 2026 ».
export const LEGAL_FORMS = Array.from({ length: 21 }, (_, i) => `J${String(i + 1).padStart(2, '0')}`);
const FORMS_WITHOUT_TRADE_REGISTER = ['J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J20', 'J21'];
export const needsTradeRegister = (legalForm) => Boolean(legalForm) && !FORMS_WITHOUT_TRADE_REGISTER.includes(legalForm);

export const emptyIdentity = { companyCreated: null, companyName: '', legalForm: '', taxId: '', statisticalId: '', socialSecurityNumber: '', tradeRegister: '', profile: {} };

/** The fields still missing (same rule as the server). R45-B: and the activity profile of the account's `kind`. */
export function missingIdentityFields(identity, kind = null) {
  if (identity.companyCreated === null || identity.companyCreated === undefined) return ['companyCreated'];
  const required = identity.companyCreated ? ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber'] : [];
  if (identity.companyCreated && needsTradeRegister(identity.legalForm)) required.push('tradeRegister');
  return [...required.filter((key) => !String(identity[key] ?? '').trim()), ...missingProfileFields(identity.profile, kind, identity.companyCreated)];
}

/** What is sent: empty fields left out, nothing of the company when it is not created. */
export function identityBody(identity) {
  const profile = profileBody(identity.profile);
  if (!identity.companyCreated) return { companyCreated: false, profile };
  const body = { companyCreated: true, profile };
  for (const key of ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber', 'tradeRegister']) {
    const value = String(identity[key] ?? '').trim();
    if (value) body[key] = value;
  }
  return body;
}

/** The server's answer (null fields) turned back into the form's values. */
export const identityFromUser = (identity) =>
  identity
    ? Object.fromEntries(Object.entries({ ...emptyIdentity, ...identity }).map(([key, value]) => [key, key === 'profile' ? profileFromUser(value) : (value ?? (key === 'companyCreated' ? null : ''))]))
    : emptyIdentity;

// 2026-12-20 (the client): « le formulaire est trop gros, découpe-le en thèmes » and « il faut ajouter l'option juste
// pas d'entreprise ». The three answers to « votre entreprise est-elle créée ? », and the steps the form is cut into.
/** 'yes' (created), 'project' (not yet), 'none' (no company: the budget only), or null (not answered). */
export function companyChoice(identity) {
  if (identity.companyCreated === true) return 'yes';
  if (identity.companyCreated === false) return identity.profile?.noCompany === true ? 'none' : 'project';
  return null;
}

/** The identity once one of the three answers is chosen. */
export function withCompanyChoice(identity, choice) {
  const { noCompany: _drop, ...profile } = identity.profile ?? {};
  if (choice === 'none') return { ...identity, companyCreated: false, profile: { noCompany: true } };
  return { ...identity, companyCreated: choice === 'yes', profile };
}

const ACTIVITY_FIELDS = ['residence', 'wilaya', 'residenceCountry', 'activityNature', 'activityCode', 'startedAt'];
const FIGURES_FIELDS = ['annualRevenue', 'headcount', 'holderSocial', 'taxRegime', 'vatStatus', 'accountingRegime'];

/** The step of a missing field: 'company', 'activity', 'figures' or 'specific'. */
export function partOfField(key) {
  if (!key.startsWith('profile.')) return 'company';
  const field = key.slice('profile.'.length);
  if (ACTIVITY_FIELDS.includes(field)) return 'activity';
  if (FIGURES_FIELDS.includes(field)) return 'figures';
  return 'specific';
}

/** The element that shows a missing field (its control, or its group of choices). */
export function elementIdOfField(key, idPrefix = 'identity') {
  if (key === 'companyCreated') return `${idPrefix}-created`;
  if (!key.startsWith('profile.')) return `${idPrefix}-${key}`;
  return `${idPrefix}-profile-${key.slice('profile.'.length)}`;
}
