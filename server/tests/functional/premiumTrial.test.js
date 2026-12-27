import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// 27/12: the free premium trial given at registration (set by the administrator
// in the payments section), and the offers in several languages and currencies.

let t;
let admin;

const body = (over = {}) => ({
  firstName: 'Léa',
  lastName: 'Martin',
  identity: { companyCreated: false, profile: { residence: 'resident', wilaya: '16 — Alger', activityNature: 'services', annualRevenue: 0, headcount: 0, holderSocial: 'aucun', profession: 'Consultant', stage: 'idee', tradeFlow: 'import', projectKind: 'creation', firmKind: 'expert_comptable' } },
  email: `essai-${Math.random().toString(36).slice(2)}@example.com`,
  password: 'motdepasse-solide',
  accountType: 'pme',
  ...over,
});
const register = async () => {
  const res = await t.request('POST', '/auth/register', { json: body() });
  assert.equal(res.status, 201, res.text);
  return res.body.user;
};

before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  admin = await t.admin();
});
after(() => t.close());

describe('free trial', () => {
  test('without a setting there is no trial: a new account is standard', async () => {
    const got = await t.request('GET', '/admin/payments/essai', { user: admin });
    assert.equal(got.status, 200);
    assert.equal(got.body.days, 0);
    const user = await register();
    assert.equal(user.accessLevel, 'standard');
    assert.equal(user.premiumSource, null);
    assert.equal(user.trialEndsAt, null);
  });

  test('the administrator sets 14 days: a new account is premium on trial until its end date, its stored level stays standard', async () => {
    const put = await t.request('PUT', '/admin/payments/essai', { user: admin, json: { days: 14 } });
    assert.equal(put.status, 200, put.text);
    assert.equal(put.body.days, 14);
    const before = Date.now();
    const user = await register();
    assert.equal(user.accessLevel, 'premium');
    assert.equal(user.premiumSource, 'trial');
    const days = (new Date(user.trialEndsAt) - before) / 86400000;
    assert.ok(days > 13.9 && days < 14.1, String(days));
    const stored = await t.prisma.user.findUnique({ where: { id: user.id } });
    assert.equal(stored.accessLevel, 'standard');
  });

  test('a trial that ended gives nothing back: the account is standard again', async () => {
    await t.request('PUT', '/admin/payments/essai', { user: admin, json: { days: 7 } });
    const user = await register();
    await t.prisma.user.update({ where: { id: user.id }, data: { trialEndsAt: new Date(Date.now() - 1000) } });
    const me = await t.request('GET', '/auth/me', { user: await t.prisma.user.findUnique({ where: { id: user.id } }) });
    assert.equal(me.status, 200, me.text);
    assert.equal(me.body.user.accessLevel, 'standard');
    assert.equal(me.body.user.premiumSource, null);
  });

  test('an account on trial can still buy premium', async () => {
    await t.request('PUT', '/admin/payments/essai', { user: admin, json: { days: 7 } });
    const offer = await t.request('POST', '/admin/payments/offers', { user: admin, json: { name: 'Accès premium', amount: 250000, currency: 'DZD', isActive: true } });
    assert.equal(offer.status, 201, offer.text);
    const user = await register();
    const order = await t.request('POST', '/payments/orders', { user: await t.prisma.user.findUnique({ where: { id: user.id } }), json: { offerId: offer.body.offer.id } });
    assert.equal(order.status, 201, order.text);
  });

  test('the setting accepts 0 to 365 days only, and only for an administrator', async () => {
    assert.equal((await t.request('PUT', '/admin/payments/essai', { user: admin, json: { days: 400 } })).status, 400);
    assert.equal((await t.request('PUT', '/admin/payments/essai', { user: admin, json: { days: -1 } })).status, 400);
    const someone = await t.user({ name: 'Quelqu’un' });
    assert.equal((await t.request('PUT', '/admin/payments/essai', { user: someone, json: { days: 30 } })).status, 403);
  });
});

describe('offers in three languages', () => {
  test('the translations are kept and sent to visitors; empty ones stay null', async () => {
    const created = await t.request('POST', '/admin/payments/offers', {
      user: admin,
      json: { name: 'Accès premium', description: 'Tout le premium', nameEn: 'Premium access', descriptionEn: 'All of premium', nameAr: 'وصول مميز', amount: 250000, currency: 'DZD', isActive: true },
    });
    assert.equal(created.status, 201, created.text);
    assert.equal(created.body.offer.nameEn, 'Premium access');
    assert.equal(created.body.offer.descriptionAr, null);
    const pub = await t.request('GET', '/payments/offers');
    const offer = pub.body.offers.find((o) => o.id === created.body.offer.id);
    assert.deepEqual(offer.traductions, { en: { name: 'Premium access', description: 'All of premium' }, ar: { name: 'وصول مميز', description: null } });
  });
});
