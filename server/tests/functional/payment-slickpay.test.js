import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 2026-12-31 — Slick Pay. Slick Pay itself is replaced by a stand-in (fetch to devapi.slick-pay.com is intercepted): the
// answers have the shape of their real test server, read by hand on 2026-12-31 (POST users/invoices → success, id, url on
// satim.slick-pay.com, amount in DINARS; GET users/invoices/:id → success, completed, data with amount « 1,500.00 »).

const KEY = '58|unitTestKeyNotARealOne0000000000000000';
let t;
let offer;
let calls;
let invoices;
let nextId = 394000;
const realFetch = globalThis.fetch;
// Loaded after boot(): the provider reads the settings boot() gives (PAYMENT_PROVIDER=slickpay and its key).
let orderToken;
let toCentimes;

function slickpayStandIn(url, init = {}) {
  const u = new URL(url);
  calls.push({ method: init.method ?? 'GET', path: u.pathname, auth: init.headers?.Authorization, body: init.body ? JSON.parse(init.body) : null });
  const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
  if (init.headers?.Authorization !== `Bearer ${KEY}`) return json(401, { message: 'Unauthenticated.' });
  if (init.method === 'POST' && u.pathname === '/api/v2/users/invoices') {
    const body = JSON.parse(init.body);
    const id = (nextId += 1);
    const amount = Number(body.amount).toLocaleString('en-US', { minimumFractionDigits: 2 });
    invoices.set(String(id), { id, completed: 0, status: 'Initié', amount, meta_data: { callback: body.webhook_url, webhook_meta_data: body.webhook_meta_data } });
    return json(200, { success: 1, message: 'Facture créée avec succès.', id, invoice: { id }, url: `https://satim.slick-pay.com/payment/08${id}ABCD` });
  }
  const m = /^\/api\/v2\/users\/invoices\/(\d+)$/.exec(u.pathname);
  if (m && invoices.has(m[1])) {
    const row = invoices.get(m[1]);
    return json(200, { success: 1, completed: row.completed, data: row });
  }
  return json(404, { success: 0, message: 'Transaction introuvable.' });
}

const paidAtSlickPay = (id) => Object.assign(invoices.get(String(id)), { completed: 1, status: 'Accomplie' });
const notify = (body, { form = false } = {}) =>
  t.request('POST', '/payments/webhook/slickpay', {
    body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
    headers: { 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
  });

before(async () => {
  t = await boot({ extra: { PAYMENT_PROVIDER: 'slickpay', SLICKPAY_PUBLIC_KEY: KEY, SLICKPAY_MODE: 'test' } });
  ({ orderToken, toCentimes } = await import('../../src/services/payments/providers/slickpay.js'));
  globalThis.fetch = (url, init) => (String(url).startsWith('https://devapi.slick-pay.com/') ? slickpayStandIn(String(url), init) : realFetch(url, init));
  await t.reset();
  offer = await t.prisma.paymentOffer.create({ data: { name: 'Premium', amount: 150000, currency: 'DZD', accessLevel: 'premium', isActive: true } });
});
beforeEach(() => {
  calls = [];
  invoices = new Map();
});
after(() => {
  globalThis.fetch = realFetch;
  return t.close();
});

async function order() {
  const buyer = await t.user({ accessLevel: 'standard' });
  const res = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: offer.id } });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  const invoiceId = [...invoices.keys()].at(-1);
  return { buyer, order: res.body.order, redirectUrl: res.body.redirectUrl, invoiceId };
}
const accessOf = async (buyer) => (await t.prisma.user.findUnique({ where: { id: buyer.id } })).accessLevel;

