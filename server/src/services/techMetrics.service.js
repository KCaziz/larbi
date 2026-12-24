import { prisma } from '../config/prisma.js';
import { SLOW_REQUEST_MS, maskRoute, recordIncident } from './techIncidents.service.js';
import { mailAvailable, sendMail } from './mail.service.js';

// R60-7 (SRV-0022, 0069, 0158, 0207): « métriques, taux d'erreurs, durée des traitements, alertes ». Every answer of the API is
// counted by hour and by route (masked, no personal data) with its duration in five bands, so the administration sees the error
// rate and the latency — not only the incidents. The counts are held in memory and written at most once a minute (a host that
// puts the application to sleep loses, at worst, the last minute). An alert is raised when the answers of the last 15 minutes
// show too many server errors or too many slow answers.
//

export const ALERT_WINDOW_MIN = 15;
export const ALERT_MIN_REQUESTS = 50;
export const ALERT_ERROR_RATE = 0.1;
export const ALERT_SLOW_RATE = 0.3;
const ALERT_EVERY_MS = 60 * 60_000;
const FLUSH_EVERY_MS = 60_000;
const KEEP_DAYS = 30;
const MAX_KEYS = 600;
export const BANDS = [100, 300, 1000, SLOW_REQUEST_MS];

let pending = new Map();
let lastFlush = 0;
let lastAlert = 0;
const minutes = new Map(); // minute → { total, errors, slow }

const hourOf = (ms) => new Date(Math.floor(ms / 3_600_000) * 3_600_000);
const bandOf = (ms) => {
  const i = BANDS.findIndex((edge) => ms < edge);
  return i === -1 ? BANDS.length : i;
};

export function countAnswer({ method, route, status, durationMs }, now = Date.now()) {
  const key = `${hourOf(now).getTime()}|${method}|${route}`;
  let row = pending.get(key);
  if (!row) {
    if (pending.size >= MAX_KEYS) return;
    row = { hour: hourOf(now), method, route, count: 0, e5: 0, e4: 0, sum: 0, max: 0, bands: [0, 0, 0, 0, 0] };
    pending.set(key, row);
  }
  row.count += 1;
  if (status >= 500) row.e5 += 1;
  else if (status >= 400) row.e4 += 1;
  row.sum += Math.round(durationMs);
  row.max = Math.max(row.max, Math.round(durationMs));
  row.bands[bandOf(durationMs)] += 1;

  const minute = Math.floor(now / 60_000);
  const m = minutes.get(minute) ?? { total: 0, errors: 0, slow: 0 };
  m.total += 1;
  if (status >= 500) m.errors += 1;
  if (durationMs >= SLOW_REQUEST_MS) m.slow += 1;
  minutes.set(minute, m);
  for (const k of minutes.keys()) if (k < minute - ALERT_WINDOW_MIN) minutes.delete(k);
}

/** The answers of the last 15 minutes: how many, how many failed, how many were slow. */
export function recentWindow(now = Date.now()) {
  const from = Math.floor(now / 60_000) - ALERT_WINDOW_MIN;
  let total = 0;
  let errors = 0;
  let slow = 0;
  for (const [k, m] of minutes) if (k >= from) (total += m.total), (errors += m.errors), (slow += m.slow);
  return { total, errors, slow, errorRate: total ? errors / total : null, slowRate: total ? slow / total : null };
}

/** Raises an alert (kept as an incident of kind « alert ») when the window is bad enough — at most once an hour. */
export function checkAlert(now = Date.now()) {
  if (now - lastAlert < ALERT_EVERY_MS) return null;
  const w = recentWindow(now);
  if (w.total < ALERT_MIN_REQUESTS) return null;
  let message = null;
  if (w.errorRate >= ALERT_ERROR_RATE) message = `${Math.round(w.errorRate * 100)} % de réponses en erreur serveur sur ${w.total} réponses en ${ALERT_WINDOW_MIN} minutes`;
  else if (w.slowRate >= ALERT_SLOW_RATE) message = `${Math.round(w.slowRate * 100)} % de réponses de plus de ${SLOW_REQUEST_MS / 1000} s sur ${w.total} réponses en ${ALERT_WINDOW_MIN} minutes`;
  if (!message) return null;
  lastAlert = now;
  recordIncident({ kind: 'alert', method: 'ALERT', route: '/api', status: null, message });
  mailAlert(message);
  return message;
}

/**
 * SRV-0022, 0069, 0158 (24/12): an alert also leaves the application — an e-mail to every administrator, at most once an
 * hour (the same limit as the alert). Never awaited, never thrown: a mail that fails stays an incident in the list.
 */
