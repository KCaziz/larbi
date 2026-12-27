import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { consumeTotp, newSecret, otpauthUri } from '../utils/totp.js';
import { SESSION_COOKIE, clearSessionCookie, setSessionCookie, verifySession } from '../services/token.service.js';
import { createSession, hasOpenSession, revokeOtherSessions, revokeSession } from '../services/session.service.js';
import { isSubscriber } from '../services/subscription.service.js';
import { requestReset, resetPassword } from '../services/passwordReset.service.js';
import { isSelectableAccountType } from '../services/accountTypes.service.js';
import { PUBLIC_OF_ACCOUNT_TYPE } from '../constants/finPublicModules.js';
import { profileKindOf } from '../constants/activityProfile.js';
import { openSecret, sealSecret } from '../utils/secretBox.js';
import { recordSecurity, secured } from '../services/securityLog.service.js';
import { ensureOwnFirm, fullName, identityOf, needsProIdentity, saveProIdentity, assertIdentity } from '../services/userIdentity.service.js';
import { openSolution, openSpace, solutionsOf, solutionsOfAccountType, spaceOfAccountType, spacesOf } from '../services/userSpaces.service.js';
import { applyTrial, trialEndForNewAccount } from '../services/premiumTrial.service.js';

const BCRYPT_COST = 12;
// Compared against when the email is unknown so login timing does not reveal
// whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', BCRYPT_COST);

// Explicit allow-list: never return passwordHash.
export function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    accountType: user.accountType,
    accessLevel: user.accessLevel,
    role: user.role,
    // 27/12: why the account is premium ('paid', 'trial' or null) and, during a trial, its end.
    premiumSource: user.premiumSource ?? (user.accessLevel === 'premium' ? 'paid' : null),
    trialEndsAt: user.premiumSource === 'trial' ? user.trialEndsAt : null,
  };
}

// R22: with the spaces the account has opened (particulier, professionnel,
// international), so the interface knows where to go after signing in.
// R27: and, inside the international space, the solutions it has opened.
const publicUser = async (user) => {
  const spaces = await spacesOf(prisma, user);
  // 2026-12-12: the identity given, and what is still missing before entering.
  return { ...toPublicUser(user), mfa: Boolean(user.mfaEnabledAt), spaces, solutions: await solutionsOf(prisma, user, spaces), ...(await identityOf(prisma, user, spaces)) };
};

