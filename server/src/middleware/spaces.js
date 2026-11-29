import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';
import { SESSION_COOKIE } from '../services/token.service.js';
import { BUSINESS_SPACES, spaceOfFinPath } from '../constants/userSpaces.js';
import { spacesOf } from '../services/userSpaces.service.js';
import { requireAuth } from './auth.js';

// R22 (2026-11-29): the spaces are closed to one another, on the server and
// not only on screen. Mounted once on /api/fin, before its routers: a route of
// the personal budget management is refused to an account that has not opened
// the personal space, a route of the business spaces to an account that has
// opened neither the professional nor the international one. Common routes
// (notifications, learning, privacy...) pass.
//
// No session cookie: nothing to decide here, the router answers as usual
// (public route, or 401). A cookie that does not authenticate: same.
export function spaceGate(req, res, next) {
  const needed = spaceOfFinPath(req.path);
  if (!needed || !req.cookies?.[SESSION_COOKIE]) return next();
  requireAuth(req, res, async (authError) => {
    if (authError) return next();
    try {
      const spaces = await spacesOf(prisma, req.user);
      req.userSpaces = spaces;
      const allowed = needed === 'business' ? spaces.some((space) => BUSINESS_SPACES.includes(space)) : spaces.includes(needed);
      if (allowed) return next();
      return next(new HttpError(403, 'This space is not open for this account', { reason: 'spaceClosed', space: needed }));
    } catch (err) {
      return next(err);
    }
  });
}
