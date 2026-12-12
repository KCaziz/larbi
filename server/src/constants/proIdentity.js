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

// The spaces whose accounts give their professional identity.
export const PRO_IDENTITY_SPACES = ['professionnel', 'international', 'cabinet'];

// The legal forms of the client's « Référentiel Algérie 2026 », tab Formes.
export const LEGAL_FORMS = ['J01', 'J02', 'J03', 'J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10', 'J11', 'J12', 'J13', 'J14', 'J15', 'J16', 'J17', 'J18', 'J19', 'J20', 'J21', 'J22'];

// The forms registered without a trade register, per the same tab's « Création
// et contrôle »: AE (carte ANAE), artisan (carte artisan), liberal profession
// (ordre, agrément), SEP (no legal personality), professional civil company,
// association, cooperative, liaison office, EPIC (« RC si requis »).
export const FORMS_WITHOUT_TRADE_REGISTER = ['J02', 'J03', 'J04', 'J14', 'J15', 'J16', 'J17', 'J20', 'J22'];

export const needsTradeRegister = (legalForm) => Boolean(legalForm) && !FORMS_WITHOUT_TRADE_REGISTER.includes(legalForm);

/** The fields still missing for an identity to be complete (empty: complete). */
export function missingIdentity(identity) {
  if (!identity) return ['companyCreated'];
  if (!identity.companyCreated) return [];
  const required = ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber'];
  if (needsTradeRegister(identity.legalForm)) required.push('tradeRegister');
  return required.filter((key) => !identity[key]);
}

// The FinBusiness « legalForm » closest to a form of the référentiel, to prefill
// the organisation created afterwards (its own list is the professionals' one).
export const BUSINESS_FORM_OF = { J02: 'auto_entrepreneur', J04: 'profession_liberale' };