export function mailAlert(message) {
  if (!mailAvailable()) return Promise.resolve(0);
  return prisma.user
    .findMany({ where: { role: 'admin', status: { not: 'suspended' } }, select: { email: true }, take: 20 })
    .then(async (admins) => {
      let sent = 0;
      for (const a of admins) {
        try {
          await sendMail({ to: a.email, subject: 'Fincludia — alerte technique', text: `${message}.\n\nDétail : page « Incidents techniques » de l'administration.` });
          sent += 1;
        } catch {
          // the next administrator
        }
      }
      return sent;
    })
    .catch(() => 0);
}

/** SRV-0158 (24/12): the background tasks watched too — an event not published after 15 minutes raises an alert. */
let lastJobAlert = 0;
export async function checkJobs(prisma, now = Date.now()) {
  if (now - lastJobAlert < ALERT_EVERY_MS) return null;
  const stuck = await prisma.finOutboxEvent.count({ where: { publishedAt: null, occurredAt: { lt: new Date(now - 15 * 60_000) } } });
  const givenUp = await prisma.finBusinessWebhookDelivery.count({ where: { status: 'abandoned', createdAt: { gt: new Date(now - 3_600_000) } } });
  if (stuck === 0 && givenUp === 0) return null;
  lastJobAlert = now;
  const message = stuck ? `${stuck} événement(s) non publié(s) depuis plus de 15 minutes` : `${givenUp} notification(s) abandonnée(s) après 8 essais dans l'heure`;
  recordIncident({ kind: 'alert', method: 'JOB', route: '/outbox', status: null, message });
  mailAlert(message);
  return message;
}

export function resetMetricsState() {
  pending = new Map();
  minutes.clear();
  lastFlush = 0;
  lastAlert = 0;
  lastJobAlert = 0;
}

/** Writes what was counted, adding to the hour's row. */
export async function flushMetrics() {
  const rows = [...pending.values()];
  pending = new Map();
  lastFlush = Date.now();
  for (const r of rows) {
    const add = { count: r.count, errors5xx: r.e5, errors4xx: r.e4, sumMs: r.sum, under100: r.bands[0], under300: r.bands[1], under1000: r.bands[2], under2000: r.bands[3], over2000: r.bands[4] };
    try {
      const existing = await prisma.techMetricHour.findUnique({ where: { hour_method_route: { hour: r.hour, method: r.method, route: r.route } }, select: { id: true, maxMs: true } });
      if (existing) {
        await prisma.techMetricHour.update({ where: { id: existing.id }, data: { ...Object.fromEntries(Object.entries(add).map(([k, v]) => [k, { increment: v }])), maxMs: Math.max(existing.maxMs, r.max) } });
      } else {
        await prisma.techMetricHour.create({ data: { hour: r.hour, method: r.method, route: r.route, ...add, maxMs: r.max } });
      }
    } catch {
      // Watching never breaks an answer: a lost count is a lost count.
    }
  }
}

/** Express middleware, after watchRequests: counts the answer when it is sent. */
export function watchMetrics(req, res, next) {
  const started = process.hrtime.bigint();
  res.on('finish', () => {
    const route = req.originalUrl.split('?')[0];
    if (!route.startsWith('/api/') || /^\/api\/(health|incidents)(\/|$)/.test(route)) return;
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    countAnswer({ method: req.method.slice(0, 8), route: maskRoute(route), status: res.statusCode, durationMs });
    checkAlert();
    if (Date.now() - lastFlush >= FLUSH_EVERY_MS && pending.size) flushMetrics().catch(() => {});
  });
  next();
}

// The slowest band a given share of answers stays under (« 95 % des réponses en moins de … ms »), from the five bands.
function boundOf(row, share) {
  const total = row.count;
  if (!total) return null;
  const bands = [row.under100, row.under300, row.under1000, row.under2000, row.over2000];
  let seen = 0;
  for (let i = 0; i < bands.length; i += 1) {
    seen += bands[i];
    if (seen / total >= share) return i < BANDS.length ? BANDS[i] : null; // null: beyond 2 s
  }
  return null;
}

const sumRows = (rows) =>
  rows.reduce(
    (a, r) => ({ count: a.count + r.count, errors5xx: a.errors5xx + r.errors5xx, errors4xx: a.errors4xx + r.errors4xx, sumMs: a.sumMs + r.sumMs, maxMs: Math.max(a.maxMs, r.maxMs), under100: a.under100 + r.under100, under300: a.under300 + r.under300, under1000: a.under1000 + r.under1000, under2000: a.under2000 + r.under2000, over2000: a.over2000 + r.over2000 }),
    { count: 0, errors5xx: 0, errors4xx: 0, sumMs: 0, maxMs: 0, under100: 0, under300: 0, under1000: 0, under2000: 0, over2000: 0 },
  );
