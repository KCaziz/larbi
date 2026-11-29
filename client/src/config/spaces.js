import { Briefcase, Globe2, UserRound } from 'lucide-react';

// R22 (2026-11-29): the three spaces of FINCLUDIA, closed to one another
// (test.txt). Each has its own window and its own menu; the server refuses the
// routes of a space the account has not opened (middleware/spaces.js).
export const SPACES = [
  { key: 'particulier', home: '/app', icon: UserRound },
  { key: 'professionnel', home: '/pro', icon: Briefcase },
  { key: 'international', home: '/international', icon: Globe2 },
];
export const BUSINESS_SPACES = ['professionnel', 'international'];
export const spaceByKey = (key) => SPACES.find((space) => space.key === key) ?? SPACES[0];

/** The spaces an account has opened (the server always says; « particulier » by default). */
export const userSpaces = (user) => (Array.isArray(user?.spaces) && user.spaces.length > 0 ? user.spaces : ['particulier']);

// The pages of /app every space shares: learning, notifications, the account
// itself. Everything else under /app is the personal budget management.
const COMMON_APP_PAGES = [
  /^\/app\/(formation|apprendre)(\/|$)/,
  /^\/app\/(progression|certificats|notifications|mes-cohortes|partenaire)\/?$/,
  /^\/app\/parametres\/?$/,
  /^\/app\/parametres\/(profil|fincludia|confiance|formations|paiements|premium)\/?$/,
];
export const isCommonAppPage = (pathname) => COMMON_APP_PAGES.some((pattern) => pattern.test(pathname));

/** The space a page belongs to, or null for a page every space shares. */
export function spaceOfPath(pathname) {
  if (/^\/pro(\/|$)/.test(pathname)) return 'professionnel';
  if (/^\/international(\/|$)/.test(pathname)) return 'international';
  if (isCommonAppPage(pathname)) return null;
  if (/^\/(app|partage)(\/|$)/.test(pathname)) return 'particulier';
  return null;
}

// The last space the person worked in, on this browser: a shared page
// (learning, notifications...) keeps that space's menu around it.
const KEY = 'fincludia.space';
export function rememberedSpace(user) {
  const spaces = userSpaces(user);
  try {
    const kept = window.localStorage.getItem(KEY);
    if (spaces.includes(kept)) return kept;
  } catch {
    /* private window */
  }
  return spaces[0];
}
export function rememberSpace(key) {
  try {
    window.localStorage.setItem(KEY, key);
  } catch {
    /* private window: the choice lasts as long as the page */
  }
}

/** Where an account goes after signing in: its space, or the choice when it has several. */
export function homeAfterSignIn(user) {
  const spaces = userSpaces(user);
  return spaces.length > 1 ? '/mes-espaces' : spaceByKey(spaces[0]).home;
}
