import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { openSecret, sealSecret } from '../utils/secretBox.js';
import { HttpError } from '../utils/httpError.js';

/**
 * complement 3, espace cabinet partie 06 « Intégration ERP et modèle de données » (2026-12-19):
 *   « Un seul référentiel client, accessible via interface ou API avec les mêmes droits. »
 *   « API : /entities, /accounts, /journal-entries, /invoices, /trial-balance, /statements, /declarations,
 *     /documents, /periods. Jetons à portée limitée ; écritures entrantes à valider. »
 *   « Événements : entry.created, entry.validated, period.closed, declaration.visa_2, regulation.updated.
 *     Webhooks signés, idempotence, journal d'erreurs. »
 *   « Test isolation clients et révocation immédiate. »
 *
 * A token is made by a member of the firm and acts with that member's rights, checked again on every call
 * (membership, mandate in force and assigned, scope « finance », auditor read-only): it never opens more than the
 * screen. Only its sha256 is kept, and it is shown once. An entry sent by a software arrives as a DRAFT, to be
 * validated in the books like any other. Nothing here declares anything to an administration.
 */

export const API_SCOPES = ['entities', 'accounts', 'entries.read', 'entries.write', 'invoices', 'trial-balance', 'statements', 'declarations', 'documents', 'periods'];
export const WEBHOOK_EVENTS = ['entry.created', 'entry.validated', 'period.closed', 'declaration.visa_2', 'regulation.updated'];
const TOKEN_PREFIX = 'fcp_';
const MAX_TOKENS = 20;
const MAX_WEBHOOKS = 5;

const sha256 = (value) => createHash('sha256').update(value).digest('hex');

async function member(prisma, user, spaceId) {
  const { firmMember } = await import('./finAccountingFirm.service.js');
  const m = await firmMember(prisma, user, spaceId);
  if (!m) throw new HttpError(404, 'Not found');
  return m;
}

const tokenView = (row) => ({ id: row.id, nom: row.name, prefixe: row.prefix, portees: row.scopes, expireLe: row.expiresAt, revoqueLe: row.revokedAt, utiliseLe: row.lastUsedAt, creeLe: row.createdAt, auteur: row.user ? { id: row.userId, nom: row.user.name } : { id: row.userId } });

// ---- tokens -------------------------------------------------------------------------------------------------------

/** The tokens of the firm: a member sees their own; the manager sees all of them (to revoke). */
export async function listTokens(prisma, user, spaceId) {
  const m = await member(prisma, user, spaceId);
  const rows = await prisma.finFirmApiToken.findMany({ where: { spaceId, ...(m.role === 'manager' ? {} : { userId: user.id }) }, include: { user: { select: { name: true } } }, orderBy: { createdAt: 'desc' } });
  return { jetons: rows.map(tokenView), portees: API_SCOPES, evenements: WEBHOOK_EVENTS };
}

export async function createToken(prisma, user, spaceId, { name, scopes, days }, now = new Date()) {
  const m = await member(prisma, user, spaceId);
  // An auditor reads; a token cannot give it the right to write (« Aucune écriture ni validation de gestion »).
  if (m.role === 'auditor' && scopes.includes('entries.write')) throw new HttpError(403, 'An auditor reads only', { reason: 'roleForbidden', role: 'auditor' });
  const live = await prisma.finFirmApiToken.count({ where: { spaceId, userId: user.id, revokedAt: null } });
  if (live >= MAX_TOKENS) throw new HttpError(409, 'Too many tokens', { reason: 'tooManyTokens', max: MAX_TOKENS });
  const secret = `${TOKEN_PREFIX}${randomBytes(30).toString('base64url')}`;
  const row = await prisma.finFirmApiToken.create({
    data: { spaceId, userId: user.id, name, prefix: secret.slice(0, 12), tokenHash: sha256(secret), scopes: [...new Set(scopes)], expiresAt: days ? new Date(now.getTime() + days * 86_400_000) : null },
    include: { user: { select: { name: true } } },
  });
  // The only time the token is given: it is not kept.
  return { jeton: tokenView(row), secret };
}

/** « Révocation immédiate »: the next call with it is refused. The owner or the manager. */
export async function revokeToken(prisma, user, spaceId, id) {
  const m = await member(prisma, user, spaceId);
  const row = await prisma.finFirmApiToken.findFirst({ where: { id, spaceId } });
  if (!row || (row.userId !== user.id && m.role !== 'manager')) throw new HttpError(404, 'Token not found', { reason: 'tokenNotFound' });
  if (row.revokedAt) return { jeton: tokenView(row) };
  const saved = await prisma.finFirmApiToken.update({ where: { id }, data: { revokedAt: new Date() } });
  return { jeton: tokenView(saved) };
}

/**
 * The middleware of /api/v1/cabinet: « Authorization: Bearer fcp_… ». The token, then its author as they are NOW
 * (suspended account, left the firm, firm closed or requiring two-factor sign-in they turned off: refused).
 */