describe('starting a payment', () => {
  test('the buyer is sent to the SATIM page of Slick Pay, for the price of the server, in dinars', async () => {
    const { order: o, redirectUrl } = await order();
    assert.match(redirectUrl, /^https:\/\/satim\.slick-pay\.com\/payment\//);
    const sent = calls.find((c) => c.method === 'POST');
    assert.equal(sent.auth, `Bearer ${KEY}`);
    assert.equal(sent.body.amount, 1500, '150000 centimes = 1 500 DA');
    assert.deepEqual(sent.body.items, [{ name: 'Premium', price: 1500, quantity: 1 }]);
    assert.ok(sent.body.firstname && sent.body.lastname);
    assert.match(sent.body.url, new RegExp(`/paiement/retour\\?commande=${o.id}$`));
    assert.match(sent.body.webhook_url, /\/api\/payments\/webhook\/slickpay$/);
    assert.deepEqual(sent.body.webhook_meta_data, { order_id: o.id, token: orderToken(o.id) });
    assert.equal(o.status, 'pending');
  });

  test('an offer not in whole dinars is refused before going to Slick Pay', async () => {
    const odd = await t.prisma.paymentOffer.create({ data: { name: 'Bizarre', amount: 150050, currency: 'DZD', accessLevel: 'premium', isActive: true } });
    const buyer = await t.user({ accessLevel: 'standard' });
    const res = await t.request('POST', '/payments/orders', { user: buyer, json: { offerId: odd.id } });
    assert.equal(res.status, 422);
    assert.equal(calls.filter((c) => c.method === 'POST').length, 0);
  });
});

describe('the return page asks Slick Pay', () => {
  test('not paid at Slick Pay: still pending; paid at Slick Pay: paid and premium', async () => {
    const { buyer, order: o, invoiceId } = await order();
    const read = async () => (await t.request('GET', `/payments/orders/${o.id}`, { user: buyer })).body.order.status;
    assert.equal(await read(), 'pending');
    assert.equal(await accessOf(buyer), 'standard');
    paidAtSlickPay(invoiceId);
    assert.equal(await read(), 'paid');
    assert.equal(await accessOf(buyer), 'premium');
    assert.ok(calls.some((c) => c.method === 'GET' && c.path.endsWith(`/users/invoices/${invoiceId}`)));
  });
});

describe('the webhook (a hint only: Slick Pay is always asked back)', () => {
  test('with our token and a paid invoice: premium, once — JSON or form', async () => {
    const { buyer, order: o, invoiceId } = await order();
    paidAtSlickPay(invoiceId);
    const body = { success: 1, id: invoiceId, meta_data: { order_id: o.id, token: orderToken(o.id) } };
    assert.equal((await notify(body)).status, 200);
    assert.equal((await notify({ success: '1', id: invoiceId, 'meta_data[order_id]': o.id, 'meta_data[token]': orderToken(o.id) }, { form: true })).status, 200, 'sent twice, as a form: still 200');
    assert.equal(await accessOf(buyer), 'premium');
    assert.equal(await t.prisma.paymentEvent.count({ where: { orderId: o.id } }), 1, 'applied once');
  });

  test('a notification saying « paid » grants nothing while Slick Pay says the invoice is not paid', async () => {
    const { buyer, order: o, invoiceId } = await order();
    const res = await notify({ success: 1, completed: 1, id: invoiceId, meta_data: { order_id: o.id, token: orderToken(o.id) } });
    assert.equal(res.status, 400);
    assert.equal(await accessOf(buyer), 'standard');
  });

  test('without our token, with another order’s token, or a bad body: refused, and Slick Pay is not even asked', async () => {
    const { buyer, order: o, invoiceId } = await order();
    paidAtSlickPay(invoiceId);
    const before = calls.length;
    assert.equal((await notify({ success: 1, id: invoiceId, meta_data: { order_id: o.id } })).status, 400);
    assert.equal((await notify({ success: 1, id: invoiceId, meta_data: { order_id: o.id, token: orderToken('another-order') } })).status, 400);
    assert.equal((await notify({ success: 1, id: '../etc', meta_data: { order_id: o.id, token: orderToken(o.id) } })).status, 400);
    assert.equal((await t.request('POST', '/payments/webhook/slickpay', { body: 'not json at all', headers: { 'content-type': 'text/plain' } })).status, 400);
    assert.equal(calls.length, before);
    assert.equal(await accessOf(buyer), 'standard');
  });

  test('another amount at Slick Pay grants nothing', async () => {
    const { buyer, order: o, invoiceId } = await order();
    Object.assign(paidAtSlickPay(invoiceId), { amount: '15.00' });
    assert.equal((await notify({ success: 1, id: invoiceId, meta_data: { order_id: o.id, token: orderToken(o.id) } })).status, 200);
    assert.equal(await accessOf(buyer), 'standard');
  });
});

test('Slick Pay amounts (« 15,000.00 ») come back to centimes', () => {
  assert.equal(toCentimes('15,000.00'), 1500000);
  assert.equal(toCentimes('1,500.00'), 150000);
  assert.equal(toCentimes(2548.42), 254842);
  assert.equal(toCentimes(''), null);
  assert.equal(toCentimes('abc'), null);
});
