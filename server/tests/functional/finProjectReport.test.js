import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { reportPlan, reconcile } from '../../src/utils/projectReportRules.js';

// test.txt V2-X (2026-12-23) — the report follows the public and the mode, never holds a third party's file nor the SCF
// statements, and says whether its figures agree.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

describe('the rules of the report', () => {
  test('the sections grow with the mode; an auto-entrepreneur has no team capacity; SCF statements and third-party files are never in', () => {
    assert.deepEqual(reportPlan('PUB-05', 'essentiel').sections, ['cadrage', 'objectifs', 'jalons', 'budget', 'risques', 'revues']);
    assert.ok(reportPlan('PUB-05', 'structure').sections.includes('planning'));
    const full = reportPlan('PUB-05', 'avance');
    assert.ok(['changements', 'analytique', 'capacite'].every((s) => full.sections.includes(s)));
    const ae = reportPlan('PUB-02', 'avance');
    assert.ok(!ae.sections.includes('capacite'));
    assert.deepEqual(ae.excluded.find((e) => e.section === 'capacite'), { section: 'capacite', reason: 'noTeam' });
    for (const p of [full, ae, reportPlan('PUB-05', null)]) {
      assert.ok(p.excluded.some((e) => e.section === 'etatsScf'));
      assert.ok(p.excluded.some((e) => e.section === 'dossierTiers'));
    }
    assert.deepEqual(reportPlan('PUB-05', null).sections, ['cadrage', 'objectifs', 'jalons', 'budget'], 'no mode: only the base');
  });

  test('the plan must equal the reference and the paid amount must equal the paid lines, a foreign-currency line counted apart', () => {
    const costs = [
      { amount: C(30_000), currency: 'DZD', paidAt: new Date(), status: 'validated', stage: 'invoiced' },
      { amount: C(10_000), currency: 'DZD', paidAt: null, status: 'validated', stage: 'invoiced' },
      { amount: 500, currency: 'EUR', paidAt: new Date(), status: 'validated', stage: 'invoiced' },
    ];
    const ok = reconcile({ budget: { reference: C(1_000_000), plan: C(1_000_000), paid: C(30_000) }, costs, currency: 'DZD' });
    assert.equal(ok.ok, true);
    assert.equal(ok.checks[1].otherCurrency, 1);
    const bad = reconcile({ budget: { reference: C(1_000_000), plan: C(900_000), paid: C(25_000) }, costs, currency: 'DZD' });
    assert.equal(bad.ok, false);
    assert.deepEqual([bad.checks[0].gap, bad.checks[1].gap], [-C(100_000), C(-5_000)]);
    const none = reconcile({ budget: { reference: C(1_000_000), plan: null, paid: null }, costs: [], currency: 'DZD' });
    assert.deepEqual(none.checks.map((c) => c.state), ['notComputed', 'notComputed']);
    assert.equal(none.ok, true, 'a missing figure is « non calculé », not an error');
  });
});

describe('the report through the API', () => {
  test('follows the mode of the dossier and reconciles the budget', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier du Nord', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...extra }, json });
    const project = (await call('POST', '/projets', { name: 'Nouvel atelier', nature: 'construction', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const none = await call('GET', `${base}/rapport`);
    assert.equal(none.status, 200, JSON.stringify(none.body));
    assert.deepEqual(none.body.sections, ['cadrage', 'objectifs', 'jalons', 'budget']);
    const dossier = (mode) => ({ model: 'GP01', mode, tools: ['smart'], swot: [], strategies: [], smart: [], bmc: { segments: 'A', valeur: 'B', canaux: 'C', relations: 'D', revenus: 'E', ressources: 'F', activites: 'G', partenaires: 'H', couts: 'I' }, chrono: { startAt: '2027-01-03', unit: 'semaine', items: [] }, checklist: [], indicators: [] });
    assert.equal((await call('PUT', `${base}/dossier`, dossier('structure'))).status, 200);
    const mid = (await call('GET', `${base}/rapport`)).body;
    assert.ok(mid.sections.includes('planning') && mid.sections.includes('alertes') && !mid.sections.includes('capacite'));
    assert.equal(mid.contenu.budget.reference, C(1_000_000));
    assert.equal(mid.reconciliation.ok, true);
    assert.ok(mid.exclus.some((e) => e.section === 'etatsScf'));
  });
});