export function requireApiToken(prisma) {
  return async (req, res, next) => {
    try {
      const header = req.get('authorization') ?? '';
      const raw = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!raw.startsWith(TOKEN_PREFIX)) throw new HttpError(401, 'A token is required', { reason: 'tokenRequired' });
      const row = await prisma.finFirmApiToken.findUnique({ where: { tokenHash: sha256(raw) }, include: { user: true } });
      const now = new Date();
      if (!row || row.revokedAt || (row.expiresAt && row.expiresAt <= now) || row.user.status === 'suspended') throw new HttpError(401, 'Invalid, expired or revoked token', { reason: 'tokenInvalid' });
      const m = await member(prisma, row.user, row.spaceId).catch((err) => {
        throw err.status === 403 ? err : new HttpError(401, 'Invalid, expired or revoked token', { reason: 'tokenInvalid' });
      });
      // Written at most once a minute, so a busy software does not write on every call.
      if (!row.lastUsedAt || now - row.lastUsedAt > 60_000) await prisma.finFirmApiToken.update({ where: { id: row.id }, data: { lastUsedAt: now } });
      req.apiToken = { id: row.id, spaceId: row.spaceId, scopes: row.scopes, member: m };
      req.user = row.user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/** The scope a route needs; a token without it is refused (403), whatever its author may do on screen. */
export const needScope = (scope) => (req, res, next) => (req.apiToken?.scopes?.includes(scope) ? next() : next(new HttpError(403, 'The token does not cover this', { reason: 'scopeMissing', scope })));

// ---- the reads and the incoming entries -------------------------------------------------------------------------

/** The organisation of a call, through exactly the same check as the screen (firmOrganizationContext). */
export async function entityContext(prisma, req, action) {
  const { firmOrganizationContext } = await import('./finAccountingFirm.service.js');
  return firmOrganizationContext(prisma, req.user, req.apiToken.spaceId, req.params.entity, action);
}

/** « /entities »: the clients this member works on today — mandate in force, assigned (or lead). */
export async function apiEntities(prisma, req) {
  const { visibleMandates } = await import('./finAccountingFirm.service.js');
  const rows = await visibleMandates(prisma, req.apiToken.member);
  return {
    entities: rows
      .filter((m) => !m.business.deletedAt)
      .map((m) => ({ id: m.business.id, name: m.business.name, tradeName: m.business.tradeName ?? null, public: m.business.publicKey ?? null, nif: m.business.taxId ?? null, currency: m.business.currency, mandate: { id: m.id, startsAt: m.startsAt, endsAt: m.endsAt, documents: m.documents, finance: m.finance, payroll: m.payroll, filing: m.filing } })),
  };
}

// ---- webhooks -----------------------------------------------------------------------------------------------------

const PRIVATE_V4 = [/^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./, /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./, /^22[4-9]\.|^2[3-5]\d\./];
const isPrivateAddress = (address) => {
  const a = address.toLowerCase().replace(/^::ffff:/, '');
  if (isIP(a) === 4) return PRIVATE_V4.some((re) => re.test(a));
  return a === '::1' || a === '::' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe80');
};

/** A webhook reaches only a public HTTPS address: never the platform's own network (SSRF). */
export async function checkWebhookUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new HttpError(422, 'Invalid address', { reason: 'webhookUrlInvalid' });
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new HttpError(422, 'An https address is required', { reason: 'webhookUrlInvalid' });
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) throw new HttpError(422, 'A private address is refused', { reason: 'webhookUrlPrivate' });
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new HttpError(422, 'The address does not resolve', { reason: 'webhookUrlUnresolved' });
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new HttpError(422, 'A private address is refused', { reason: 'webhookUrlPrivate' });
  return parsed.toString();
}

const webhookView = (row) => ({ id: row.id, url: row.url, evenements: row.events, actif: row.active, creeLe: row.createdAt });

function requireManager(m) {
  if (m.role !== 'manager') throw new HttpError(403, 'Reserved to the firm manager', { reason: 'roleForbidden' });
}

export async function listWebhooks(prisma, user, spaceId) {
  const m = await member(prisma, user, spaceId);
  requireManager(m);
  const rows = await prisma.finFirmWebhook.findMany({ where: { spaceId }, orderBy: { createdAt: 'asc' } });
  const deliveries = await prisma.finFirmWebhookDelivery.findMany({ where: { webhookId: { in: rows.map((r) => r.id) } }, orderBy: { createdAt: 'desc' }, take: 50 });
  return {
    webhooks: rows.map(webhookView),
    envois: deliveries.map((d) => ({ id: d.id, webhookId: d.webhookId, evenement: d.event, eventId: d.eventId, statut: d.status, http: d.httpStatus, erreur: d.error, essais: d.attempts, creeLe: d.createdAt, livreLe: d.deliveredAt })),
    evenements: WEBHOOK_EVENTS,
  };
}

export async function createWebhook(prisma, user, spaceId, { url, events }) {
  const m = await member(prisma, user, spaceId);
  requireManager(m);
  if ((await prisma.finFirmWebhook.count({ where: { spaceId } })) >= MAX_WEBHOOKS) throw new HttpError(409, 'Too many webhooks', { reason: 'tooManyWebhooks', max: MAX_WEBHOOKS });
  const checked = await checkWebhookUrl(url);
  const secret = `whsec_${randomBytes(24).toString('base64url')}`;
  const row = await prisma.finFirmWebhook.create({ data: { spaceId, url: checked, secret: sealSecret(secret), events: [...new Set(events)], createdById: user.id } });
  // The secret is given once, to check the signatures.
  return { webhook: webhookView(row), secret };
}

