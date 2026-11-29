import { HttpError } from '../utils/httpError.js';
import { hasAccessLevel } from '../constants/roles.js';
import { USER_SPACES } from '../constants/userSpaces.js';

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
  return next;
}
