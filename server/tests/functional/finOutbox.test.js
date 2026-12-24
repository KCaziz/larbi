import '../helpers/setup-env.js';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { boot } from '../helpers/server.js';
import { backoffMs, dispatchOutbox } from '../../src/services/finOutbox.service.js';

// SRV-0005, 0030, 0033, 0045, 0102, 0145, 0166 (2026-12-24): the durable event queue, the event feed and the signed webhooks.

let t;
let realFetch;
let calls;
let answer;
before(async () => {
  t = await boot();
  realFetch = globalThis.fetch;
});
beforeEach(async () => {
  await t.reset();
  calls = [];
  answer = () => 200;
  // Only the webhook address is caught; every other call (the test client) goes through.
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith('https://93.184.216.34/')) {
      calls.push({ url: String(url), headers: init.headers, body: init.body });
      return new Response(null, { status: answer(calls.length) });
    }
    return realFetch(url, init);
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});
after(() => t.close());

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
  const businessId = created.body.entreprise.id;
  const headers = { 'X-Organisation': businessId };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  return { owner, businessId, call };
}

describe('the durable event queue', () => {
  test('every journaled action has its event, in order, with its object, version, actor and source; the feed reads it by cursor', async () => {
    const { owner, businessId, call } = await setUp();
    const contact = (await call('POST', '/tiers', { kind: 'client', name: 'Atlas' })).body;
    const id = contact.tiers?.id ?? contact.contact?.id;
    assert.ok(id, JSON.stringify(contact).slice(0, 200));
    await call('PUT', `/tiers/${id}`, { kind: 'client', name: 'Atlas SARL' });
    const journals = await t.prisma.finOrganizationJournal.count({ where: { businessId } });
    const events = await t.prisma.finOutboxEvent.count({ where: { businessId } });
    assert.equal(events, journals, 'never a journal line without its event');

    const feed = (await call('GET', '/evenements')).body;
    assert.ok(feed.evenements.length >= 1);
    const seqs = feed.evenements.map((e) => e.seq);
    assert.deepEqual(seqs, [...seqs].sort((a, b) => a - b), 'in order');
    const onContact = feed.evenements.filter((e) => e.objet.id === id);
    if (onContact.length >= 2) assert.deepEqual(onContact.map((e) => e.version), onContact.map((_, i) => i + 1), 'the version is the rank on the object');
    assert.ok(feed.evenements.every((e) => e.id && e.le && e.source.journal), 'stable id, date and source');
    assert.ok(feed.evenements.some((e) => e.acteur === owner.id));
    const next = (await call('GET', `/evenements?apres=${feed.suivant}`)).body;
    assert.deepEqual([next.evenements.length, next.fin], [0, true], 'nothing after the last cursor');
    const one = (await call('GET', '/evenements?taille=1')).body;
    assert.equal(one.evenements.length, 1);
    assert.equal(one.fin, false);
  });

  test('a rolled-back action leaves no event', async () => {
    const { businessId } = await setUp();
    const before = await t.prisma.finOutboxEvent.count();
    const { journal } = await import('../../src/services/finOrganization.service.js');
    await assert.rejects(
      t.prisma.$transaction(async (tx) => {
        await journal(tx, { businessId, actorId: null, action: 'test.rolledBack', objectType: 'test', objectId: 'x' });
        throw new Error('stop');
      }),
    );
    assert.equal(await t.prisma.finOutboxEvent.count(), before);
  });
});

