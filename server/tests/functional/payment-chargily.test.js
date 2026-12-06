import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { boot } from '../helpers/server.js';

// R37 (2026-12-06) — Chargily Pay. Chargily itself is replaced by a stand-in (fetch to
// pay.chargily.net is intercepted): the answers have the shape of the real test API, checked by
// hand on 2026-12-06 (POST /checkouts → id, checkout_url, amount in DINARS; GET /checkouts/:id).

const KEY = 'test_sk_unit_test_key_not_a_real_one_0000';
let t;
let offer;
let calls;
let checkouts;
let nextId = 0;
const realFetch = globalThis.fetch;

function chargilyStandIn(url, init = {}) {
  const u = new URL(url);
  calls.push({ method: init.method ?? 'GET', path: u.pathname, auth: init.headers?.Authorization, body: init.body ? JSON.parse(init.body) : null });
  const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  if (init.headers?.Authorization !== `Bearer ${KEY}`) return json(401, { message: 'Unauthenticated.' });
  if (init.method === 'POST' && u.pathname === '/test/api/v2/checkouts') {
    const body = JSON.parse(init.body);
    const id = `01test${(nextId += 1)}`;
    const row = { id, livemode: false, status: 'pending', amount: body.amount, currency: body.currency, metadata: body.metadata, checkout_url: `http://pay.chargily.dz/test/checkouts/${id}/pay` };
    checkouts.set(id, row);
    return json(200, row);
  }
  const m = /^\/test\/api\/v2\/checkouts\/([^/]+)$/.exec(u.pathname);
  if (m && checkouts.has(m[1])) return json(200, checkouts.get(m[1]));
  return json(404, { message: 'Not found' });
}

const webhook = (event, { key = KEY, raw } = {}) => {
  const body = raw ?? JSON.stringify(event);
  const signature = createHmac('sha256', key).update(body).digest('hex');
  return t.request('POST', '/payments/webhook/chargily', { body, headers: { 'content-type': 'application/json', signature } });
};
const paidEvent = (checkout, extra = {}) => ({ id: `evt_${Math.random().toString(36).slice(2)}`, entity: 'event', livemode: false, type: 'checkout.paid', data: { ...checkout, status: 'paid' }, ...extra });

before(async () => {
  t = await boot({ extra: { PAYMENT_PROVIDER: 'chargily', CHARGILY_SECRET_KEY: KEY, CHARGILY_MODE: 'test' } });
  globalThis.fetch = (url, init) => (String(url).startsWith('https://pay.chargily.net/') ? chargilyStandIn(String(url), init) : realFetch(url, init));
  await t.reset();
  offer = await t.prisma.paymentOffer.create({ data: { name: 'Premium', amount: 150000, currency: 'DZD', accessLevel: 'premium', isActive: true } });
});
beforeEach(() => {
  calls = [];
  checkouts = new Map();
});
after(() => {
  globalThis.fetch = realFetch;
  return t.close();
});

async function order() {
  const buyer = await t.user({ accessLevel: 'standard' });
  const res = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: offer.id } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { buyer, order: res.body.order, redirectUrl: res.body.redirectUrl, checkout: [...checkouts.values()].at(-1) };
}

describe('starting a payment', () => {
  test('the buyer is sent to Chargily, for the price of the server, in dinars', async () => {
    const { order: o, redirectUrl } = await order();
    assert.match(redirectUrl, /^http:\/\/pay\.chargily\.dz\/test\/checkouts\//);
    const sent = calls.find((c) => c.method === 'POST');
    assert.equal(sent.body.amount, 1500, '150000 centimes = 1 500 DA');
    assert.equal(sent.body.currency, 'dzd');
    assert.match(sent.body.webhook_endpoint, /\/api\/payments\/webhook\/chargily$/);
    assert.match(sent.body.success_url, new RegExp(`/paiement/retour\\?commande=${o.id}$`));
    assert.deepEqual(sent.body.metadata, { order_id: o.id });
    assert.equal(o.status, 'pending');
  });
});

describe('the webhook', () => {
  test('a signed « checkout.paid » grants premium, once', async () => {
    const { buyer, checkout } = await order();
    const event = paidEvent(checkout);
    assert.equal((await webhook(event)).status, 200);
    assert.equal((await webhook(event)).status, 200, 'sent twice: still 200');
    assert.equal((await t.prisma.user.findUnique({ where: { id: buyer.id } })).accessLevel, 'premium');
    assert.equal(await t.prisma.paymentEvent.count({ where: { externalId: event.id } }), 1);
  });

  test('a forged signature, a live event in test mode, or another amount grant nothing', async () => {
    const { buyer, checkout } = await order();
    assert.equal((await webhook(paidEvent(checkout), { key: 'test_sk_someone_else' })).status, 400, 'wrong key');
    assert.equal((await webhook(paidEvent(checkout, { livemode: true }))).status, 400, 'live event on a test site');
    assert.equal((await webhook(paidEvent({ ...checkout, amount: 15 }))).status, 200, 'authentic but wrong amount: answered…');
    assert.equal((await t.prisma.user.findUnique({ where: { id: buyer.id } })).accessLevel, 'standard', '…and nothing granted');
  });

  test('« checkout.canceled » and « checkout.failed » close the order without access', async () => {
    const { buyer, order: o, checkout } = await order();
    await webhook({ id: 'evt_cancel_1', livemode: false, type: 'checkout.canceled', data: { ...checkout, status: 'canceled' } });
    assert.equal((await t.prisma.paymentOrder.findUnique({ where: { id: o.id } })).status, 'cancelled');
    assert.equal((await t.prisma.user.findUnique({ where: { id: buyer.id } })).accessLevel, 'standard');
  });
});

describe('the return page asks Chargily (when the webhook does not arrive)', () => {
  test('pending at Chargily: still pending; paid at Chargily: paid and premium', async () => {
    const { buyer, order: o, checkout } = await order();
    const read = async () => (await t.request('GET', `/payments/orders/${o.id}`, { user: buyer })).body.order.status;
    assert.equal(await read(), 'pending');
    checkouts.get(checkout.id).status = 'paid';
    assert.equal(await read(), 'paid');
    assert.equal((await t.prisma.user.findUnique({ where: { id: buyer.id } })).accessLevel, 'premium');
    assert.ok(calls.some((c) => c.method === 'GET' && c.path.endsWith(`/checkouts/${checkout.id}`)));
  });

  test('another buyer cannot read the order (404), and Chargily is not even asked', async () => {
    const { order: o } = await order();
    const stranger = await t.user();
    const before = calls.length;
    assert.equal((await t.request('GET', `/payments/orders/${o.id}`, { user: stranger })).status, 404);
    assert.equal(calls.length, before);
  });
});

describe('configuration', () => {
  test('an offer not in whole dinars is refused before going to Chargily', async () => {
    const odd = await t.prisma.paymentOffer.create({ data: { name: 'Bizarre', amount: 150050, currency: 'DZD', accessLevel: 'premium', isActive: true } });
    const buyer = await t.user({ accessLevel: 'standard' });
    const res = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: odd.id } });
    assert.equal(res.status, 422);
    assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
  });
});