export async function updateWebhook(prisma, user, spaceId, id, { active, events }) {
  const m = await member(prisma, user, spaceId);
  requireManager(m);
  const row = await prisma.finFirmWebhook.findFirst({ where: { id, spaceId } });
  if (!row) throw new HttpError(404, 'Webhook not found', { reason: 'webhookNotFound' });
  const saved = await prisma.finFirmWebhook.update({ where: { id }, data: { ...(active === undefined ? {} : { active }), ...(events ? { events: [...new Set(events)] } : {}) } });
  return { webhook: webhookView(saved) };
}

export async function deleteWebhook(prisma, user, spaceId, id) {
  const m = await member(prisma, user, spaceId);
  requireManager(m);
  const { count } = await prisma.finFirmWebhook.deleteMany({ where: { id, spaceId } });
  if (count === 0) throw new HttpError(404, 'Webhook not found', { reason: 'webhookNotFound' });
  return { supprime: id };
}

/** « t=<seconds>,v1=<HMAC-SHA256 of "t.body"> » — the receiver recomputes it with the secret. */
export const signPayload = (secret, body, at = Math.floor(Date.now() / 1000)) => `t=${at},v1=${createHmac('sha256', secret).update(`${at}.${body}`).digest('hex')}`;

async function attempt(prisma, delivery, webhook) {
  const body = JSON.stringify(delivery.payload);
  let status = 'failed';
  let httpStatus = null;
  let error = null;
  try {
    // Checked again at sending time: an address may resolve elsewhere since it was registered.
    await checkWebhookUrl(webhook.url);
    const response = await fetch(webhook.url, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      headers: { 'content-type': 'application/json', 'user-agent': 'Fincludia-Webhooks/1', 'x-fincludia-event': delivery.event, 'x-fincludia-delivery': delivery.eventId, 'x-fincludia-signature': signPayload(openSecret(webhook.secret), body) },
      body,
    });
    httpStatus = response.status;
    if (response.status >= 200 && response.status < 300) status = 'ok';
    else error = `HTTP ${response.status}`;
  } catch (err) {
    error = String(err?.reason ?? err?.message ?? err).slice(0, 300);
  }
  return prisma.finFirmWebhookDelivery.update({ where: { id: delivery.id }, data: { status, httpStatus, error, attempts: { increment: 1 }, deliveredAt: status === 'ok' ? new Date() : null } });
}

/** « Journal d'erreurs »: a failed delivery is sent again by hand, with the same event id (idempotence). */
export async function retryDelivery(prisma, user, spaceId, id) {
  const m = await member(prisma, user, spaceId);
  requireManager(m);
  const delivery = await prisma.finFirmWebhookDelivery.findFirst({ where: { id, webhook: { spaceId } }, include: { webhook: true } });
  if (!delivery) throw new HttpError(404, 'Delivery not found', { reason: 'deliveryNotFound' });
  if (delivery.status === 'ok') throw new HttpError(409, 'Already delivered', { reason: 'alreadyDelivered' });
  const saved = await attempt(prisma, delivery, delivery.webhook);
  return { envoi: { id: saved.id, statut: saved.status, http: saved.httpStatus, erreur: saved.error, essais: saved.attempts } };
}

/**
 * An event of the books, sent to the webhooks that asked for it — of the firms holding a mandate in force covering
 * « finance » on this organisation (regulation.updated: every firm that asked). Never blocks nor fails the action
 * that caused it: the delivery is logged, sent after the answer, and its failure stays in the log.
 */
export function emitFirmEvent(prisma, event, { businessId = null, data = {} } = {}) {
  if (!WEBHOOK_EVENTS.includes(event)) return;
  setImmediate(async () => {
    try {
      const { inForce } = await import('./finAccountingFirm.service.js');
      let spaceIds = null;
      if (businessId) {
        const mandates = await prisma.finFirmMandate.findMany({ where: { businessId, revokedAt: null, finance: true } });
        spaceIds = [...new Set(mandates.filter((mandate) => inForce(mandate)).map((mandate) => mandate.spaceId))];
        if (spaceIds.length === 0) return;
      }
      const hooks = (await prisma.finFirmWebhook.findMany({ where: { active: true, ...(spaceIds ? { spaceId: { in: spaceIds } } : {}), space: { active: true } } })).filter((h) => Array.isArray(h.events) && h.events.includes(event));
      for (const hook of hooks) {
        const eventId = randomUUID();
        const payload = { id: eventId, event, createdAt: new Date().toISOString(), entityId: businessId, data };
        const delivery = await prisma.finFirmWebhookDelivery.create({ data: { webhookId: hook.id, eventId, event, businessId, payload } });
        await attempt(prisma, delivery, hook);
      }
    } catch (err) {
      console.warn('firm webhook dispatch failed', event, err?.message);
    }
  });
}
