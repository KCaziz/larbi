import { useEffect, useState } from 'react';

// P13-05, lot A (2026-11-23): the organisation the person is working in, when
// they belong to several (the client's référentiel). Kept in this browser and
// sent with every request of the business space (header `X-Organisation`, see
// lib/api.js); the server checks membership, role and mandate each time, so
// this choice is a preference, never a right.
const BASE_KEY = 'fincludia.organisation';
const EVENT = 'fincludia:organisation';
// R22: one choice per business space (the same key as lib/api.js reads).
// R42 (2026-12-09): and one for the project space, which works on the organisations of every space.
const keyOf = () => {
  const where = typeof window !== 'undefined' ? window.location.pathname : '';
  if (/^\/international(\/|$)/.test(where)) return `${BASE_KEY}.international`;
  if (/^\/projets(\/|$)/.test(where)) return `${BASE_KEY}.projets`;
  return BASE_KEY;
};

export function currentOrganisation() {
  try {
    const key = keyOf();
    // R42: the project space, never chosen yet, opens on the organisation of the business space.
    return window.localStorage.getItem(key) || (key === `${BASE_KEY}.projets` ? window.localStorage.getItem(BASE_KEY) : null) || null;
  } catch {
    return null;
  }
}

/** R42 (2026-12-09): the project space opened from a business space works on that space's organisation. */
export function openProjectsOf(id) {
  if (!id) return;
  try {
    window.localStorage.setItem(`${BASE_KEY}.projets`, id);
  } catch {
    // Private browsing: the project space opens on its own choice.
  }
}

export function setOrganisation(id) {
  try {
    if (id) window.localStorage.setItem(keyOf(), id);
    else window.localStorage.removeItem(keyOf());
  } catch {
    // Private browsing: the choice lasts as long as the page.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: id || null }));
}

export function useOrganisation() {
  const [id, setId] = useState(currentOrganisation);
  useEffect(() => {
    const update = (event) => setId(event.detail ?? currentOrganisation());
    window.addEventListener(EVENT, update);
    return () => window.removeEventListener(EVENT, update);
  }, []);
  return [id, setOrganisation];
}

// R29 (2026-12-03): the PUBLIC window the person is in, per business space
// (« PUB-06 »..., « aucun » for an organisation created before the publics):
// sent as `X-Public`, so the server never answers for another window's
// organisation (lib/api.js, finOrganization.service.js).
const PUBLIC_BASE = 'fincludia.public';
const PUBLIC_EVENT = 'fincludia:public';
const publicKeyOf = () => (typeof window !== 'undefined' && /^\/international(\/|$)/.test(window.location.pathname) ? `${PUBLIC_BASE}.international` : PUBLIC_BASE);

export function currentPublic() {
  try {
    return window.localStorage.getItem(publicKeyOf()) || null;
  } catch {
    return null;
  }
}

export function setPublicWindow(key) {
  if ((key || null) === currentPublic()) return;
  try {
    if (key) window.localStorage.setItem(publicKeyOf(), key);
    else window.localStorage.removeItem(publicKeyOf());
  } catch {
    // Private browsing: the choice lasts as long as the page.
  }
  window.dispatchEvent(new CustomEvent(PUBLIC_EVENT, { detail: key || null }));
}

export function usePublicWindow() {
  const [key, setKey] = useState(currentPublic);
  useEffect(() => {
    const update = () => setKey(currentPublic());
    window.addEventListener(PUBLIC_EVENT, update);
    window.addEventListener('popstate', update);
    return () => {
      window.removeEventListener(PUBLIC_EVENT, update);
      window.removeEventListener('popstate', update);
    };
  }, []);
  return [key, setPublicWindow];
}

// A key for one creation (Idempotency-Key): the same form sent twice — a
// double click, a network that retried — is created once.
export const newIdempotencyKey = () => (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
