import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { simulatorObjective } from '../../src/services/finBusinessTools.service.js';

// REC-003 / REC-006 / REC-007 / REC-199 (24/12): the flags « retard » and « dependance », the objective of a simulator,
// the declared duration of a financing offer and the requests sent to partners, in the organisation's search.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

describe('search flags', () => {
  test('an overdue invoice is « retard » with what is still due; a customer of 30 % or more is « dependance »', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, p, json) => t.request(method, `/fin/entreprise${p}`, { user: owner, headers, json });
    const big = (await call('POST', '/tiers', { kind: 'client', name: 'Zenith Grand' })).body;
    const small = (await call('POST', '/tiers', { kind: 'client', name: 'Zenith Petit' })).body;
    const bigId = big.tiers?.id ?? big.contact?.id ?? big.id;
    const smallId = small.tiers?.id ?? small.contact?.id ?? small.id;
    assert.ok(bigId && smallId, JSON.stringify(big).slice(0, 200));
    const late = await call('POST', '/documents', { kind: 'sale', label: 'Zenith retard', issuedAt: day(-40), dueAt: day(-10), amountExcl: 800_000, taxAmount: 0, currency: 'DZD', number: 'F-801', contactId: bigId });
    assert.ok(late.status < 400, JSON.stringify(late.body).slice(0, 300));
    await call('POST', '/documents', { kind: 'sale', label: 'Zenith a jour', issuedAt: day(-5), dueAt: day(20), amountExcl: 200_000, taxAmount: 0, currency: 'DZD', number: 'F-802', contactId: smallId });

    const overdue = (await call('GET', '/recherche?q=zenith&statut=retard')).body.resultats;
    assert.deepEqual(overdue.map((r) => r.title), ['F-801'], 'only the invoice past its due date with something due');
    assert.equal(overdue[0].resteDu, 800_000);
    const dependent = (await call('GET', '/recherche?q=zenith&statut=dependance')).body.resultats;
    assert.deepEqual(dependent.map((r) => r.title), ['Zenith Grand']);
    assert.equal(dependent[0].partCA, 0.8);
    const all = (await call('GET', '/recherche?q=zenith%20petit&type=contact')).body.resultats;
    assert.equal(all[0].partCA, 0.2);
    assert.equal(all[0].flags, undefined, '20 % is not a dependence');
  });

  test('the objective of a simulator is read from its name', () => {
    assert.equal(simulatorObjective('Besoin de trésorerie à 13 semaines'), 'tresorerie');
    assert.equal(simulatorObjective('Capacité de remboursement du crédit'), 'financement');
    assert.equal(simulatorObjective('Rendement de la ligne de production'), 'industrie');
    assert.equal(simulatorObjective('Revenu professionnel disponible'), 'activite');
  });

  test('an offer carries its declared range and duration; « durée » keeps those that reach it', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-06' } });
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const base = { partnerType: 'bank', authorization: 'AGR-TEST-001', description: 'Crédit Orion', wilayas: [], publics: [], verifiedAt: new Date(), active: true };
    await t.prisma.finPartnerOffer.create({ data: { ...base, partnerName: 'Banque A', title: 'Orion court', amountMin: 100_000, amountMax: 5_000_000, currency: 'DZD', durationMaxMonths: 12 } });
    await t.prisma.finPartnerOffer.create({ data: { ...base, partnerName: 'Banque B', title: 'Orion long', durationMaxMonths: 60 } });
    await t.prisma.finPartnerOffer.create({ data: { ...base, partnerName: 'Banque C', title: 'Orion sans durée' } });
    const call = (p) => t.request('GET', `/fin/entreprise${p}`, { user: owner, headers });
    const long = (await call('/recherche?q=orion&type=financing&duree=24')).body.resultats;
    assert.deepEqual(long.map((r) => r.title), ['Orion long']);
    const short = (await call('/recherche?q=orion%20court&type=financing')).body.resultats[0];
    assert.equal(short.montant, 5_000_000);
    assert.equal(short.montantMin, 100_000);
    assert.equal(short.dureeMaxMois, 12);
  });

  test('an offer whose minimum exceeds its maximum, or an amount with no currency, is refused', async () => {
    const admin = await t.admin();
    const body = { partnerName: 'Banque', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title: 'Offre', description: 'Texte' };
    const bad = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, amountMin: 10, amountMax: 5, currency: 'DZD' } });
    assert.equal(bad.status, 422);
    const noCurrency = await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { ...body, amountMax: 5 } });
    assert.equal(noCurrency.status, 422);
  });
});
