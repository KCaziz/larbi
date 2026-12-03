import { useEffect, useState } from 'react';
import { api } from './api.js';
import { PUBLIC_OF_ACCOUNT_TYPE, INTERNATIONAL_SOLUTIONS, userSolutions, userSpaces } from '../config/spaces.js';

// Account categories are admin-managed content (P3-15), like a formation category
// or a blog tag: the label IS the text to show, in whichever single language the
// admin wrote it in — there is no translation key to look up.
export function accountTypeLabel(type) {
  return typeof type === 'string' ? type : (type.label ?? type.value);
}

// Loads the allowed account types from GET /api/account-types.
// status: 'loading' | 'ready' | 'error'
export function useAccountTypes() {
  const [state, setState] = useState({ status: 'loading', types: [] });

  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/account-types', { signal: controller.signal })
      .then((data) => setState({ status: 'ready', types: data }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState({ status: 'error', types: [] });
      });
    return () => controller.abort();
  }, []);

  return state;
}

// R27 (2026-12-02): an account type the account may switch to: one of a space
// it has opened (and, in the international space, of a solution it has
// opened). The others open from « Mes espaces » (Premium); its own type stays.
// R29 (2026-12-03): and, for a business type, only one whose window already
// exists — an organisation of that public (`organisations`, from
// /fin/entreprise/organisations): changing the type never creates a window.
export function typeReached(user, type, organisations = []) {
  if (type.value === user?.accountType) return true;
  if (!userSpaces(user).includes(type.space ?? 'particulier')) return false;
  const solution = PUBLIC_OF_ACCOUNT_TYPE[type.value];
  if (INTERNATIONAL_SOLUTIONS.includes(solution)) return userSolutions(user).includes(solution);
  return !solution || organisations.some((org) => org.publicKey === solution);
}
