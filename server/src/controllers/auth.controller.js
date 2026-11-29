import bcrypt from 'bcryptjs';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { SESSION_COOKIE, clearSessionCookie, setSessionCookie, verifySession } from '../services/token.service.js';
import { createSession, hasOpenSession, revokeOtherSessions, revokeSession } from '../services/session.service.js';
import { isSubscriber } from '../services/subscription.service.js';
import { isSelectableAccountType } from '../services/accountTypes.service.js';
import { openSpace, spaceOfAccountType, spacesOf } from '../services/userSpaces.service.js';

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
    accountType: user.accountType,
    accessLevel: user.accessLevel,
    role: user.role,
  };
}

// R22: with the spaces the account has opened (particulier, professionnel,
// international), so the interface knows where to go after signing in.
const publicUser = async (user) => ({ ...toPublicUser(user), spaces: await spacesOf(prisma, user) });

export async function register(req, res, next) {
  try {
    const { name, email, password, accountType } = req.body;
    if (!(await isSelectableAccountType(accountType))) throw new HttpError(400, 'Unknown account type');
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    let user;
    try {
      // role / accessLevel are deliberately NOT taken from the request.
      // R22: the account type says which space opens (Particuliers,
      // Professionnels, Diaspora & commerce international).
      user = await prisma.user.create({ data: { name, email, passwordHash, accountType, spaces: [await spaceOfAccountType(prisma, accountType)] } });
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
    const user = await prisma.user.findUnique({ where: { email } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'Invalid email or password');
    // Checked after the password (never before): a wrong password must never
    // reveal that the account exists and is merely suspended.
    if (user.status === 'suspended') throw new HttpError(403, 'Account suspended');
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
    res.json({ user: await publicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const { name, email, accountType, currentPassword } = req.body;
    if (accountType !== undefined && !(await isSelectableAccountType(accountType))) {
      throw new HttpError(400, 'Unknown account type');
    }
    // Changing the e-mail (the login) needs the password: a stolen open session
    // must not be enough to take the account over.
    if (email !== undefined && email !== req.user.email) {
      const ok = await bcrypt.compare(currentPassword, req.user.passwordHash);
      if (!ok) throw new HttpError(403, 'Wrong password');
    }
    const data = {};
    if (name !== undefined) data.name = name;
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
    await openSpace(prisma, req.user, req.body.space);
    res.status(201).json({ user: await publicUser(req.user) });
  } catch (err) {
    next(err);
  }
}
