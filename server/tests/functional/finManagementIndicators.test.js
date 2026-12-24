import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { constantAnnuity } from '../../src/services/finManagementIndicators.service.js';

// test.txt E9 (2026-12-22) — the cross-cutting management indicators: figures computed by hand.
let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const iso = (offsetDays) => new Date(Date.now() + offsetDays * 86_400_000).toISOString();

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Gestion', currency: 'DZD', publicKey: 'PUB-05' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json });
  return { call };
}
const byKey = (res) => Object.fromEntries(res.body.indicateurs.map((i) => [i.cle, i.reponse]));

describe('E9 — indicateurs de gestion transversaux', () => {
  test('annuité constante : 1 000 000 à 6 % sur 60 mois = 19 332,80 par mois (formule du client)', () => {
    assert.equal(Math.round(constantAnnuity(C(1_000_000), 0.06 / 12, 60)), 1_933_280);
    assert.equal(constantAnnuity(C(1_200_000), 0, 60), C(20_000), 'sans taux : capital ÷ n');
    assert.equal(constantAnnuity(0, 0.005, 60), null);
  });

  test('sans aucune donnée : chaque indicateur est « non calculé », jamais 0', async () => {
    const { call } = await setUp();
    const res = await call('GET', '/indicateurs-gestion');
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    const figures = byKey(res);
    for (const key of ['actionsDecidees', 'completudeConformite', 'fraicheurSources', 'annuiteCredit', 'etp', 'portefeuilleMissions']) {
      assert.equal(figures[key].resultat, null, key);
    }
  });

  test('l’emprunt saisi donne son annuité, et les actions échues donnent leur taux de réalisation', async () => {
    const { call } = await setUp();
    const loan = await call('POST', '/dettes', { kind: 'loan', lender: 'Banque', label: 'Machine', principal: C(1_000_000), outstanding: C(1_000_000), installment: 1_933_280, frequency: 'monthly', ratePct: 6, startAt: '2026-01-01T00:00:00.000Z', endAt: '2031-01-01T00:00:00.000Z' });
    assert.equal(loan.status, 201, JSON.stringify(loan.body).slice(0, 300));

    const risk = (await call('POST', '/risques-projets', { scope: 'Atelier', title: 'Retard', category: 'delai', probability: 3, impact: 3, ownerName: 'Karim' })).body.risque;
    const a1 = (await call('POST', `/risques-projets/${risk.id}/actions`, { label: 'Relancer', ownerName: 'Karim', dueAt: iso(-3) })).body;
    await call('POST', `/risques-projets/${risk.id}/actions`, { label: 'Auditer', ownerName: 'Karim', dueAt: iso(-2) });
    await call('POST', `/risques-projets/${risk.id}/actions`, { label: 'Plus tard', ownerName: 'Karim', dueAt: iso(30) });
    const actionId = a1.action?.id ?? a1.risque?.actions?.find((a) => a.libelle === 'Relancer')?.id;
    assert.ok(actionId, JSON.stringify(a1).slice(0, 300));
    assert.equal((await call('POST', `/risques-projets/${risk.id}/actions/${actionId}/faite`)).status, 200);

    const figures = byKey(await call('GET', '/indicateurs-gestion'));
    assert.equal(figures.annuiteCredit.resultat, 1_933_280);
    assert.equal(figures.actionsDecidees.resultat, 0.5, 'une action échue sur deux est faite ; la troisième n’est pas échue');
  });

  test('un étranger ne lit pas les indicateurs', async () => {
    const { call } = await setUp();
    const stranger = await t.adult();
    const org = (await call('GET', '/tableau-de-bord')).body;
    assert.ok(org);
    const res = await t.request('GET', '/fin/entreprise/indicateurs-gestion', { user: stranger });
    assert.ok(res.status === 403 || res.status === 404 || res.status === 400, String(res.status));
  });
});

describe('IND — commandes livrées, paie et coût à terminaison', () => {
  test('without any data the new indicators are « non calculé », never 0', async () => {
    const { call } = await setUp();
    const figures = byKey(await call('GET', '/indicateurs-gestion'));
    for (const key of ['commandesLivrees', 'assietteCotisable', 'cotisationSalariale', 'cotisationPatronale', 'coutATerminaison']) {
      assert.ok(key in figures, key);
      assert.equal(figures[key].resultat, null, key);
    }
  });
});

describe('IND-0339: the S curve of the investments', () => {
  test('month by month, the cumulative planned and paid; a rejected or foreign-currency expense is left out', async () => {
    const { sCurve } = await import('../../src/services/finManagementIndicators.service.js');
    const now = new Date('2026-12-24T09:00:00Z');
    const projects = [
      { currency: 'DZD', expenses: [
        { amount: 300_000, currency: 'DZD', status: 'approved', spentAt: new Date('2026-10-05'), paidAt: new Date('2026-11-02') },
        { amount: 200_000, currency: 'DZD', status: 'approved', spentAt: new Date('2026-12-01'), paidAt: null },
        { amount: 999_000, currency: 'DZD', status: 'rejected', spentAt: new Date('2026-10-01') },
        { amount: 50_000, currency: 'EUR', status: 'approved', spentAt: new Date('2026-10-01') },
      ] },
    ];
    assert.deepEqual(sCurve(projects, now), [
      { mois: '2026-10', prevu: 300_000, paye: 0 },
      { mois: '2026-11', prevu: 300_000, paye: 300_000 },
      { mois: '2026-12', prevu: 500_000, paye: 300_000 },
    ]);
    assert.deepEqual(sCurve([{ currency: 'DZD', expenses: [] }], now), []);
  });
});

describe('IND-0739: the activity rate of a part-time employee', () => {
  test('1 for a full-time employee, hours over 40 for a part-time one, never above 1, unknown without hours', async () => {
    const { activityRate } = await import('../../src/services/finManagementIndicators.service.js');
    assert.equal(activityRate({ partTime: false }), 1);
    assert.equal(activityRate({ partTime: true, dossier: { weeklyHours: 20 } }), 0.5);
    assert.equal(activityRate({ partTime: true, dossier: { weeklyHours: 30 } }), 0.75);
    assert.equal(activityRate({ partTime: true, dossier: { weeklyHours: 48 } }), 1);
    assert.equal(activityRate({ partTime: true, dossier: null }), null);
    assert.equal(activityRate({ partTime: true, dossier: { weeklyHours: 0 } }), null);
  });
});
