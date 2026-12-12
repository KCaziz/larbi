// 2026-12-12 (the client): the professional identity's rules, as the server's
// (constants/proIdentity.js) — shared by the registration, the completion page
// and the fields themselves.

export const PRO_IDENTITY_SPACES = ['professionnel', 'international', 'cabinet'];
export const LEGAL_FORMS = Array.from({ length: 22 }, (_, i) => `J${String(i + 1).padStart(2, '0')}`);
const FORMS_WITHOUT_TRADE_REGISTER = ['J02', 'J03', 'J04', 'J14', 'J15', 'J16', 'J17', 'J20', 'J22'];
export const needsTradeRegister = (legalForm) => Boolean(legalForm) && !FORMS_WITHOUT_TRADE_REGISTER.includes(legalForm);

export const emptyIdentity = { companyCreated: null, companyName: '', legalForm: '', taxId: '', statisticalId: '', socialSecurityNumber: '', tradeRegister: '' };

/** The fields still missing (same rule as the server). */
export function missingIdentityFields(identity) {
  if (identity.companyCreated === null || identity.companyCreated === undefined) return ['companyCreated'];
  if (!identity.companyCreated) return [];
  const required = ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber'];
  if (needsTradeRegister(identity.legalForm)) required.push('tradeRegister');
  return required.filter((key) => !String(identity[key] ?? '').trim());
}

/** What is sent: empty fields left out, nothing of the company when it is not created. */
export function identityBody(identity) {
  if (!identity.companyCreated) return { companyCreated: false };
  const body = { companyCreated: true };
  for (const key of ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber', 'tradeRegister']) {
    const value = String(identity[key] ?? '').trim();
    if (value) body[key] = value;
  }
  return body;
}

/** The server's answer (null fields) turned back into the form's values. */
export const identityFromUser = (identity) => (identity ? Object.fromEntries(Object.entries({ ...emptyIdentity, ...identity }).map(([key, value]) => [key, value ?? (key === 'companyCreated' ? null : '')])) : emptyIdentity);
