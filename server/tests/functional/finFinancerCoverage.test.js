import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { coverageByMonth, instalmentsByMonth } from '../../src/services/finBusinessDebt.service.js';

// QUESTIONS_AU_CLIENT point 3 (2026-12-23): the coverage the financer reads — the month's foreseen cash ÷ the month's instalment,
// over 12 months, from the plan the organisation shared. « Indicatif »; « non calculable » without a cash plan.

const DAY = 86_400_000;
let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

describe('couverture des échéances vue par le financeur', () => {
  test('les échéances de chaque mois, jamais au-delà du reste dû ni de la fin du prêt', () => {
    const now = new Date('2027-01-15T00:00:00Z');
    const loan = { status: 'active', installment: 100, outstanding: 250, frequency: 'monthly', startAt: new Date('2026-01-01T00:00:00Z'), endAt: new Date('2030-01-01T00:00:00Z') };
    const months = instalmentsByMonth([loan], now);
    assert.equal(months.length, 12);
    assert.equal(months[0].month, '2027-01');
    assert.deepEqual(months.slice(0, 4).map((m) => m.amount), [0, 100, 100, 50], 'stops at what remains owed (250)');
    assert.equal(months.slice(4).every((m) => m.amount === 0), true);
  });

  test('trésorerie ÷ échéance, un mois hors plan ou sans échéance n’est pas calculé et dit pourquoi', () => {
    const now = new Date('2027-01-15T00:00:00Z');
    const loan = { status: 'active', installment: 100, outstanding: 10_000, frequency: 'monthly', startAt: new Date('2026-01-01T00:00:00Z'), endAt: new Date('2030-01-01T00:00:00Z') };
    const week = (fin, solde) => ({ fin: new Date(fin), solde });
    // A plan that runs from mid-January to the beginning of March.
    const plan = { semaines: [week('2027-01-31T23:59:00Z', 400), week('2027-02-14T23:59:00Z', 150), week('2027-02-28T23:59:00Z', 80), week('2027-03-07T23:59:00Z', 60)] };
    const out = coverageByMonth({ plan, loans: [loan], now });
    assert.equal(out.indicatif, true);
    assert.equal(out.months[0].reason, 'noInstalment', 'January: no instalment after the 15th? the first is 1 February');
    assert.deepEqual([out.months[1].cash, out.months[1].instalment, out.months[1].coverage], [80, 100, 0.8]);
    assert.equal(out.months[2].reason, 'beyondPlan', 'March: the plan stops inside it');
    assert.equal(out.below1, 1);
    // No plan: nothing is computed.
    const none = coverageByMonth({ plan: null, loans: [loan], now });
    assert.ok(none.months.every((m) => m.coverage === null && m.reason === 'noCashPlan'));
    assert.equal(none.computedCount, 0);
  });

  test('le financeur la lit seulement si l’organisation a partagé ses emprunts ; sans plan de trésorerie, « non calculable »', async () => {
    const admin = await t.admin();
    const banker = await t.adult();
    const space = (await t.request('POST', '/admin/partenaires/espaces', { user: admin, json: { name: 'Banque Exemple', kind: 'financer' } })).body.espace;
    await t.request('POST', `/admin/partenaires/espaces/${space.id}/membres`, { user: admin, json: { email: banker.email } });
    const offer = (await t.request('POST', '/admin/partenaires/offres', { user: admin, json: { partnerName: 'Banque Exemple', partnerType: 'bank', authorization: 'AGR-TEST-001', verifiedAt: new Date().toISOString(), title: 'Crédit', description: 'PME', spaceId: space.id } })).body.offre;
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PME Dette', currency: 'DZD', publicKey: 'PUB-06' } });
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': created.body.entreprise.id }, json });
    const loan = { kind: 'loan', lender: 'Banque', label: 'Équipement', principal: 12_000_000, outstanding: 10_000_000, installment: 250_000, frequency: 'monthly', ratePct: 6.5, startAt: new Date(Date.now() - 30 * DAY).toISOString(), endAt: new Date(Date.now() + 5 * 365 * DAY).toISOString() };
    assert.equal((await call('POST', '/dettes', loan)).status, 201);
    const file = async (items) => {
      const request = (await call('POST', '/partenaires/demandes', { offerId: offer.id, motive: 'Machine', sharedItems: items, consent: true })).body.demande;
      return (await t.request('GET', `/fin/partenaire/espaces/${space.id}/dossiers/${request.id}`, { user: banker })).body.dossier.partage;
    };
    const without = await file(['profile', 'cashPlan']);
    assert.equal(without.loans, undefined, 'loans not shared: nothing about them');
    assert.equal(without.couverture, undefined);
    const shared = await file(['loans', 'cashPlan']);
    assert.equal(shared.loans.length, 1);
    assert.equal(shared.couverture.indicatif, true);
    assert.equal(shared.couverture.months.length, 12);
    assert.ok(shared.couverture.months.every((m) => m.coverage === null), 'no balance observed: no plan, nothing computed');
    assert.equal(shared.couverture.computedCount, 0);
  });
});
