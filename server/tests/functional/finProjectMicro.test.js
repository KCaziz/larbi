import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { microEligibility, productsCheck, voyageBudget, limitCheck, stockOf, closingOf, microViolations, customsOf, lotMargin } from '../../src/services/finProjectMicro.service.js';

// test.txt V2-J, model GP02 (2026-12-23) — the micro-importer's project. The cases are the client's own (recette GP02-F001 to F009).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const NOW = new Date('2026-12-23');
const HOLDER = { authorizationRef: 'MI-2026-114', authorizationExpiresAt: '2027-06-30', residence: 'Alger', account: 'CCP 123', activityType: 'Revente de vêtements' };

describe('the rules of GP02', () => {
  test('F001: an expired authorization blocks the operation; a draft stays possible', () => {
    assert.equal(microEligibility({ holder: HOLDER }, NOW).statut, 'eligible');
    const expired = microEligibility({ holder: { ...HOLDER, authorizationExpiresAt: '2026-11-30' } }, NOW);
    assert.equal(expired.statut, 'bloquee');
    assert.equal(expired.expire, true);
    assert.deepEqual(microEligibility({}, NOW).manquants, ['authorizationRef', 'authorizationExpiresAt', 'residence', 'account', 'activityType']);
  });

  test('F002: 3 references, 1 excluded: 2 admissible and the order of the excluded one is blocked', () => {
    const check = productsCheck([{ ref: 'A1' }, { ref: 'B2' }, { ref: 'C3', excluded: true }]);
    assert.equal(check.admissibles, 2);
    assert.deepEqual(check.exclus, ['C3']);
    assert.equal(check.commandeBloquee, true);
  });

  test('F003: 100 units, 50 000 purchase and 20 000 fees give a landed cost of 70 000 and 700 DA a unit', () => {
    const b = voyageBudget({ purchase: C(50_000), fees: C(20_000), units: 100 });
    assert.equal(b.coutRendu, C(70_000));
    assert.equal(b.parUnite, C(700));
    assert.equal(voyageBudget({ purchase: C(50_000), fees: C(20_000), units: 0 }).parUnite, null, 'no units: not calculated');
    assert.equal(voyageBudget(undefined).coutRendu, null);
  });

  test('F004: a limit of 100 000 against 110 000 is exceeded; without a sourced limit there is no verdict', () => {
    const trips = [{ id: 'V1', period: '2027', valueDeclared: C(60_000) }, { id: 'V2', period: '2027', valueDeclared: C(50_000) }];
    const over = limitCheck(trips, { value: C(100_000), source: 'Texte de test', ruleVersion: 'fixture' });
    assert.equal(over.statut, 'depasse');
    assert.deepEqual(over.depasse, ['2027']);
    assert.equal(limitCheck(trips, { value: C(100_000) }).statut, 'a_valider', 'a limit without its source and version gives no verdict');
    assert.equal(limitCheck(trips, undefined).statut, 'a_valider');
    assert.equal(limitCheck([{ id: 'V1', period: '2027', valueDeclared: C(60_000) }], { value: C(100_000), source: 's', ruleVersion: 'v' }).statut, 'respecte');
  });

  test('F005 and F006: no availability before the release proof; 100 received and 70 sold leave 30, 70 % sold', () => {
    const waiting = stockOf({ units: { received: 100 } });
    assert.equal(waiting.statut, 'en_attente_liberation');
    assert.equal(waiting.disponible, null, 'never shown as available without the proof');
    const out = stockOf({ units: { received: 100, sold: 70 }, releaseProof: 'Quittance 77' });
    assert.equal(out.restantes, 30);
    assert.equal(out.disponible, 30);
    assert.equal(out.tauxVendu, 70);
    assert.equal(stockOf({}).statut, 'rien_recu');
  });

  test('F008: closing a trip with 30 unsold keeps the follow-up and deletes nothing', () => {
    const closing = closingOf({ units: { received: 100, sold: 70 }, releaseProof: 'Q77', closedAt: '2027-02-01' });
    assert.equal(closing.cloture, true);
    assert.equal(closing.invendus, 30);
    assert.equal(closing.suiviProlonge, true);
  });

  test('a duplicate trip, a sale before the release and a sale above the stock are refused', () => {
    const reason = (micro) => { try { microViolations(micro); return null; } catch (e) { return e.details?.reason; } };
    assert.equal(reason({ voyages: [{ id: 'V1' }, { id: 'V1' }] }), 'duplicateVoyage');
    assert.equal(reason({ voyages: [{ id: 'V1', destination: 'Istanbul', startAt: '2027-01-10' }, { id: 'V2', destination: 'istanbul', startAt: '2027-01-10' }] }), 'duplicateVoyage');
    assert.equal(reason({ voyages: [{ id: 'V1', units: { received: 10, sold: 2 } }] }), 'notReleased');
    assert.equal(reason({ voyages: [{ id: 'V1', releaseProof: 'Q', units: { received: 10, sold: 11 } }] }), 'salesExceedStock');
    assert.equal(reason({ voyages: [{ id: 'V1', releaseProof: 'Q', units: { received: 10, sold: 10 } }, { id: 'V2' }] }), null);
  });
});