const view = (t) => ({
  reponses: t.count,
  erreursServeur: t.errors5xx,
  erreursClient: t.errors4xx,
  // null, not 0 %, when nothing was answered.
  tauxErreurServeur: t.count ? Math.round((t.errors5xx / t.count) * 10000) / 10000 : null,
  moyenneMs: t.count ? Math.round(t.sumMs / t.count) : null,
  maxMs: t.count ? t.maxMs : null,
  p95SousMs: boundOf(t, 0.95),
  p95AuDela: Boolean(t.count) && boundOf(t, 0.95) === null,
  lentes: t.over2000,
});

/**
 * SRV-0207 (2026-12-24): « métriques événements » — the durable events of the period: made, published, waiting (and
 * the oldest wait), the delay between an action and its publication, and the notifications by state.
 */
export async function eventFigures(since, now = Date.now()) {
  const made = await prisma.finOutboxEvent.count({ where: { occurredAt: { gte: since } } });
  const published = await prisma.finOutboxEvent.findMany({ where: { occurredAt: { gte: since }, publishedAt: { not: null } }, select: { occurredAt: true, publishedAt: true }, take: 5000, orderBy: { seq: 'desc' } });
  const waiting = await prisma.finOutboxEvent.count({ where: { publishedAt: null } });
  const oldest = await prisma.finOutboxEvent.findFirst({ where: { publishedAt: null }, orderBy: { seq: 'asc' }, select: { occurredAt: true } });
  const delays = published.map((e) => e.publishedAt - e.occurredAt).sort((a, b) => a - b);
  const deliveries = await prisma.finBusinessWebhookDelivery.groupBy({ by: ['status'], where: { createdAt: { gte: since } }, _count: { _all: true } });
  return {
    produits: made,
    publies: await prisma.finOutboxEvent.count({ where: { occurredAt: { gte: since }, publishedAt: { not: null } } }),
    enAttente: waiting,
    plusAncienEnAttenteS: oldest ? Math.round((now - oldest.occurredAt.getTime()) / 1000) : null,
    delaiPublicationMoyenMs: delays.length ? Math.round(delays.reduce((s, d) => s + d, 0) / delays.length) : null,
    delaiPublicationP95Ms: delays.length ? delays[Math.min(delays.length - 1, Math.floor(delays.length * 0.95))] : null,
    notifications: Object.fromEntries(deliveries.map((d) => [d.status, d._count._all])),
  };
}

export async function metricsBoard({ hours = 24 } = {}) {
  await flushMetrics();
  await prisma.techMetricHour.deleteMany({ where: { hour: { lt: new Date(Date.now() - KEEP_DAYS * 86_400_000) } } });
  const span = Math.min(Math.max(Math.round(hours) || 24, 1), KEEP_DAYS * 24);
  const since = hourOf(Date.now() - span * 3_600_000);
  const rows = await prisma.techMetricHour.findMany({ where: { hour: { gte: since } }, orderBy: { hour: 'asc' } });
  const byHour = new Map();
  const byRoute = new Map();
  for (const r of rows) {
    const h = r.hour.toISOString();
    byHour.set(h, [...(byHour.get(h) ?? []), r]);
    const k = `${r.method} ${r.route}`;
    byRoute.set(k, [...(byRoute.get(k) ?? []), r]);
  }
  const window = recentWindow();
  return {
    evenements: await eventFigures(since),
    depuis: since,
    heures: span,
    total: view(sumRows(rows)),
    recent: { minutes: ALERT_WINDOW_MIN, reponses: window.total, erreursServeur: window.errors, lentes: window.slow, tauxErreurServeur: window.errorRate === null ? null : Math.round(window.errorRate * 10000) / 10000 },
    seuils: { minReponses: ALERT_MIN_REQUESTS, tauxErreur: ALERT_ERROR_RATE, tauxLentes: ALERT_SLOW_RATE },
    parHeure: [...byHour.entries()].map(([hour, list]) => ({ heure: hour, ...view(sumRows(list)) })),
    parRoute: [...byRoute.entries()]
      .map(([key, list]) => ({ route: key, ...view(sumRows(list)) }))
      .sort((a, b) => b.erreursServeur - a.erreursServeur || b.reponses - a.reponses)
      .slice(0, 30),
  };
}
