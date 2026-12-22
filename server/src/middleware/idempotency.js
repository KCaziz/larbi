import { createHash } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { HttpError } from '../utils/httpError.js';

// Idempotency-Key (DEC-005 of the client's référentiel, P13-05): a creation
// sent twice with the same key — a double click, a network that retried — is
// made once; the second request gets the first answer again, marked
// `Idempotent-Replayed: true`. Without the header, nothing changes. A key is
// kept one day, for one person, and for one address only.
//
// 2026-12-05 (client: « en cliquant plusieurs fois ça m'a généré plusieurs
// flux »): the key used to be kept only when the answer left, so two requests
// sent a few milliseconds apart both went through. It is now RESERVED as soon
// as the request arrives (statusCode 0 = in progress): the second one, arriving
// while the first is being made, is refused (409 « inProgress ») instead of
// making the operation again.
const KEEP_MS = 24 * 60 * 60 * 1000;
const IN_PROGRESS = 0;

// V2-I (2026-12-23): the key is bound to the CONTENT as well as the address. The same key with the same content gives
// the same answer; the same key with other content is refused (422), never answered with the first request's result.
const fingerprintOf = (req) => createHash('sha256').update(JSON.stringify(req.body ?? null)).digest('hex');

export function idempotent() {
  return async (req, res, next) => {
    const key = req.get('idempotency-key');
    if (!key) return next();
    if (key.length > 120) return next(new HttpError(400, 'Idempotency-Key too long', { reason: 'idempotencyKey' }));
    const userId = req.user.id;
    const route = `${req.method} ${req.baseUrl}${req.path}`.slice(0, 200);
    const fingerprint = fingerprintOf(req);
    let reserved;
    try {
      const found = await prisma.finIdempotencyKey.findUnique({ where: { userId_key: { userId, key } } });
      if (found && Date.now() - found.createdAt.getTime() < KEEP_MS) {
        if (found.route !== route) return next(new HttpError(422, 'This Idempotency-Key was used for another request', { reason: 'idempotencyKeyReused' }));
        if (found.fingerprint && found.fingerprint !== fingerprint) return next(new HttpError(422, 'This Idempotency-Key was used with other content', { reason: 'idempotencyContentChanged' }));
        if (found.statusCode === IN_PROGRESS) return next(new HttpError(409, 'The same request is already being made', { reason: 'inProgress' }));
        return res.status(found.statusCode).set('Idempotent-Replayed', 'true').json(JSON.parse(found.body));
      }
      if (found) await prisma.finIdempotencyKey.delete({ where: { id: found.id } });
      reserved = await prisma.finIdempotencyKey.create({ data: { userId, key, route, statusCode: IN_PROGRESS, body: '', fingerprint } });
    } catch (error) {
      // Two requests reserved the same key at the same instant: the second loses the race.
      if (error?.code === 'P2002') return next(new HttpError(409, 'The same request is already being made', { reason: 'inProgress' }));
      return next(error);
    }
    const send = res.json.bind(res);
    res.json = (body) => {
      // A refusal frees the key: the person may correct and send again.
      if (res.statusCode >= 300) {
        prisma.finIdempotencyKey.delete({ where: { id: reserved.id } }).catch(() => {}).finally(() => send(body));
        return res;
      }
      // The answer is kept BEFORE it leaves: a request sent the moment the
      // first one is answered must find it.
      prisma.finIdempotencyKey
        .update({ where: { id: reserved.id }, data: { statusCode: res.statusCode, body: JSON.stringify(body) } })
        .then(() => prisma.finIdempotencyKey.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_MS) } } }))
        .catch(() => {})
        .finally(() => send(body));
      return res;
    };
    // An answer that never goes through res.json (an error thrown): free the key.
    res.on('finish', () => {
      if (res.statusCode >= 300) prisma.finIdempotencyKey.deleteMany({ where: { id: reserved.id, statusCode: IN_PROGRESS } }).catch(() => {});
    });
    return next();
  };
}