describe('GP02 margin per lot, customs pieces and closing (workbook cases)', () => {
  test('GP02-T007: 70 sold at 1 000, unit cost 700 → margin 21 000, 30 %; the trip fees are never counted twice', () => {
    const v = { budget: { purchase: 60_000, fees: 10_000, units: 100 }, units: { received: 100, sold: 70 }, releaseProof: 'Q1', sales: { revenueNet: 70_000 } };
    const m = lotMargin(v);
    assert.equal(m.coutVendu, 49_000, '70 × 700');
    assert.equal(m.realise, 21_000);
    assert.equal(m.taux, 0.3);
    assert.equal(lotMargin({ ...v, sales: {} }).realise, null, 'no net sales: not computed, never 0');
    assert.equal(lotMargin({ ...v, sales: { revenueNet: 70_000, otherFees: 1_000 } }).realise, 20_000, 'only fees outside the landed cost');
    assert.equal(lotMargin({ ...v, sales: { revenueNet: 70_000, plannedUnitPrice: 1_000 } }).prevision, 30_000, 'forecast: (1 000 − 700) × 100');
  });
  test('GP02-T005: goods delivered without their customs piece stay waiting and name what is missing', () => {
    const c = customsOf({ units: { received: 100 }, customs: { invoiceRef: 'F1', paymentRef: 'P1' } });
    assert.deepEqual(c.manquants, ['declarationRef']);
    assert.equal(c.liberation, 'en_attente');
    assert.equal(stockOf({ units: { received: 100 } }).disponible, null, 'never available before the release proof');
  });
  test('GP02-T008: 30 unsold and open obligations — the closing keeps them and extends the follow-up', () => {
    const c = closingOf({ units: { received: 100, sold: 70 }, releaseProof: 'Q1', closedAt: '2027-02-01', customs: { invoiceRef: 'F1' }, sales: { revenueNet: 70_000, collected: 50_000 } });
    assert.equal(c.invendus, 30);
    assert.equal(c.aEncaisser, 20_000);
    assert.deepEqual(c.obligationsOuvertes, ['invendus', 'piecesDouane', 'encaissement']);
    assert.equal(c.suiviProlonge, true);
  });
});

describe('the GP02 project of an organisation', () => {
  test('saves the holder file and two trips (V2 after V1), and reads them back; a project of another model has nothing', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Import Sahel', currency: 'DZD', publicKey: 'PUB-09' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Voyage Istanbul', nature: 'autre', budget: C(500_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const dossier = { model: 'GP02', mode: 'essentiel', tools: ['checklist'], swot: [], strategies: [], smart: [], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] };
    assert.equal((await call('PUT', `${base}/dossier`, dossier)).status, 200);

    const view = (await call('GET', `${base}/echanges`)).body;
    assert.equal(view.modele, 'GP02');
    assert.equal(view.eligibilite.statut, 'bloquee', 'no proof: the operation is blocked');
    assert.equal(view.micro.voyages.length, 0);

    const micro = { holder: HOLDER, limit: { value: C(100_000), source: 'Texte de test', ruleVersion: 'fixture' }, voyages: [
      { id: 'V1', destination: 'Istanbul', startAt: '2027-01-10', period: '2027', valueDeclared: C(60_000), budget: { purchase: C(50_000), fees: C(20_000), units: 100 }, products: [{ ref: 'A1' }, { ref: 'C3', excluded: true }], releaseProof: 'Q77', units: { received: 100, sold: 70 } },
      { id: 'V2', destination: 'Istanbul', startAt: '2027-03-05', period: '2027', valueDeclared: C(50_000) },
    ] };
    const saved = await call('PUT', `${base}/echanges/dossier`, { micro }, { 'If-Match': String(view.version) });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    const after = (await call('GET', `${base}/echanges`)).body;
    assert.equal(after.eligibilite.statut, 'eligible');
    assert.equal(after.micro.limites.statut, 'depasse', '60 000 + 50 000 against 100 000');
    assert.equal(after.micro.voyages[0].budget.parUnite, C(700));
    assert.equal(after.micro.voyages[0].stock.restantes, 30);
    assert.equal(after.micro.voyages[0].produits.commandeBloquee, true);
    assert.equal(after.micro.voyages[1].stock.statut, 'rien_recu');

    const bad = await call('PUT', `${base}/echanges/dossier`, { micro: { voyages: [{ id: 'V1', units: { received: 5, sold: 1 } }] } }, { 'If-Match': String(after.version) });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.error.details.reason, 'notReleased');
  });
});
