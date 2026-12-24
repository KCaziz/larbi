import { randomBytes } from 'node:crypto';
import { openSecret, sealSecret } from '../utils/secretBox.js';
import { HttpError } from '../utils/httpError.js';
import { checkWebhookUrl, signPayload } from './finFirmApi.service.js';

/**
 * SRV-0005, 0030, 0033, 0045, 0102, 0145, 0166 (2026-12-24) — the durable event queue (« outbox ») and what reads it.
 *
 * Every journaled action writes its event in the same statement as its journal line (see journal() in
 * finOrganization.service.js): an action that is rolled back leaves no event, an action that is kept always has one.
 * Each event carries a stable id, its global order (seq), the object it is about, the actor, the date and its source
 * (the journal line). Its version is its rank among the events of the same object.
 *
 * After the transaction, dispatchOutbox():
 *   1. hands the events not yet published, in order, to the organisation's webhooks that ask for them (one delivery per
 *      event and address: never twice — anti-duplicate), then marks them published (with no subscriber, too);
 *   2. sends the deliveries due, the oldest first and one at a time per address (the order is kept: a newer event never
 *      overtakes an older one still waiting), signed (HMAC-SHA256), with the event id as idempotency key; a 2xx is the
 *      acknowledgement; otherwise it is tried again after 1, 2, 4… minutes (at most 6 hours), and given up after 8 tries;
 *   3. tries again the failed deliveries of the firms' webhooks, with the same delays.
 *
 * The notification says what happened and to what (ids), never the content: the receiver reads the content through the
 * application, with its own rights. A person's data never leaves in a notification.
 */

const MAX_ATTEMPTS = 8;
const MAX_WEBHOOKS = 5;
const BATCH = 200;
export const backoffMs = (attempts) => Math.min(2 ** Math.max(0, attempts - 1) * 60_000, 6 * 3600_000);

const NEED = 'members.manage';
const need = (ctx) => {
  if (!ctx.permissions.includes(NEED)) throw new HttpError(403, 'Reserved to the owner', { reason: 'roleForbidden', need: NEED });
};

/** The event as it is published and read: references only. */
export function eventView(row, version = null) {
  return {
    id: row.eventId,
    seq: row.seq,
    action: row.action,
    objet: { type: row.aggregateType, id: row.aggregateId },
    version,
    acteur: row.actorId,
    le: row.occurredAt,
    source: { journal: row.journalId },
    organisation: row.businessId,
  };
}

async function versionsOf(prisma, rows) {
  // The version of an event: its rank among the events of the same object (1 for the first).
  const out = new Map();
  for (const row of rows) {
    const version = row.aggregateId
      ? await prisma.finOutboxEvent.count({ where: { businessId: row.businessId, aggregateType: row.aggregateType, aggregateId: row.aggregateId, seq: { lte: row.seq } } })
      : null;
    out.set(row.seq, version);
  }
  return out;
}

const wants = (hook, action) => !Array.isArray(hook.actions) || hook.actions.length === 0 || hook.actions.some((prefix) => action === prefix || action.startsWith(`${prefix}.`));

async function fanOut(prisma, now) {
  const events = await prisma.finOutboxEvent.findMany({ where: { publishedAt: null }, orderBy: { seq: 'asc' }, take: BATCH });
  if (events.length === 0) return 0;
  const businessIds = [...new Set(events.map((e) => e.businessId))];
  const hooks = await prisma.finBusinessWebhook.findMany({ where: { businessId: { in: businessIds }, active: true, revokedAt: null } });
  const rows = [];
  for (const event of events) {
    for (const hook of hooks) if (hook.businessId === event.businessId && wants(hook, event.action)) rows.push({ webhookId: hook.id, eventSeq: event.seq, eventId: event.eventId, nextAttemptAt: now });
  }
  if (rows.length) await prisma.finBusinessWebhookDelivery.createMany({ data: rows, skipDuplicates: true });
  await prisma.finOutboxEvent.updateMany({ where: { seq: { in: events.map((e) => e.seq) }, publishedAt: null }, data: { publishedAt: now } });
  return events.length;
}

async function send(url, secret, payload, eventId, action) {
  const body = JSON.stringify(payload);
  try {
    await checkWebhookUrl(url);
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: {
        'content-type': 'application/json',
        'user-agent': 'Fincludia-Webhooks/1',
        'x-fincludia-event': action,
        'x-fincludia-delivery': eventId,
        'idempotency-key': eventId,
        'x-fincludia-signature': signPayload(secret, body),
      },
      body,
    });
    return response.status >= 200 && response.status < 300 ? { ok: true, httpStatus: response.status, error: null } : { ok: false, httpStatus: response.status, error: `HTTP ${response.status}` };
  } catch (err) {
    return { ok: false, httpStatus: null, error: String(err?.reason ?? err?.message ?? err).slice(0, 300) };
  }
}

