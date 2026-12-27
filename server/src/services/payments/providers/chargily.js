import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../../config/env.js';
import { PAYMENT_EVENT } from '../../../constants/payments.js';
import { HttpError } from '../../../utils/httpError.js';

// Chargily Pay v2 (R37, 2026-12-06): CIB and EDAHABIA cards, in Algerian dinars only.
//   - the buyer is sent to Chargily's hosted page (POST /checkouts → checkout_url);
//   - the result reaches the server by a webhook signed with the SECRET key (header "signature" =
//     hex HMAC-SHA256 of the raw body), never through the browser;
//   - the return page also asks Chargily directly (GET /checkouts/:id, with the secret key): it makes
//     the purchase work even when the webhook cannot reach the server (local tests, a webhook lost).
// Amounts: our offers are stored in centimes; Chargily counts in dinars.
// No subscription and no refund API at Chargily: a refund is done by hand in their dashboard.
const BASE = { test: 'https://pay.chargily.net/test/api/v2', live: 'https://pay.chargily.net/api/v2' };
const EVENTS = {
  'checkout.paid': PAYMENT_EVENT.SUCCEEDED,
  'checkout.failed': PAYMENT_EVENT.FAILED,
  'checkout.canceled': PAYMENT_EVENT.CANCELLED,
  'checkout.expired': PAYMENT_EVENT.CANCELLED,
};
const STATUSES = { paid: PAYMENT_EVENT.SUCCEEDED, failed: PAYMENT_EVENT.FAILED, canceled: PAYMENT_EVENT.CANCELLED, expired: PAYMENT_EVENT.CANCELLED };
const ID = /^[A-Za-z0-9_-]{1,191}$/;

const base = () => BASE[env.chargilyMode];

async function call(method, path, body) {
  let response;
  try {
    response = await fetch(`${base()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.chargilySecretKey}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new HttpError(502, 'The payment provider cannot be reached', { reason: 'provider_unreachable' });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Never the key, never the whole answer: only the status, for the server log.
    console.error(`[chargily] ${method} ${path} → ${response.status}`);
    throw new HttpError(502, 'The payment provider refused the request', { reason: 'provider_error' });
  }
  return data;
}

// Our centimes → Chargily dinars (whole dinars only).
export function toDinars(amount, currency) {
  if (String(currency).toUpperCase() !== 'DZD') throw new HttpError(422, 'Chargily accepts Algerian dinars only', { reason: 'currency' });
  if (amount % 100 !== 0) throw new HttpError(422, 'Whole dinars only', { reason: 'amount' });
  return amount / 100;
}

export const chargilyProvider = {
  name: 'chargily',
  // 27/12: what this provider can take; an offer in another currency cannot be put on sale with it.
  currencies: ['DZD'],

  async createCheckout({ order, user }) {
    const lang = ['fr', 'en', 'ar'].includes(user?.locale) ? user.locale : 'fr';
    const back = `${env.publicUrl}/paiement/retour?commande=${order.id}`;
    const checkout = await call('POST', '/checkouts', {
      amount: toDinars(order.amount, order.currency),
      currency: 'dzd',
      success_url: back,
      failure_url: back,
      webhook_endpoint: `${env.publicUrl}/api/payments/webhook/chargily`,
      locale: lang,
      metadata: { order_id: order.id },
    });
    if (!checkout || !ID.test(String(checkout.id ?? '')) || !/^https?:\/\/pay\.chargily\.(dz|net|com)\//.test(String(checkout.checkout_url ?? ''))) {
      throw new HttpError(502, 'Unexpected answer of the payment provider', { reason: 'provider_error' });
    }
    return { reference: checkout.id, redirectUrl: checkout.checkout_url };
  },

  // The webhook: the normalised event, or null when not authentic. Never throws on bad input.
  verifyNotification(rawBody, headers) {
    const signature = String(headers.signature ?? '');
    if (!/^[a-f0-9]{64}$/.test(signature) || !env.chargilySecretKey) return null;
    const expected = Buffer.from(createHmac('sha256', env.chargilySecretKey).update(rawBody).digest('hex'), 'hex');
    const received = Buffer.from(signature, 'hex');
    if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;
    let event;
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return null;
    }
    const checkout = event?.data;
    const type = EVENTS[event?.type];
    // A test event never counts on the real site, nor the reverse.
    if (!type || typeof event.id !== 'string' || !ID.test(event.id) || Boolean(event.livemode) !== (env.chargilyMode === 'live')) return null;
    if (!checkout || !ID.test(String(checkout.id ?? '')) || !Number.isFinite(Number(checkout.amount))) return null;
    return { externalId: event.id, type, reference: checkout.id, amount: Math.round(Number(checkout.amount) * 100), currency: String(checkout.currency ?? '').toUpperCase() };
  },

  // Asked by the return page while an order is pending: what Chargily says of the checkout.
  async fetchCheckout(reference) {
    if (!ID.test(String(reference))) return null;
    const checkout = await call('GET', `/checkouts/${encodeURIComponent(reference)}`);
    const type = STATUSES[checkout?.status];
    if (!type || checkout.id !== reference || Boolean(checkout.livemode) !== (env.chargilyMode === 'live')) return null;
    return {
      externalId: `check_${reference}_${checkout.status}`.slice(0, 191),
      type,
      reference,
      amount: Math.round(Number(checkout.amount) * 100),
      currency: String(checkout.currency ?? '').toUpperCase(),
    };
  },
};