describe('the signed webhooks', () => {
  test('owner only; https public only; the secret is shown once; each event is sent once, signed, with its idempotency key', async () => {
    const { businessId, call } = await setUp();
    const reader = await t.adult();
    const invited = await call('POST', '/membres', { email: reader.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: reader });
    assert.equal((await call('POST', '/webhooks', { url: 'https://93.184.216.34/hook' }, reader)).status, 403);
    for (const url of ['http://93.184.216.34/hook', 'https://127.0.0.1/hook', 'https://10.0.0.5/hook']) assert.equal((await call('POST', '/webhooks', { url })).status, 422, url);

    const made = await call('POST', '/webhooks', { url: 'https://93.184.216.34/hook', actions: ['contact'] });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const secret = made.body.secret;
    assert.match(secret, /^whsec_/);
    const stored = await t.prisma.finBusinessWebhook.findFirst({ where: { businessId } });
    assert.notEqual(stored.secret, secret, 'never kept in clear');
    assert.equal((await call('GET', '/webhooks')).body.webhooks[0].secret, undefined);

    await dispatchOutbox(t.prisma); // what happened before is published to no one
    calls = [];
    await call('POST', '/tiers', { kind: 'client', name: 'Sahel' });
    await call('POST', '/membres', { email: 'autre@example.com', role: 'finance_manager' }); // not asked for
    await dispatchOutbox(t.prisma);
    assert.equal(calls.length, 1, 'only the actions asked for');
    const body = JSON.parse(calls[0].body);
    assert.match(body.action, /^contact/);
    assert.equal(calls[0].headers['idempotency-key'], body.id);
    const [, at, sig] = calls[0].headers['x-fincludia-signature'].match(/^t=(\d+),v1=([0-9a-f]+)$/);
    assert.equal(sig, createHmac('sha256', secret).update(`${at}.${calls[0].body}`).digest('hex'), 'the receiver checks the signature');
    assert.equal(body.nom, undefined);
    assert.equal(JSON.stringify(body).includes('Sahel'), false, 'references only, never the content');

    await dispatchOutbox(t.prisma);
    assert.equal(calls.length, 1, 'never sent twice');
    const list = (await call('GET', '/webhooks')).body;
    assert.equal(list.envois[0].statut, 'ok');
  });

  test('a failure is tried again later, in order; after 8 tries it is given up, then replayed by hand; a revoked address receives nothing', async () => {
    const { call } = await setUp();
    await call('POST', '/webhooks', { url: 'https://93.184.216.34/hook', actions: ['contact'] });
    await dispatchOutbox(t.prisma);
    answer = () => 500;
    calls = [];
    await call('POST', '/tiers', { kind: 'client', name: 'Un' });
    await call('POST', '/tiers', { kind: 'client', name: 'Deux' });
    let now = new Date();
    await dispatchOutbox(t.prisma, now);
    assert.equal(calls.length, 1, 'one at a time per address: the second waits for the first');
    await dispatchOutbox(t.prisma, now);
    assert.equal(calls.length, 1, 'not before its delay');
    let list = (await call('GET', '/webhooks')).body;
    const first = list.envois.find((e) => e.essais === 1);
    assert.equal(first.statut, 'pending');
    assert.equal(new Date(first.prochainEssai).getTime() - now.getTime(), backoffMs(1));

    for (let i = 1; i < 8; i += 1) {
      now = new Date(now.getTime() + backoffMs(i) + 1000);
      await dispatchOutbox(t.prisma, now);
    }
    list = (await call('GET', '/webhooks')).body;
    const given = list.envois.find((e) => e.statut === 'abandoned');
    assert.ok(given, JSON.stringify(list.envois));
    assert.equal(given.essais, 8);
    const firstSeq = Math.min(...list.envois.map((e) => e.seq));
    assert.equal(given.seq, firstSeq, 'the oldest first');

    answer = () => 204;
    now = new Date(now.getTime() + 1000);
    await dispatchOutbox(t.prisma, now);
    list = (await call('GET', '/webhooks')).body;
    assert.equal(list.envois.find((e) => e.seq !== firstSeq).statut, 'ok', 'the next one goes once the first is given up');

    const replay = await call('POST', `/webhooks/${given.webhookId}/envois/${given.id}/rejouer`, {});
    assert.equal(replay.status, 200, JSON.stringify(replay.body));
    await dispatchOutbox(t.prisma, new Date(now.getTime() + 1000));
    list = (await call('GET', '/webhooks')).body;
    assert.ok(list.envois.every((e) => e.statut === 'ok'));
    const delivered = list.envois.find((e) => e.id === given.id);
    assert.equal((await call('POST', `/webhooks/${given.webhookId}/envois/${delivered.id}/rejouer`, {})).status, 409);

    assert.equal((await call('DELETE', `/webhooks/${given.webhookId}`)).status, 200);
    calls = [];
    await call('POST', '/tiers', { kind: 'client', name: 'Trois' });
    await dispatchOutbox(t.prisma, new Date(now.getTime() + 5000));
    assert.equal(calls.length, 0, 'a revoked address receives nothing');
  });
});