async function deliverOne(prisma, delivery, now) {
  const event = await prisma.finOutboxEvent.findUnique({ where: { seq: delivery.eventSeq } });
  if (!event) {
    return prisma.finBusinessWebhookDelivery.update({ where: { id: delivery.id }, data: { status: 'abandoned', error: 'event removed' } });
  }
  const version = (await versionsOf(prisma, [event])).get(event.seq);
  const result = await send(delivery.webhook.url, openSecret(delivery.webhook.secret), eventView(event, version), event.eventId, event.action);
  const attempts = delivery.attempts + 1;
  if (result.ok) return prisma.finBusinessWebhookDelivery.update({ where: { id: delivery.id }, data: { status: 'ok', attempts, httpStatus: result.httpStatus, error: null, deliveredAt: now } });
  return prisma.finBusinessWebhookDelivery.update({
    where: { id: delivery.id },
    data: { status: attempts >= MAX_ATTEMPTS ? 'abandoned' : 'pending', attempts, httpStatus: result.httpStatus, error: result.error, nextAttemptAt: new Date(now.getTime() + backoffMs(attempts)) },
  });
}

async function deliverDue(prisma, now) {
  // The oldest pending delivery of each address; sent only when due (a newer one never goes before it).
  const pending = await prisma.finBusinessWebhookDelivery.findMany({
    where: { status: 'pending', webhook: { active: true, revokedAt: null } },
    orderBy: { eventSeq: 'asc' },
    include: { webhook: true },
    take: 500,
  });
  const head = new Map();
  for (const d of pending) if (!head.has(d.webhookId)) head.set(d.webhookId, d);
  let sent = 0;
  for (const d of head.values()) {
    if (d.nextAttemptAt > now) continue;
    await deliverOne(prisma, d, now);
    sent += 1;
  }
  return sent;
}

async function retryFirmDeliveries(prisma, now) {
  // The firms' webhooks: a failed delivery is tried again automatically, with the same delays and limit.
  const due = await prisma.finFirmWebhookDelivery.findMany({
    where: { status: 'failed', attempts: { lt: MAX_ATTEMPTS }, OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }], webhook: { active: true } },
    include: { webhook: true },
    orderBy: { createdAt: 'asc' },
    take: 50,
  });
  for (const d of due) {
    if (d.nextAttemptAt === null && d.createdAt.getTime() + backoffMs(d.attempts) > now.getTime()) {
      await prisma.finFirmWebhookDelivery.update({ where: { id: d.id }, data: { nextAttemptAt: new Date(d.createdAt.getTime() + backoffMs(d.attempts)) } });
      continue;
    }
    const result = await send(d.webhook.url, openSecret(d.webhook.secret), d.payload, d.eventId, d.event);
    const attempts = d.attempts + 1;
    await prisma.finFirmWebhookDelivery.update({
      where: { id: d.id },
      data: result.ok
        ? { status: 'ok', attempts, httpStatus: result.httpStatus, error: null, deliveredAt: now, nextAttemptAt: null }
        : { status: 'failed', attempts, httpStatus: result.httpStatus, error: result.error, nextAttemptAt: attempts >= MAX_ATTEMPTS ? null : new Date(now.getTime() + backoffMs(attempts)) },
    });
  }
  return due.length;
}

let running = false;
/** One pass of the dispatcher. Never two at once in the same process; safe to call from several (anti-duplicate). */
export async function dispatchOutbox(prisma, now = new Date()) {
  if (running) return { publies: 0, envoyes: 0, cabinets: 0, deja: true };
  running = true;
  try {
    const publies = await fanOut(prisma, now);
    const envoyes = await deliverDue(prisma, now);
    const cabinets = await retryFirmDeliveries(prisma, now);
    // SRV-0158: a stuck queue or given-up deliveries raise an alert (incident + e-mail to the administrators).
    const { checkJobs } = await import('./techMetrics.service.js');
    const alerte = await checkJobs(prisma, now.getTime()).catch(() => null);
    return { publies, envoyes, cabinets, alerte };
  } finally {
    running = false;
  }
}

/** The dispatcher of the running server: a pass every 30 seconds, never in the tests (they call it themselves). */
export function startOutboxDispatcher(prisma, everyMs = 30_000) {
  const timer = setInterval(() => {
    dispatchOutbox(prisma).catch((err) => console.warn('[outbox] dispatch failed:', err?.message));
  }, everyMs);
  timer.unref?.();
  return timer;
}

// —— The organisation's side ——

