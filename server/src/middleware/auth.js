import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { SESSION_COOKIE, verifySession } from '../services/token.service.js';
import { hasAccessLevel } from '../constants/roles.js';
import { isAdultAgeRange } from '../constants/finPublics.js';
import { checkSession } from '../services/session.service.js';
import { applyTrial } from '../services/premiumTrial.service.js';

// Loads the user from the DB on every request (not from token claims), so a
// role/level change or account deletion takes effect immediately.
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[SESSION_COOKIE];
    if (!token) throw new HttpError(401, 'Authentication required');
    // Already checked for THIS request with THIS token (2026-11-17): some thirty
    // routers are mounted on /fin, each with `router.use(requireAuth)`, and a
    // request walks through them until one answers — the account and the
    // session were read up to sixty times for a single call (230 ms for an
    // unread count). Once per request is enough: nothing can change between
    // two routers of the same request.
    if (req.user && req.authenticatedToken === token) return next();

    let payload;
    try {
      payload = verifySession(token);
    } catch {
      throw new HttpError(401, 'Invalid or expired session');
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    // A suspended account (P3-16) is treated exactly like a deleted one: the
    // session dies at once, on every route, without revealing why.
    if (!user || user.status === 'suspended') throw new HttpError(401, 'Invalid or expired session');
    // A session ended from the « appareils connectés » list dies at once
    // (P8-20). A token with no session id predates it and stays valid.
    if (payload.jti) {
      if (!(await checkSession(prisma, payload.jti, user.id))) throw new HttpError(401, 'Invalid or expired session');
      req.sessionId = payload.jti;
    }

    // 27/12: premium while a free trial runs (services/premiumTrial.service.js).
    req.user = applyTrial(user);
    req.authenticatedToken = token;
    next();
  } catch (err) {
    next(err);
  }
}

export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user?.role) ? next() : next(new HttpError(403, 'Forbidden'));

export const requireAccessLevel = (level) => (req, res, next) =>
  hasAccessLevel(req.user?.accessLevel, level)
    ? next()
    : next(new HttpError(403, 'Premium access required'));

// Functions reserved to adults (FINCLUDIA, P3-18 / rule 18 of TASKS.md): refused
// server-side, never only hidden in the UI. Deny by default — an account that
// has not given its age bracket yet (isAdultAgeRange -> null) is treated the
// same as a minor, not the same as an adult.
//
// The refusal says WHICH of the two cases it is (`reason`), because they need
// opposite answers on screen: a minor is told the function is not for them,
// while an adult who simply never filled their profile is told to state their
// age bracket — and can then come back. Without that distinction the second
// case is a dead end, which is how a protection rule turns into a lock-out.
export const requireAdult = (req, res, next) => {
  const adult = isAdultAgeRange(req.user?.finAgeRange);
  if (adult === true) return next();
  return next(
    adult === null
      ? new HttpError(403, 'Age bracket required', { reason: 'ageUnknown' })
      : new HttpError(403, 'Reserved to adults', { reason: 'adultsOnly' }),
  );
};

// For public routes whose answer depends on WHO asks (blog: premium articles).
// Never rejects: no cookie, an expired session or a deleted account simply mean
// "anonymous" (req.user = null). The decision itself is made by the controller.
export async function optionalAuth(req, res, next) {
  req.user = null;
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return next();
  try {
    const payload = verifySession(token);
    req.user = applyTrial(await prisma.user.findUnique({ where: { id: payload.sub } }));
  } catch (err) {
    // A bad token is "anonymous"; a database failure is a real error.
    if (err?.name !== 'JsonWebTokenError' && err?.name !== 'TokenExpiredError' && err?.name !== 'NotBeforeError') {
      return next(err);
    }
  }
  return next();
}