export async function register(req, res, next) {
  try {
    const { firstName, lastName, identity, email, password, accountType } = req.body;
    if (!(await isSelectableAccountType(accountType))) throw new HttpError(400, 'Unknown account type');
    const space = await spaceOfAccountType(prisma, accountType);
    // 2026-12-12: a professional account gives its identity at registration,
    // complete for its situation; a personal account gives none.
    const pro = needsProIdentity([space]);
    if (pro && !identity) throw new HttpError(422, 'The professional identity is required', { reason: 'identityIncomplete', fields: ['companyCreated'] });
    // R45-B: the activity profile asks what the account's public needs.
    const kind = profileKindOf(accountType, [space]);
    if (pro) assertIdentity(identity, kind);
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const name = fullName(firstName, lastName);

    let user;
    try {
      // role / accessLevel are deliberately NOT taken from the request.
      // R22: the account type says which space opens (Particuliers,
      // Professionnels, Diaspora & commerce international, and since
      // 2026-12-12 the accounting firms' space).
      user = await prisma.$transaction(async (tx) => {
        // 27/12: the free trial the administrator set (0 days = none).
        const trialEndsAt = await trialEndForNewAccount(tx);
        const created = applyTrial(await tx.user.create({ data: { name, firstName, lastName, email, passwordHash, accountType, spaces: [space], solutions: solutionsOfAccountType(accountType), trialEndsAt } }));
        if (pro) await saveProIdentity(tx, created.id, identity, kind);
        // An accountant's firm is created with the account, the account its manager.
        if (space === 'cabinet') await ensureOwnFirm(tx, created, (identity.companyCreated && identity.companyName) || `Cabinet ${name}`);
        return created;
      });
    } catch (err) {
      if (err.code === 'P2002') throw new HttpError(409, 'Email already registered');
      throw err;
    }

    setSessionCookie(res, user.id, await createSession(prisma, user.id, req));
    res.status(201).json({ user: await publicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = applyTrial(await prisma.user.findUnique({ where: { email } }));
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Invalid email or password');
    // Checked after the password (never before): a wrong password must never
    // reveal that the account exists and is merely suspended.
    if (user.status === 'suspended') throw new HttpError(403, 'Account suspended');
    // complement 3: with two-factor sign-in on, the code of the authenticator app comes with the password (asked
    // only once the password is right, so it reveals nothing to someone without it).
    if (user.mfaEnabledAt) {
      if (!req.body.code) throw new HttpError(401, 'A one-time code is required', { reason: 'mfaRequired' });
      if (!(await consumeTotp(prisma, user.id, openSecret(user.mfaSecret), req.body.code))) throw new HttpError(401, 'Invalid one-time code', { reason: 'mfaInvalid' });
    }
    // P10-06: without a subscription, one screen at a time — the new sign-in
    // is refused while another screen is open (after the password, like the
    // suspension: it must not reveal anything to someone without it).
    // Signing in again on the SAME screen (its own session cookie comes with
    // the request) replaces that session: one's own screen never blocks itself.
    const previous = req.cookies?.[SESSION_COOKIE];
    if (previous) {
      try {
        const payload = verifySession(previous);
        if (payload.sub === user.id && payload.jti) await revokeSession(prisma, user.id, payload.jti);
      } catch {
        /* an expired or invalid token: nothing to replace */
      }
    }
    if (!isSubscriber(user) && (await hasOpenSession(prisma, user.id))) {
      throw new HttpError(409, 'Another screen is open', { reason: 'oneScreen' });
    }

    setSessionCookie(res, user.id, await createSession(prisma, user.id, req));
    await recordSecurity(prisma, user.id, 'login').catch(() => null);
    res.json({ user: await publicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const { name, firstName, lastName, email, accountType, currentPassword } = req.body;
    if (accountType !== undefined && !(await isSelectableAccountType(accountType))) {
      throw new HttpError(400, 'Unknown account type');
    }
    // R27 (2026-12-02, decided with the client): the account type names the
    // space; changing it never opens another space nor another international
    // solution. Those open from « Mes espaces » (Premium).
    if (accountType !== undefined && accountType !== req.user.accountType) {
      const spaces = await spacesOf(prisma, req.user);
      const space = await spaceOfAccountType(prisma, accountType);
      const solution = solutionsOfAccountType(accountType)?.[0] ?? null;
      if (!spaces.includes(space) || (solution && !(await solutionsOf(prisma, req.user, spaces)).includes(solution))) {
        throw new HttpError(403, 'This account type belongs to a space that is not open', { reason: 'typeOtherSpace', space });
      }
      // R29 (2026-12-03): each public is a window of its own. Changing the
      // type never creates one: only the type of a window the person already
      // works in (an organisation of that public) can be chosen.
      const publicKey = PUBLIC_OF_ACCOUNT_TYPE[accountType] ?? null;
      if (publicKey && !solutionsOfAccountType(accountType)?.length) {
        const member = await prisma.finOrganizationMember.findFirst({ where: { userId: req.user.id, status: 'active', business: { publicKey, archivedAt: null, deletedAt: null } }, select: { id: true } });
        if (!member) throw new HttpError(403, 'No window of this public yet', { reason: 'typeOtherSpace', space });
      }
    }
    // Changing the e-mail (the login) needs the password: a stolen open session
    // must not be enough to take the account over.
    if (email !== undefined && email !== req.user.email) {
      const ok = await bcrypt.compare(currentPassword, req.user.passwordHash);
      if (!ok) throw new HttpError(403, 'Wrong password');
    }
    const data = {};
    if (name !== undefined) data.name = name;
    // 2026-12-12: first and last name; the name shown follows them.
    if (firstName !== undefined) data.firstName = firstName;
    if (lastName !== undefined) data.lastName = lastName;
    const first = firstName ?? req.user.firstName;
    const last = lastName ?? req.user.lastName;
    if ((firstName !== undefined || lastName !== undefined) && first && last) data.name = fullName(first, last);
    if (email !== undefined) data.email = email;
    if (accountType !== undefined) data.accountType = accountType;

    let user;
    try {
      // Scoped to req.user.id: a user can only ever modify their own account.
      user = await prisma.user.update({ where: { id: req.user.id }, data });
    } catch (err) {
      if (err.code === 'P2002') throw new HttpError(409, 'Email already registered');
      throw err;
    }
    // The OLD address is told: it is the one a thief of the account would not read.
    if (email !== undefined && email !== req.user.email) await secured(prisma, user, 'emailChanged', { to: req.user.email });
    res.json({ user: await publicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!(await bcrypt.compare(currentPassword, req.user.passwordHash))) throw new HttpError(403, 'Wrong password');
    const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } });
    // A changed password ends every OTHER session (P8-20): whoever knew the
    // old one, or held a stolen session, is signed out; this device stays.
    await revokeOtherSessions(prisma, req.user.id, req.sessionId ?? null);
    await secured(prisma, req.user, 'passwordChanged');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// R36 — « mot de passe oublié »: always the same answer whether the address has an account or not.
export async function forgotPassword(req, res, next) {
  try {
    const { available } = await requestReset(prisma, req.body.email, req.body.locale);
    if (!available) throw new HttpError(503, 'E-mails are not available yet', { reason: 'mail_unavailable' });
    res.status(202).json({ ok: true });
  } catch (err) {
    next(err);
  }
}

export async function postResetPassword(req, res, next) {
  try {
    if (!(await resetPassword(prisma, req.body.token, req.body.password, BCRYPT_COST))) throw new HttpError(400, 'Invalid or expired link', { reason: 'invalid_link' });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

export async function logout(req, res, next) {
  try {
    // Signing out ends THIS session for good, not only the cookie.
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) {
      try {
        const payload = verifySession(token);
        if (payload.jti) await revokeSession(prisma, payload.sub, payload.jti);
      } catch {
        /* an expired or invalid token: there is nothing to revoke */
      }
    }
    clearSessionCookie(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

export async function me(req, res, next) {
  try {
    res.json({ user: await publicUser(req.user) });
  } catch (err) {
    next(err);
  }
}

// R22: opening another space (Particuliers, Professionnels, Diaspora &
// commerce international) — reserved to premium accounts (the client,
// 2026-11-29). Each space keeps its own data: nothing is copied over.
export async function postSpace(req, res, next) {
  try {
    // R27: the international space opens one solution at a time.
    if (req.body.solution) await openSolution(prisma, req.user, req.body.solution);
    else if (req.body.space === 'international') throw new HttpError(422, 'Choose the solution to open', { reason: 'solutionRequired' });
    else if (req.body.space === 'cabinet') {
      // 2026-12-26 (the client: « ajoute-le aux espaces sélectionnables, avec la diaspora, la PME, la PMI ») — the
      // accounting firm's space opens like the others (premium), and with it the account's own firm, its manager,
      // as at sign-up with an account « Comptable / expert-comptable ». Already in a firm: no second one.
      const had = (await spacesOf(prisma, req.user)).includes('cabinet');
      await prisma.$transaction(async (tx) => {
        await openSpace(tx, req.user, 'cabinet');
        if (!had) await ensureOwnFirm(tx, req.user, `Cabinet ${req.user.name ?? ''}`.trim());
      });
    } else await openSpace(prisma, req.user, req.body.space);
    res.status(201).json({ user: await publicUser(req.user) });
  } catch (err) {
    next(err);
  }
}

// 2026-12-12: an account made before the identity was asked completes it —
// first and last name always, the professional identity when one of its
// spaces asks for it.
export async function putIdentity(req, res, next) {
  try {
    const { firstName, lastName, identity } = req.body;
    const spaces = await spacesOf(prisma, req.user);
    const pro = needsProIdentity(spaces);
    if (pro && !identity) throw new HttpError(422, 'The professional identity is required', { reason: 'identityIncomplete', fields: ['companyCreated'] });
    const kind = profileKindOf(req.user.accountType, spaces);
    if (pro) assertIdentity(identity, kind);
    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id: req.user.id }, data: { firstName, lastName, name: fullName(firstName, lastName) } });
      if (pro) await saveProIdentity(tx, req.user.id, identity, kind);
      return updated;
    });
    res.json({ user: await publicUser(user) });
  } catch (err) {
    next(err);
  }
}

// ---- complement 3: two-factor sign-in --------------------------------------------------------

/** A new secret, kept pending until the first code proves the app reads it. */
export async function postMfaSetup(req, res, next) {
  try {
    if (req.user.mfaEnabledAt) throw new HttpError(409, 'Two-factor sign-in is already on', { reason: 'mfaAlreadyOn' });
    const secret = newSecret();
    await prisma.user.update({ where: { id: req.user.id }, data: { mfaPendingSecret: sealSecret(secret) } });
    res.json({ secret, uri: otpauthUri(secret, req.user.email) });
  } catch (err) {
    next(err);
  }
}

export async function postMfaEnable(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user.mfaPendingSecret || !(await consumeTotp(prisma, user.id, openSecret(user.mfaPendingSecret), req.body.code))) throw new HttpError(422, 'Invalid one-time code', { reason: 'mfaInvalid' });
    await prisma.user.update({ where: { id: user.id }, data: { mfaSecret: sealSecret(openSecret(user.mfaPendingSecret)), mfaPendingSecret: null, mfaEnabledAt: new Date() } });
    await secured(prisma, user, 'mfaEnabled');
    res.json({ mfa: true });
  } catch (err) {
    next(err);
  }
}

/** Turning it off asks for the password and a current code; refused while a firm of the person requires it. */
export async function postMfaDisable(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.id } });
    if (!user.mfaEnabledAt) throw new HttpError(409, 'Two-factor sign-in is off', { reason: 'mfaOff' });
    if (!(await bcrypt.compare(req.body.password, user.passwordHash))) throw new HttpError(422, 'Wrong password', { reason: 'wrongPassword' });
    if (!(await consumeTotp(prisma, user.id, openSecret(user.mfaSecret), req.body.code))) throw new HttpError(422, 'Invalid one-time code', { reason: 'mfaInvalid' });
    const required = await prisma.finPartnerSpaceMember.count({ where: { userId: user.id, space: { active: true, requireMfa: true } } });
    if (required > 0) throw new HttpError(409, 'A firm you belong to requires it', { reason: 'mfaRequiredByFirm' });
    await prisma.user.update({ where: { id: user.id }, data: { mfaSecret: null, mfaPendingSecret: null, mfaEnabledAt: null, mfaLastStep: null } });
    await secured(prisma, user, 'mfaDisabled');
    res.json({ mfa: false });
  } catch (err) {
    next(err);
  }
}
