import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt REC-164 to 166 (R61-7, 2026-12-22): the search of an accounting firm — its clients, pieces, anomalies and
// reviews, only on the mandates the member sees.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const firmPath = (space, rest = '') => `/fin/partenaire/espaces/${space.id}/cabinet${rest}`;

async function firm(name = 'Cabinet Benali') {
  const admin = await t.admin();
  const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name, kind: 'accounting' } })).body.espace;
  const people = {};
  for (const role of ['manager', 'controller', 'member']) {
    people[role] = await t.adult();
    const added = await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: people[role].email, role } });
    assert.equal(added.status, 201, JSON.stringify(added.body).slice(0, 200));
  }
  return { space, ...people };
}

async function company(name = 'Atelier Kaci') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name, currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201);
  return { owner, as: { ...PRO, 'X-Organisation': created.body.entreprise.id }, org: created.body.entreprise };
}

const mandate = (c, f, scope = {}) =>
  t.request('POST', '/fin/entreprise/cabinets/mandats', {
    user: c.owner,
    headers: c.as,
    json: { spaceId: f.space.id, documents: true, finance: true, financing: true, purpose: 'Tenue et révision 2026', consent: true, ...scope },
  });


describe('the search of the firm (REC-164 to 166)', () => {
  test('finds a client and its pieces, narrows by period and status, never shows another firm’s client', async () => {
    const f = await firm();
    const c = await company('Atelier Kaci');
    const granted = (await mandate(c, f)).body.mandat;
    await t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: granted.id, period: '2026-10', kind: 'invoice', label: 'Facture fournisseur octobre' } });
    await t.request('POST', firmPath(f.space, '/pieces'), { user: f.manager, json: { mandateId: granted.id, period: '2026-09', kind: 'bank', label: 'Relevé bancaire septembre' } });
    const other = await firm('Cabinet Haddad');
    const d = await company('Boulangerie Zitouni');
    assert.equal((await mandate(d, other)).status, 201);

    const search = (qs, user = f.manager, space = f.space) => t.request('GET', firmPath(space, `/recherche?${qs}`), { user });
    const client = (await search('q=kaci')).body.resultats;
    assert.deepEqual(client.map((r) => r.type), ['client', 'piece', 'piece'], 'the client, then its pieces');
    assert.equal(client[0].mandateId, granted.id);
    assert.equal((await search('q=kaci&type=client')).body.total, 1);
    assert.equal((await search('q=relev')).body.total, 1);
    assert.equal((await search('q=atelier&type=piece&periode=2026-10')).body.resultats[0].titre, 'Facture fournisseur octobre', 'a piece found by its client, in the month');
    assert.equal((await search('q=facture&statut=validated')).body.total, 0, 'the status narrows');
    assert.equal((await search('q=zitouni')).body.total, 0, 'another firm’s client is never found');
    assert.equal((await search('q=k')).status, 400);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await search('q=kaci', stranger)).status), 'only a member of the firm');
  });
});
