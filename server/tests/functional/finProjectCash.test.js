import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { projectCashPlan } from '../../src/utils/projectCashRules.js';

// QUESTIONS_AU_CLIENT point 6 (validated 2026-12-22): the project's 13-week cash plan, starting from the owner's contribution.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const now = new Date('2026-12-23T10:00:00.000Z');
const D = (s) => new Date(`${s}T12:00:00.000Z`);

describe('the rules of the project cash plan', () => {
  test('apport 500 000, a credit of 300 000 in week 3, expenses of 200 000 (week 2) and 700 000 (week 5), 50 000 already paid', () => {
    const plan = projectCashPlan({
      currency: 'DZD',
      now,
      cashMin: 100_000,
      fundings: [
        { kind: 'apport_dinars', label: 'Apport', amount: 500_000, currency: 'DZD', status: 'received' },
        { kind: 'credit', label: 'Crédit', amount: 300_000, currency: 'DZD', status: 'confirmed', expectedAt: D('2027-01-08') },
        { kind: 'aide_publique', label: 'Aide', amount: 80_000, currency: 'DZD', status: 'planned', expectedAt: null },
        { kind: 'associe', label: 'Associé', amount: 1_000, currency: 'EUR', status: 'planned', expectedAt: D('2027-01-08') },
      ],
      expenses: [
        { label: 'Machine', amount: 200_000, currency: 'DZD', spentAt: D('2026-12-31'), paidAt: null, status: 'validated' },
        { label: 'Local', amount: 700_000, currency: 'DZD', spentAt: D('2027-01-21'), paidAt: null, status: 'to_justify' },
        { label: 'Étude', amount: 50_000, currency: 'DZD', spentAt: D('2026-12-01'), paidAt: D('2026-12-02'), status: 'validated' },
        { label: 'Refusée', amount: 999_999, currency: 'DZD', spentAt: D('2026-12-31'), paidAt: null, status: 'rejected' },
      ],
      milestones: [{ label: 'Réception', dueAt: D('2027-01-21'), status: 'planned' }],
    });
    assert.equal(plan.apport, 500_000);
    assert.equal(plan.depart, 450_000, 'apport minus what is already paid');
    assert.equal(plan.semaines[1].payments, 200_000);
    assert.equal(plan.semaines[1].cash, 250_000);
    assert.equal(plan.semaines[2].receipts, 300_000);
    assert.equal(plan.semaines[2].cash, 550_000);
    assert.equal(plan.semaines[4].payments, 700_000);
    assert.equal(plan.semaines[4].cash, -150_000);
    assert.deepEqual(plan.semaines[4].jalons, ['Réception']);
    assert.equal(plan.semaines[12].cash, -150_000);
    assert.equal(plan.sansDate.receipts, 80_000, 'a source without date is counted apart');
    assert.equal(plan.autreDevise.length, 1, 'never converted');
    assert.equal(plan.alertes[0].week, 5, 'the first week below 100 000');
    assert.equal(plan.alertes.length, 9);
  });

  test('no minimum set: no alert; an expense already late lands in week 1', () => {
    const plan = projectCashPlan({ currency: 'DZD', now, expenses: [{ label: 'Retard', amount: 10_000, currency: 'DZD', spentAt: D('2026-12-01'), paidAt: null, status: 'validated' }] });
    assert.equal(plan.alertes.length, 0);
    assert.equal(plan.enRetard.payments, 10_000);
    assert.equal(plan.semaines[0].cash, -10_000);
  });
});

describe('the project cash plan through the API', () => {
  test('reads the project and its sources', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
    const project = (await call('POST', '/projets', { name: 'Atelier neuf', nature: 'construction', budget: 100_000_000, currency: 'DZD' })).body.projet;
    const f = await call('POST', `/projets/${project.id}/financements`, { kind: 'apport_dinars', label: 'Apport', amount: 50_000_000, currency: 'DZD', status: 'received' });
    assert.equal(f.status, 201, JSON.stringify(f.body));
    const r = await call('GET', `/projets/${project.id}/tresorerie`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.apport, 50_000_000);
    assert.equal(r.body.semaines.length, 13);
    assert.equal(r.body.minimum, null);
  });
});