/** SRV-0145: the events of the organisation after a cursor (seq), in order; « suivant » is the next cursor. */
export async function eventFeed(prisma, ctx, { apres = 0, taille = 100 } = {}) {
  if (!ctx.permissions.includes('journal.read')) throw new HttpError(403, 'Not allowed', { reason: 'roleForbidden', need: 'journal.read' });
  const size = Math.min(Math.max(Number(taille) || 100, 1), 500);
  const rows = await prisma.finOutboxEvent.findMany({ where: { businessId: ctx.business.id, seq: { gt: Number(apres) || 0 } }, orderBy: { seq: 'asc' }, take: size });
  const versions = await versionsOf(prisma, rows);
  return { evenements: rows.map((r) => eventView(r, versions.get(r.seq))), suivant: rows.length ? rows.at(-1).seq : Number(apres) || 0, fin: rows.length < size };
}

const hookView = (row) => ({ id: row.id, url: row.url, actions: row.actions ?? [], actif: row.active && !row.revokedAt, creeLe: row.createdAt, retireLe: row.revokedAt });
const deliveryView = (d) => ({ id: d.id, webhookId: d.webhookId, evenement: d.eventId, seq: d.eventSeq, statut: d.status, essais: d.attempts, http: d.httpStatus, erreur: d.error, prochainEssai: d.status === 'pending' ? d.nextAttemptAt : null, livreLe: d.deliveredAt });

export async function listBusinessWebhooks(prisma, ctx) {
  need(ctx);
  const hooks = await prisma.finBusinessWebhook.findMany({ where: { businessId: ctx.business.id }, orderBy: { createdAt: 'asc' } });
  const deliveries = hooks.length ? await prisma.finBusinessWebhookDelivery.findMany({ where: { webhookId: { in: hooks.map((h) => h.id) } }, orderBy: { eventSeq: 'desc' }, take: 50 }) : [];
  const waiting = await prisma.finOutboxEvent.count({ where: { businessId: ctx.business.id, publishedAt: null } });
  return { webhooks: hooks.map(hookView), envois: deliveries.map(deliveryView), enAttente: waiting, essaisMax: MAX_ATTEMPTS };
}

export async function createBusinessWebhook(prisma, ctx, { url, actions = [] }) {
  need(ctx);
  const live = await prisma.finBusinessWebhook.count({ where: { businessId: ctx.business.id, revokedAt: null } });
  if (live >= MAX_WEBHOOKS) throw new HttpError(409, 'Too many webhooks', { reason: 'tooManyWebhooks', max: MAX_WEBHOOKS });
  const checked = await checkWebhookUrl(url);
  const secret = `whsec_${randomBytes(24).toString('base64url')}`;
  const { journal } = await import('./finOrganization.service.js');
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.finBusinessWebhook.create({ data: { businessId: ctx.business.id, url: checked, secret: sealSecret(secret), actions: [...new Set(actions)], createdById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'webhook.created', objectType: 'webhook', objectId: created.id, details: { url: checked, actions: created.actions } });
    return created;
  });
  // The secret is shown once, to check the signatures.
  return { webhook: hookView(row), secret };
}

export async function revokeBusinessWebhook(prisma, ctx, id) {
  need(ctx);
  const row = await prisma.finBusinessWebhook.findFirst({ where: { id, businessId: ctx.business.id } });
  if (!row) throw new HttpError(404, 'Webhook not found', { reason: 'webhookNotFound' });
  if (row.revokedAt) return { webhook: hookView(row) };
  const { journal } = await import('./finOrganization.service.js');
  const saved = await prisma.$transaction(async (tx) => {
    const updated = await tx.finBusinessWebhook.update({ where: { id }, data: { active: false, revokedAt: new Date() } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'webhook.revoked', objectType: 'webhook', objectId: id, details: { url: row.url } });
    return updated;
  });
  return { webhook: hookView(saved) };
}

/** « Reprise sur erreur »: a given-up delivery is put back in the queue, with the same event id (idempotence). */
export async function replayBusinessDelivery(prisma, ctx, webhookId, deliveryId) {
  need(ctx);
  const delivery = await prisma.finBusinessWebhookDelivery.findFirst({ where: { id: deliveryId, webhookId, webhook: { businessId: ctx.business.id } } });
  if (!delivery) throw new HttpError(404, 'Delivery not found', { reason: 'deliveryNotFound' });
  if (delivery.status === 'ok') throw new HttpError(409, 'Already delivered', { reason: 'alreadyDelivered' });
  const saved = await prisma.finBusinessWebhookDelivery.update({ where: { id: delivery.id }, data: { status: 'pending', attempts: 0, nextAttemptAt: new Date(0) } });
  return { envoi: deliveryView(saved) };
}
