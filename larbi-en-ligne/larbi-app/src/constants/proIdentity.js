// 2026-12-12 (the client): « avant d'accéder à l'espace dédié l'utilisateur doit
// renseigner son nom, prénom, sa société si elle est créée, son NIF, son NIS,
// assurance sociale, numéro du registre de commerce, le statut juridique de la
// société — des informations à intégrer au préalable lors de la création du
// compte ». Decided with the user the same day:
//   - first and last name: every account;
//   - the rest: professional accounts only (professional, international and
//     accounting-firm spaces), « selon la situation »: a company not created
//     yet gives nothing more; a created one gives its name, legal form, NIF,
//     NIS and social security number, and its trade register unless its form
//     has none (auto-entrepreneur, artisan, liberal profession…).

import { missingProfile } from './activityProfile.js';

// The spaces whose accounts give their professional identity.
export const PRO_IDENTITY_SPACES = ['professionnel', 'international', 'cabinet'];

// The legal forms of the client's « Référentiel juridique, fiscal et comptable 2026 » (R45-0, 2026-12-14: J01–J21;
// the workbook's J01–J22 of 0.7.0 were converted by the migration 20261230120000_referentiel_renumbering).
export const LEGAL_FORMS = ['J01', 'J02', 'J03', 'J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10', 'J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J18', 'J19', 'J20', 'J21'];

// The forms registered without a trade register, per each form's checklist: joint venture (no own registration),
// auto-entrepreneur (carte ANAE), artisan (carte artisan or registration of the structure), liberal profession
// (order, approval), professional civil company, association, cooperative, liaison office (approval), EPE/EPIC
// (« immatriculer si requis »).
export const FORMS_WITHOUT_TRADE_REGISTER = ['J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J20', 'J21'];

export const needsTradeRegister = (legalForm) => Boolean(legalForm) && !FORMS_WITHOUT_TRADE_REGISTER.includes(legalForm);

/**
 * The fields still missing for an identity to be complete (empty: complete). R45-B: and its activity profile
 * (activityProfile.js), whose questions depend on the account's public (`kind`).
 */
export function missingIdentity(identity, kind = null) {
  if (!identity) return ['companyCreated'];
  const required = identity.companyCreated ? ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber'] : [];
  if (identity.companyCreated && needsTradeRegister(identity.legalForm)) required.push('tradeRegister');
  return [...required.filter((key) => !identity[key]), ...missingProfile(identity.profile, kind, identity.companyCreated)];
}

// The FinBusiness « legalForm » closest to a form of the référentiel, to prefill
// the organisation created afterwards (its own list is the professionals' one).
export const BUSINESS_FORM_OF = { J12: 'auto_entrepreneur', J14: 'profession_liberale' };
