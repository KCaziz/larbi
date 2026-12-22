import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-5 (2026-12-22): own contribution and amount to finance on the financing need screen (MES-0128, 0129).

let t;
let call;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Startup Alger', currency: 'DZD', publicKey: 'PUB-05' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
});
after(() => t.close());

const DA = (n) => n * 100;
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString();

describe('R61-5 — financing measures on the need screen', () => {
  test('without a cash plan: not computable, with the reason', async () => {
    const body = (await call('GET', '/besoin-financement?apport=500000')).body;
    assert.equal(body.mesures.apportRelatif.resultat, null);
    assert.equal(body.mesures.apportRelatif.raison, 'noCost');
    assert.equal(body.mesures.besoinAFinancer.resultat, null);
  });

  test('a negative contribution or subsidy is refused', async () => {
    assert.equal((await call('GET', '/besoin-financement?apport=-5')).status, 422);
    assert.equal((await call('GET', '/besoin-financement?subvention=-5')).status, 422);
  });

  test('with a cash plan: the share is contribution ÷ total, the rest is total − contribution; a subsidy counts only once obtained', async () => {
    await call('POST', '/tresorerie/soldes', { observedAt: new Date().toISOString().slice(0, 10), amount: DA(100_000) });
    const bought = await call('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: 'FOUR-1', label: 'Serveurs', issuedAt: inDays(-1), dueAt: inDays(14), currency: 'DZD', lines: [{ label: 'Serveurs', quantity: 1, unitPrice: DA(500_000) }] });
    assert.equal(bought.status, 201, JSON.stringify(bought.body).slice(0, 200));
    const base = `croissance=${DA(1_000_000)}&apport=${DA(300_000)}`;
    const body = (await call('GET', `/besoin-financement?${base}`)).body;
    const total = body.totalAMobiliser;
    assert.ok(total > DA(1_000_000), 'the plan gap is added to the growth spending');
    assert.equal(body.mesures.apportRelatif.resultat, Math.round(((DA(300_000) / total) * 100) * 10) / 1000);
    assert.equal(body.mesures.besoinAFinancer.resultat, total - DA(300_000));
    // A subsidy not obtained is left out and reported.
    const hoped = (await call('GET', `/besoin-financement?${base}&subvention=${DA(200_000)}`)).body;
    assert.equal(hoped.mesures.besoinAFinancer.resultat, total - DA(300_000));
    assert.equal(hoped.mesures.besoinAFinancer.subventionEcartee, DA(200_000));
    // Once obtained it is deducted.
    const sure = (await call('GET', `/besoin-financement?${base}&subvention=${DA(200_000)}&subventionObtenue=1`)).body;
    assert.equal(sure.mesures.besoinAFinancer.resultat, total - DA(300_000) - DA(200_000));
    assert.equal(sure.mesures.besoinAFinancer.subventionEcartee, null);
    // No contribution given: said so, never 0.
    const none = (await call('GET', `/besoin-financement?croissance=${DA(1_000_000)}`)).body;
    assert.equal(none.mesures.apportRelatif.resultat, null);
    assert.equal(none.mesures.apportRelatif.raison, 'noContribution');
  });

  test('campaign: no campaign, no line; a new campaign has 0 of 7 pieces; two checked give 2 of 7 = 0.286 and the platform stays to verify', async () => {
    assert.equal((await call('GET', '/besoin-financement')).body.campagne, null);
    const created = await call('POST', '/campagnes', { name: 'Série A', instrument: 'capital', target: 100_000_000, currency: 'DZD', preMoney: 400_000_000 });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const campaign = created.body.campagne;
    let c = (await call('GET', '/besoin-financement')).body.campagne;
    assert.deepEqual([c.nom, c.couverture.resultat, c.couverture.entrees.elementsRequis], ['Série A', 0, 7]);
    for (const key of ['business_plan', 'financials']) assert.ok((await call('PUT', `/campagnes/${campaign.id}`, { check: { key, done: true } })).status < 300);
    c = (await call('GET', '/besoin-financement')).body.campagne;
    assert.deepEqual([c.couverture.resultat, c.couverture.entrees.elementsValides, c.couverture.statutCip], [0.286, 2, 'toVerify']);
    assert.equal((await call('GET', '/campagnes')).body.campagnes[0].calcul.couverture.resultat, 0.286);
  });

  test('investor packs screen (a start-up): the same coverage comes with the packs (IND-0908)', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Pousse', currency: 'DZD', publicKey: 'PUB-04' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const startup = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
    const empty = await startup('GET', '/dossiers-investisseurs');
    assert.equal(empty.status, 200, JSON.stringify(empty.body).slice(0, 200));
    assert.equal(empty.body.campagne, null);
    const campaign = await startup('POST', '/campagnes', { name: 'Série B', instrument: 'capital', target: 100_000_000, currency: 'DZD', preMoney: 400_000_000 });
    assert.equal(campaign.status, 201, JSON.stringify(campaign.body).slice(0, 200));
    assert.ok((await startup('PUT', `/campagnes/${campaign.body.campagne.id}`, { check: { key: 'legal_docs', done: true } })).status < 300);
    const c = (await startup('GET', '/dossiers-investisseurs')).body.campagne;
    assert.deepEqual([c.nom, c.couverture.resultat, c.couverture.entrees.elementsValides, c.couverture.statutCip], ['Série B', 0.143, 1, 'toVerify']);
  });
});
