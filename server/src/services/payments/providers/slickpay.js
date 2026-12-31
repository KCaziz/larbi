import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../../config/env.js';
import { PAYMENT_EVENT } from '../../../constants/payments.js';
import { HttpError } from '../../../utils/httpError.js';

// Slick Pay API v2 (2026-12-31): CIB and EDAHABIA cards through SATIM, in Algerian dinars only. From their documentation
// (developers.slick-pay.com, quick integration guide and invoice pages) and checked against their test server:
//   - POST users/invoices (amount, account, firstname, lastname, items, url, webhook_*) → { success, id, url }: `url` is the
//     SATIM payment page the buyer is sent to;
//   - GET users/invoices/{id} → { success, completed, data: { … } }: « completed » (or data.payment_status « paid ») is the
//     only thing we trust for « paid »;
//   - authentication: « Authorization: Bearer <public key> » (the key stays on the server, never in the browser).
// The webhook carries no signature we can check, so it is only a hint: it must hold the token we put in its metadata
// (an HMAC of the order with our key), and even then the invoice is asked to Slick Pay before anything is granted.
// Amounts: our offers are stored in centimes; Slick Pay counts in dinars. No refund API: a refund is done in their dashboard.

const BASE = { test: 'https://devapi.slick-pay.com/api/v2', live: 'https://prodapi.slick-pay.com/api/v2' };
const INVOICE_ID = /^\d{1,18}$/;
const PAY_PAGE = /^https:\/\/([a-z0-9-]+\.)*slick-pay\.com\//;

const base = () => BASE[env.slickpayMode];

async function call(method, path, body) {
  let response;
  try {
    response = await fetch(`${base()}/${path}`, {
      method,
      headers: { Authorization: `Bearer ${env.slickpayPublicKey}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new HttpError(502, 'The payment provider cannot be reached', { reason: 'provider_unreachable' });
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    // Never the key, never the whole answer: only the status, for the server log.
    console.error(`[slickpay] ${method} ${path.replace(/\d+/g, ':id')} → ${response.status}`);
    throw new HttpError(502, 'The payment provider refused the request', { reason: 'provider_error' });
  }
  return data;
}

// Our centimes → Slick Pay dinars (whole dinars only).
export function toDinars(amount, currency) {
  if (String(currency).toUpperCase() !== 'DZD') throw new HttpError(422, 'Slick Pay accepts Algerian dinars only', { reason: 'currency' });
  if (amount % 100 !== 0) throw new HttpError(422, 'Whole dinars only', { reason: 'amount' });
  return amount / 100;
}

// Slick Pay writes amounts as text with a thousands separator (« 15,000.00 »): back to centimes.
export function toCentimes(value) {
  const n = Number(String(value ?? '').replace(/[,\s]/g, ''));
  return Number.isFinite(n) && String(value ?? '').trim() !== '' ? Math.round(n * 100) : null;
}

/** The token our webhook must carry back: it proves the notification is about an order we created. */
export function orderToken(orderId) {
  return createHmac('sha256', `slickpay-webhook:${env.slickpayPublicKey}`).update(String(orderId)).digest('hex');
}

const sameToken = (a, b) => {
  const x = Buffer.from(String(a ?? ''));
  const y = Buffer.from(String(b ?? ''));
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

function splitName(user) {
  const first = (user?.firstName ?? '').trim();
  const last = (user?.lastName ?? '').trim();
  if (first && last) return [first, last];
  const parts = String(user?.name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return [parts[0], parts.slice(1).join(' ')];
  const one = first || last || parts[0] || 'Client';
  return [one, one];
}

// The body of a notification: JSON, or a form (a PHP-style « meta_data[order_id]=… »).
function readBody(rawBody) {
  const text = rawBody.toString('utf8');
  try {
    const json = JSON.parse(text);
    if (json && typeof json === 'object') return json;
  } catch {
    // not JSON
  }
  const form = new URLSearchParams(text);
  const out = { meta_data: {} };
  for (const [key, value] of form) {
    const m = /^(?:webhook_)?meta_data\[([a-z_]+)\]$/.exec(key);
    if (m) out.meta_data[m[1]] = value;
    else out[key] = value;
  }
  return out;
}

export const slickpayProvider = {
  name: 'slickpay',
  currencies: ['DZD'],

  async createCheckout({ order, offer, user }) {
    const dinars = toDinars(order.amount, order.currency);
    const [firstname, lastname] = splitName(user);
    const back = `${env.publicUrl}/paiement/retour?commande=${order.id}`;
    const token = orderToken(order.id);
    const invoice = await call('POST', 'users/invoices', {
      amount: dinars,
      ...(env.slickpayAccount ? { account: env.slickpayAccount } : {}),
      firstname: firstname.slice(0, 60),
      lastname: lastname.slice(0, 60),
      email: user?.email,
      address: 'Algérie',
      items: [{ name: String(offer?.name ?? 'Premium').slice(0, 120), price: dinars, quantity: 1 }],
      url: back,
      webhook_url: `${env.publicUrl}/api/payments/webhook/slickpay`,
      webhook_signature: token,
      webhook_meta_data: { order_id: order.id, token },
      note: `Commande ${order.id}`,
    });
    const id = String(invoice?.id ?? '');
    if (!invoice?.success || !INVOICE_ID.test(id) || !PAY_PAGE.test(String(invoice.url ?? ''))) {
      throw new HttpError(502, 'Unexpected answer of the payment provider', { reason: 'provider_error' });
    }
    return { reference: id, redirectUrl: invoice.url };
  },

  // The webhook is only a hint (no signature to check): it must carry our token, then Slick Pay itself is asked.
  async verifyNotification(rawBody) {
    let body;
    try {
      body = readBody(rawBody);
    } catch {
      return null;
    }
    const meta = body?.meta_data ?? body?.webhook_meta_data ?? {};
    const reference = String(body?.id ?? body?.invoice_id ?? '');
    if (!INVOICE_ID.test(reference) || !meta.order_id || !sameToken(meta.token ?? body?.webhook_signature, orderToken(meta.order_id))) return null;
    try {
      return await slickpayProvider.fetchCheckout(reference);
    } catch {
      return null;
    }
  },

  // Asked by the return page while an order is pending, and by the webhook: what Slick Pay says of the invoice.
  async fetchCheckout(reference) {
    if (!INVOICE_ID.test(String(reference))) return null;
    const answer = await call('GET', `users/invoices/${reference}`);
    const data = answer?.data && typeof answer.data === 'object' ? answer.data : {};
    const paid = data.payment_status === 'paid' || Number(answer?.completed) === 1 || Number(data.completed) === 1;
    if (!paid) return null; // not paid yet: still waiting — Slick Pay gives no failed state
    if (data.id !== undefined && String(data.id) !== String(reference)) return null;
    return {
      externalId: `check_slickpay_${reference}_paid`,
      type: PAYMENT_EVENT.SUCCEEDED,
      reference: String(reference),
      amount: toCentimes(data.amount),
      currency: 'DZD',
    };
  },
};
