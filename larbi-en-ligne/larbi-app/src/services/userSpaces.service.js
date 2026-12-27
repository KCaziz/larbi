import { HttpError } from '../utils/httpError.js';
import { hasAccessLevel } from '../constants/roles.js';
import { INTERNATIONAL_SOLUTIONS, USER_SPACES, spaceOfPublic } from '../constants/userSpaces.js';
import { PUBLIC_OF_ACCOUNT_TYPE } from '../constants/finPublicModules.js';

// R22 (2026-11-29): the spaces an account has opened (constants/userSpaces.js).

const clean = (value) => {
  const list = Array.isArray(value) ? value : [];
  return USER_SPACES.filter((space) => list.includes(space));
};

/** The space an account type opens (unknown type → particulier). */
export async function spaceOfAccountType(db, slug) {
  const type = slug ? await db.accountType.findUnique({ where: { slug }, select: { space: true } }) : null;
  return USER_SPACES.includes(type?.space) ? type.space : 'particulier';
}

/**
 * The spaces of an account, in the fixed order. Not set yet (an account made
 * before R22 by a path the migration did not see): the space of its type.
 */
export async function spacesOf(db, user) {
  const list = clean(user?.spaces);
  if (list.length > 0) return list;
  return [await spaceOfAccountType(db, user?.accountType)];
}

// R60-69 (24/12, the client: « qu'un client ne puisse pas scaler depuis un compte non premium vers un espace premium »):
// what an account opened beyond its account type is remembered, so that without premium in force it never creates
// (or moves) an organisation there — an invitation it left, or a premium that ended, keeps no paid door open.
const grantedOf = (user) => (Array.isArray(user?.grantedSpaces) ? user.grantedSpaces : []);
async function grant(db, user, keys) {
  const next = [...new Set([...grantedOf(user), ...keys])];
  await db.user.update({ where: { id: user.id }, data: { grantedSpaces: next } });
  user.grantedSpaces = next;
}
/** True when creating (or moving) an organisation of this public needs the premium access this account lacks. */
export function needsPremium(user, publicKey) {
  if (hasAccessLevel(user?.accessLevel, 'premium')) return false;
  const granted = grantedOf(user);
  return granted.includes(spaceOfPublic(publicKey)) || granted.includes(publicKey);
}

/**
 * Opens another space. Reserved to premium accounts (the client, 2026-11-29),
 * except when `free` — accepting an invitation into an organisation opens its
 * space: the organisation invited the person, they did not choose a space.
 */
export async function openSpace(db, user, space, { free = false } = {}) {
  if (!USER_SPACES.includes(space)) throw new HttpError(400, 'Unknown space', { reason: 'unknownSpace' });
  const current = await spacesOf(db, user);
  if (current.includes(space)) return current;
  if (!free && !hasAccessLevel(user.accessLevel, 'premium')) {
    throw new HttpError(403, 'Opening another space is reserved to premium accounts', { reason: 'premiumRequired' });
  }
  const next = USER_SPACES.filter((key) => key === space || current.includes(key));
  await db.user.update({ where: { id: user.id }, data: { spaces: next } });
  user.spaces = next;
  await grant(db, user, [space]);
  return next;
}

// R27 (2026-12-02): the international solutions an account has opened. The
// international space closed: none. Not set yet (an account older than R27
// the migration did not see): every one, as it had before.
export async function solutionsOf(db, user, spaces = null) {
  const open = spaces ?? (await spacesOf(db, user));
  if (!open.includes('international')) return [];
  const list = Array.isArray(user?.solutions) ? INTERNATIONAL_SOLUTIONS.filter((key) => user.solutions.includes(key)) : null;
  return list && list.length > 0 ? list : [...INTERNATIONAL_SOLUTIONS];
}

/** The solutions a new account opens: the one of its type, in the international space. */
export const solutionsOfAccountType = (slug) => {
  const own = PUBLIC_OF_ACCOUNT_TYPE[slug];
  return INTERNATIONAL_SOLUTIONS.includes(own) ? [own] : undefined;
};

/** What an account reaches: the space of a public and, in the international one, its solution. */
export const reachesPublic = (spaces, solutions, publicKey) => {
  const space = spaceOfPublic(publicKey);
  return spaces.includes(space) && (space !== 'international' || solutions.includes(publicKey));
};

/**
 * Opens an international solution: premium only (like another space), except
 * when `free` (an invitation into an organisation of that solution). Opens
 * the international space with it when needed.
 */
export async function openSolution(db, user, publicKey, { free = false } = {}) {
  if (!INTERNATIONAL_SOLUTIONS.includes(publicKey)) throw new HttpError(400, 'Unknown solution', { reason: 'unknownSolution' });
  const spaces = await spacesOf(db, user);
  const had = spaces.includes('international');
  const current = had ? await solutionsOf(db, user, spaces) : [];
  if (current.includes(publicKey)) return current;
  if (!free && !hasAccessLevel(user.accessLevel, 'premium')) {
    throw new HttpError(403, 'Opening another solution is reserved to premium accounts', { reason: 'premiumRequired' });
  }
  if (!had) await openSpace(db, user, 'international', { free: true });
  const next = INTERNATIONAL_SOLUTIONS.filter((key) => key === publicKey || current.includes(key));
  await db.user.update({ where: { id: user.id }, data: { solutions: next } });
  user.solutions = next;
  await grant(db, user, [publicKey]);
  return next;
}
