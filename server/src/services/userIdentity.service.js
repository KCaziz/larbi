import { HttpError } from '../utils/httpError.js';
import { PRO_IDENTITY_SPACES, missingIdentity } from '../constants/proIdentity.js';
import { cleanProfile, profileKindOf } from '../constants/activityProfile.js';

// 2026-12-12 (the client): first and last name for every account; the
// professional identity for the accounts of a professional space, before that
// space opens (constants/proIdentity.js). And the accounting firms' space: an
// account registered as « Comptable / expert-comptable » gets its firm at once,
// and is its manager — no administrator needed.

export const fullName = (firstName, lastName) => `${firstName.trim()} ${lastName.trim()}`.slice(0, 100);
export const needsProIdentity = (spaces) => spaces.some((space) => PRO_IDENTITY_SPACES.includes(space));

const IDENTITY_FIELDS = ['companyName', 'legalForm', 'taxId', 'statisticalId', 'socialSecurityNumber', 'tradeRegister'];

/** What is stored: a company not created keeps none of the company fields; the profile, its kind's fields only. */
function cleaned(identity, kind) {
  const row = { companyCreated: identity.companyCreated };
  for (const key of IDENTITY_FIELDS) row[key] = identity.companyCreated ? (identity[key] || null) : null;
  row.profile = cleanProfile(identity.profile, kind);
  return row;
}

/** Refuses an identity that misses what its situation requires, naming the fields. */
export function assertIdentity(identity, kind = null) {
  const missing = missingIdentity(identity, kind);
  if (missing.length > 0) throw new HttpError(422, 'The professional identity is incomplete', { reason: 'identityIncomplete', fields: missing });
  return cleaned(identity, kind);
}

export async function saveProIdentity(db, userId, identity, kind = null) {
  const data = assertIdentity(identity, kind);
  return db.userProIdentity.upsert({ where: { userId }, update: data, create: { userId, ...data } });
}

/** What the interface needs: the identity given, and what is still missing before entering. */
export async function identityOf(db, user, spaces) {
  const missing = [];
  if (!user.firstName) missing.push('firstName');
  if (!user.lastName) missing.push('lastName');
  const required = needsProIdentity(spaces);
  let identity = null;
  if (required) {
    identity = user.proIdentity !== undefined ? user.proIdentity : await db.userProIdentity.findUnique({ where: { userId: user.id } });
    missing.push(...missingIdentity(identity, profileKindOf(user.accountType, spaces)));
  }
  return {
    proIdentityRequired: required,
    // R45-B: which questions of the activity profile the account answers (its public, the firm, or the common ones).
    profileKind: required ? profileKindOf(user.accountType, spaces) : null,
    identity: identity && Object.fromEntries(['companyCreated', ...IDENTITY_FIELDS, 'profile'].map((key) => [key, identity[key] ?? null])),
    identityMissing: missing,
  };
}

/** The firm of an account registered as an accountant: created once, the account its manager. */
export async function ensureOwnFirm(db, user, name) {
  const existing = await db.finPartnerSpaceMember.findFirst({ where: { userId: user.id, space: { kind: 'accounting' } }, select: { spaceId: true } });
  if (existing) return existing.spaceId;
  const space = await db.finPartnerSpace.create({ data: { name: name.slice(0, 160), kind: 'accounting' } });
  await db.finPartnerSpaceMember.create({ data: { spaceId: space.id, userId: user.id, role: 'manager' } });
  return space.id;
}
