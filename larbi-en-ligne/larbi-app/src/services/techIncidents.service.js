import { randomBytes } from 'node:crypto';
import { prisma } from '../config/prisma.js';
import { requestContext } from './techRequestContext.js';
import { requestEnded, requestStarted } from './techServerState.service.js';

// 2026-12-10 (the client: « une erreur est survenue », « des lenteurs et des bugs »): what happens online was seen
// nowhere — a server error went to the host's console only, a slow answer was not measured, and what a browser
// met stayed in it. Each is now kept for the administration, 30 days, without personal data.

export const SLOW_REQUEST_MS = 2000;
export const INCIDENT_KINDS = ['server', 'slow', 'client', 'network', 'alert'];
const KEEP_DAYS = 30;
// A storm of errors (the database down) must not become a storm of writes: at most this many a minute.
const MAX_PER_MINUTE = 120;
let windowStart = 0;
let writtenInWindow = 0;

export const newReference = () => randomBytes(4).toString('hex');

// The route without what names a person or a record: identifiers, numbers, e-mails, and no query string.
export function maskRoute(path = '') {
  return (
    String(path)
      .split('?')[0]
      .split('/')
      .map((part) => (/^[0-9]+$/.test(part) || /^[a-z0-9]{20,}$/i.test(part) || /^[0-9a-f-]{32,36}$/i.test(part) || part.includes('@') ? ':id' : part))
      .join('/')
      .slice(0, 191) || '/'
  );
}

// The last line of an error says what went wrong (« pool timeout … », « Unknown column … »); Prisma puts the call
// and its arguments — possibly someone's data — above it.
export function shortMessage(err) {
  const text = String(err?.message ?? err ?? '');
  const lines = text.split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('Invalid `') && !line.startsWith('→') && !/^\d+\s/.test(line));
  const last = lines[lines.length - 1] ?? '';
  return `${err?.code ? `${err.code} ` : ''}${last}`.replace(/\S+@\S+/g, '…').slice(0, 300) || null;
}

export function recordIncident(data) {
  const now = Date.now();
  if (now - windowStart > 60_000) {
    windowStart = now;
    writtenInWindow = 0;
  }
  if (writtenInWindow >= MAX_PER_MINUTE) return;
  writtenInWindow += 1;
  // Never awaited, never thrown: watching must not slow or break the answer it watches.
  prisma.techIncident
    .create({
      data: {
        kind: data.kind,
        method: String(data.method ?? 'GET').slice(0, 8),
        route: maskRoute(data.route),
        status: Number.isInteger(data.status) ? data.status : null,
        durationMs: Number.isFinite(data.durationMs) ? Math.round(data.durationMs) : null,
        message: data.message ? String(data.message).slice(0, 300) : null,
        reference: data.reference ? String(data.reference).slice(0, 16) : null,
        page: data.page ? maskRoute(data.page) : null,
        userId: data.userId ?? null,
        dbMs: Number.isFinite(data.dbMs) ? Math.round(data.dbMs) : null,
        dbQueries: Number.isInteger(data.dbQueries) ? data.dbQueries : null,
      },
    })
    .catch(() => {});
}

/** On every API answer: a reference the person can quote, and the slow ones kept. */
export function watchRequests(req, res, next) {
  const started = process.hrtime.bigint();
  req.reference = newReference();
  res.set('X-Reference', req.reference);
  // 2026-12-27: the database time of this answer (its queries are added to `store` by the Prisma hook).
  const store = { dbQueries: 0, dbMs: 0 };
  requestStarted();
  res.on('close', requestEnded);
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    // Mounted for the whole site: a slow page (its HTML) is journaled as well as a slow API answer (2026-12-10).
    const route = req.originalUrl.split('?')[0];
    if (durationMs < SLOW_REQUEST_MS || /^\/api\/(health|incidents)(\/|$)/.test(route)) return;
    recordIncident({ kind: 'slow', method: req.method, route, status: res.statusCode, durationMs, reference: req.reference, userId: req.user?.id, dbMs: store.dbMs, dbQueries: store.dbQueries });
  });
  requestContext.run(store, next);
}

export async function listIncidents({ days = 7, kind } = {}) {
  await prisma.techIncident.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
  const since = new Date(Date.now() - Math.min(Math.max(days, 1), KEEP_DAYS) * 86_400_000);
  const where = { createdAt: { gte: since }, ...(INCIDENT_KINDS.includes(kind) ? { kind } : {}) };
  const [incidents, grouped, counts] = await Promise.all([
    prisma.techIncident.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 }),
    prisma.techIncident.groupBy({ by: ['kind', 'method', 'route'], where, _count: { _all: true }, _avg: { durationMs: true, dbMs: true }, _max: { durationMs: true, createdAt: true } }),
    prisma.techIncident.groupBy({ by: ['kind'], where: { createdAt: { gte: since } }, _count: { _all: true } }),
  ]);
  const routes = grouped
    .map((row) => ({ kind: row.kind, method: row.method, route: row.route, count: row._count._all, avgMs: row._avg.durationMs === null ? null : Math.round(row._avg.durationMs), avgDbMs: row._avg.dbMs === null || row._avg.dbMs === undefined ? null : Math.round(row._avg.dbMs), maxMs: row._max.durationMs, lastAt: row._max.createdAt }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 50);
  return { since, counts: Object.fromEntries(INCIDENT_KINDS.map((key) => [key, counts.find((row) => row.kind === key)?._count._all ?? 0])), routes, incidents };
}
