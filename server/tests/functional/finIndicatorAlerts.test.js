import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// MES-0026, MES-0125, MES-0177 (R60-52, 23/12): an alert on any indicator with the person's own threshold;
// one event per crossing, re-armed when the value comes back, acknowledged once; nothing fires on « non calculé ».

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function pme(publicKey = 'PUB-06') {
  const owner = await t.adult({ spaces: ['professionnel'] });
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': 'professionnel' }, json: { name: 'Org alertes', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const as = { 'X-Espace': 'professionnel', 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  let n = 0;
  const sell = async (amount) => {
    n += 1;
    const r = await call('POST', '/documents', { kind: 'sale', label: `Vente ${n}`, issuedAt: new Date().toISOString(), amountExcl: amount, currency: 'DZD', number: `F-${n}` });
    assert.equal(r.status, 201, JSON.stringify(r.body).slice(0, 200));
  };
  return { call, sell };
}

const find = (body, id) => body.alertes.find((a) => a.id === id);

describe('R60-52 — alerts on any indicator', () => {
  test('fires once on crossing, re-arms when the value comes back, read once', async () => {
    const { call, sell } = await pme();
    await sell(1_000_000);
    const list0 = await call('GET', '/tableaux/alertes');
    assert.equal(list0.status, 200, JSON.stringify(list0.body).slice(0, 300));
    assert.ok(list0.body.indicateurs.some((i) => i.cle === 'ca_et_croissance'));
    assert.equal(list0.body.alertes.length, 0);

    // Not an indicator of this organisation: refused; no default threshold exists.
    assert.equal((await call('POST', '/tableaux/alertes', { indicatorKey: 'inconnu', direction: 'above', threshold: 1 })).status, 400);
    assert.equal((await call('POST', '/tableaux/alertes', { indicatorKey: 'ca_et_croissance', direction: 'above' })).status, 400);

    const below = await call('POST', '/tableaux/alertes', { indicatorKey: 'ca_et_croissance', direction: 'below', threshold: 1_500_000 });
    assert.equal(below.status, 201, JSON.stringify(below.body).slice(0, 200));
    const id = below.body.alerte.id;

    let res = await call('GET', '/tableaux/alertes');
    let a = find(res.body, id);
    assert.equal(a.franchie, true);
    assert.equal(a.valeur, 1_000_000);
    assert.equal(a.evenements.length, 1);
    assert.equal(a.evenements[0].valeur, 1_000_000);
    assert.equal(a.evenements[0].seuil, 1_500_000);
    assert.equal(a.evenements[0].version, 1);
    assert.equal(res.body.nonLues, 1);

    // Still across: no second event.
    res = await call('GET', '/tableaux/alertes');
    assert.equal(find(res.body, id).evenements.length, 1);

    // Acknowledged once; the second acknowledgement keeps the first date.
    const eventId = a.evenements[0].id;
    const read1 = await call('POST', `/tableaux/alertes/${id}/evenements/${eventId}/lu`, {});
    assert.equal(read1.status, 200, JSON.stringify(read1.body).slice(0, 200));
    assert.ok(read1.body.evenement.readAt);
    const read2 = await call('POST', `/tableaux/alertes/${id}/evenements/${eventId}/lu`, {});
    assert.equal(read2.body.evenement.readAt, read1.body.evenement.readAt);
    res = await call('GET', '/tableaux/alertes');
    assert.equal(res.body.nonLues, 0);

    // The value comes back within the threshold: re-armed, no event.
    await sell(1_000_000);
    res = await call('GET', '/tableaux/alertes');
    a = find(res.body, id);
    assert.equal(a.franchie, false);
    assert.equal(a.valeur, 2_000_000);
    assert.equal(a.evenements.length, 1);

    // A new threshold is a new version, evaluated again: it fires with version 2.
    const put = await call('PUT', `/tableaux/alertes/${id}`, { threshold: 3_000_000 });
    assert.equal(put.status, 200, JSON.stringify(put.body).slice(0, 200));
    assert.equal(put.body.alerte.version, 2);
    res = await call('GET', '/tableaux/alertes');
    a = find(res.body, id);
    assert.equal(a.evenements.length, 2);
    assert.equal(a.evenements[0].version, 2);
    assert.equal(a.evenements[0].seuil, 3_000_000);

    // Paused: not evaluated. Deleted: gone.
    assert.equal((await call('PUT', `/tableaux/alertes/${id}`, { active: false })).body.alerte.active, false);
    assert.equal((await call('DELETE', `/tableaux/alertes/${id}`)).status, 200);
    assert.equal((await call('GET', '/tableaux/alertes')).body.alertes.length, 0);
  });

  test('an indicator not computed never fires, and says why', async () => {
    const { call } = await pme();
    // No loan declared: the debt coverage is « non calculé ».
    const created = await call('POST', '/tableaux/alertes', { indicatorKey: 'dscr', direction: 'below', threshold: 1.2 });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const a = find((await call('GET', '/tableaux/alertes')).body, created.body.alerte.id);
    assert.equal(a.valeur, null);
    assert.equal(a.raison, 'notComputed');
    assert.equal(a.franchie, false);
    assert.equal(a.evenements.length, 0);
  });

  // The user's decision (23/12): a figure older than 30 days does not fire.
  test('a value entered for a month over 30 days old does not fire; a recent one does', async () => {
    const { call } = await pme('PUB-07');
    const old = await call('PUT', '/tableaux/saisies', { cle: 'heures_retouche', periode: '2025-01', valeur: 110, unite: 'nombre' });
    assert.equal(old.status, 200, JSON.stringify(old.body).slice(0, 200));
    const created = await call('POST', '/tableaux/alertes', { indicatorKey: 'heures_retouche', direction: 'above', threshold: 100 });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const id = created.body.alerte.id;
    let res = await call('GET', '/tableaux/alertes');
    assert.equal(res.body.ageMaxJours, 30);
    let a = find(res.body, id);
    assert.equal(a.valeur, 110);
    assert.equal(a.raison, 'staleData');
    assert.ok(a.ageDonnee > 30);
    assert.equal(a.evenements.length, 0);

    const month = new Date().toISOString().slice(0, 7);
    assert.equal((await call('PUT', '/tableaux/saisies', { cle: 'heures_retouche', periode: month, valeur: 120, unite: 'nombre' })).status, 200);
    res = await call('GET', '/tableaux/alertes');
    a = find(res.body, id);
    assert.equal(a.raison, null);
    assert.equal(a.evenements.length, 1);
    assert.equal(a.evenements[0].valeur, 120);
  });

  test('another organisation cannot touch the alert', async () => {
    const one = await pme();
    const two = await pme();
    const created = await one.call('POST', '/tableaux/alertes', { indicatorKey: 'dscr', direction: 'below', threshold: 1 });
    assert.equal((await two.call('PUT', `/tableaux/alertes/${created.body.alerte.id}`, { threshold: 2 })).status, 404);
    assert.equal((await two.call('DELETE', `/tableaux/alertes/${created.body.alerte.id}`)).status, 404);
  });
});
