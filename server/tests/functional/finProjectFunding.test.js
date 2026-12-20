import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { fundingPlan, instalment } from '../../src/services/finDiasporaView.service.js';

// test.txt D2 (2026-12-20) — the financing plan of a project followed from abroad (SIM-130 « Besoin financement »,
// SIM-180 « Besoin de financement projet Algérie », CMP-062 « Apport vs crédit vs subvention »). A worked case:
// a workshop in Tizi Ouzou, budget 8 000 000 DA + initial working capital 1 000 000 DA = need 9 000 000 DA.
//   received  : own funds sent from France 20 000 EUR at 250 DA (dated, sourced)     = 5 000 000
//   confirmed : bank loan 3 000 000 DA, 7 % a year, 60 months                       = 3 000 000
//   planned   : public scheme 500 000 DA                                             =   500 000
// secured 8 000 000 → gap 1 000 000; with the planned scheme, 500 000 still lack.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);

let headers;
async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  headers = (extra) => ({ ...as, ...extra });
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const project = (await call('POST', '/projets', { name: 'Atelier Tizi Ouzou', nature: 'industrie', budget: C(8_000_000), currency: 'DZD', initialWorkingCapital: C(1_000_000) })).body.projet;
  return { owner, call, project };
}

describe('the financing plan of a project', () => {
  test('need, secured, gap, mix, instalment and calendar — the worked case', async () => {
    const { owner, call, project } = await setUp();
    const base = `/projets/${project.id}/financements`;
    const noRate = await call('POST', base, { kind: 'apport_devises', label: 'Épargne en France', amount: C(20_000), currency: 'EUR', status: 'received' });
    assert.equal(noRate.body.error.details.reason, 'rateRequired', 'a foreign amount needs its dated, sourced rate');
    assert.equal((await call('POST', base, { kind: 'apport_devises', label: 'Épargne en France', amount: C(20_000), currency: 'EUR', rate: 250, rateDate: '2026-12-01', rateSource: 'Banque d’Algérie', status: 'received' })).status, 201);
    assert.equal((await call('POST', base, { kind: 'aide_publique', label: 'Dispositif public', amount: C(500_000), currency: 'DZD', status: 'planned', expectedAt: '2027-06-15', annualCostRate: 0.02 })).body.error.details.reason, 'costOnlyForDebt');
    const loan = await call('POST', base, { kind: 'credit', label: 'Crédit d’investissement', amount: C(3_000_000), currency: 'DZD', status: 'confirmed', expectedAt: '2027-03-10', annualCostRate: 0.07, durationMonths: 60 });
    assert.equal(loan.status, 201, JSON.stringify(loan.body).slice(0, 200));
    await call('POST', base, { kind: 'aide_publique', label: 'Dispositif public', amount: C(500_000), currency: 'DZD', status: 'planned', expectedAt: '2027-06-15' });

    const p = (await call('GET', '/projets')).body.projets[0];
    const plan = p.planFinancement;
    assert.equal(plan.besoin, C(9_000_000));
    assert.equal(plan.recu, C(5_000_000));
    assert.equal(plan.confirme, C(3_000_000));
    assert.equal(plan.prevu, C(500_000));
    assert.equal(plan.manque.resultat, C(1_000_000));
    assert.equal(plan.manqueSiTout, C(500_000));
    assert.equal(plan.mix.own.part, 0.5882, 'own funds 5 000 000 / 8 500 000');
    assert.equal(plan.mix.debt.part, 0.3529);
    assert.equal(plan.mix.grant.part, 0.0588);
    // 3 000 000 DA at 7 % over 60 months: 59 403,60 DA a month.
    assert.equal(plan.mensualitesDette, instalment(C(3_000_000), 0.07, 60));
    assert.equal(Math.round(plan.mensualitesDette / 100), 59_404);
    assert.equal(plan.couvertLe, null, 'the need is not covered, even with the planned scheme');
    assert.deepEqual(plan.calendrier.map((m) => m.mois).slice(-2), ['2027-03', '2027-06']);
    assert.equal(plan.calendrier.at(-1).manque, C(500_000));
    // The confirmed funds of the project ARE what the plan secures (one figure, never typed twice).
    assert.equal(p.fundsConfirmed, C(8_000_000));
    const typed = await t.request('PUT', `/fin/entreprise/projets/${project.id}`, { user: owner, headers: headers({ 'If-Match': String(p.version) }), json: { fundsConfirmed: C(1) } });
    assert.equal(typed.body.error.details.reason, 'fundsFromPlan');

    // The scheme is granted: the plan covers the need, the month says when.
    const scheme = p.planFinancement.lignes.find((l) => l.kind === 'aide_publique');
    await call('PUT', `${base}/${scheme.id}`, { status: 'confirmed', amount: C(1_000_000) });
    const after = (await call('GET', '/projets')).body.projets[0].planFinancement;
    assert.equal(after.manque.resultat, 0);
    assert.equal(after.couvertLe, '2027-06');
    assert.equal(after.excedent, 0);
    assert.equal((await call('DELETE', `${base}/${scheme.id}`)).status, 200);
    assert.equal((await call('GET', '/projets')).body.projets[0].fundsConfirmed, C(8_000_000));
  });

  test('a member without the right to manage does not touch the plan; a missing rate makes the totals not computable', async () => {
    const { call, project } = await setUp();
    const other = await t.adult();
    assert.equal((await call('POST', `/projets/${project.id}/financements`, { kind: 'credit', label: 'X', amount: C(1), currency: 'DZD', status: 'planned' }, other)).status >= 400, true);
    const plan = fundingPlan({ project: { budget: 100, currency: 'DZD', initialWorkingCapital: null }, fundings: [{ id: 'a', kind: 'apport_devises', label: 'x', amount: 10, currency: 'EUR', rate: null, status: 'received' }] });
    assert.equal(plan.recu, null);
    assert.equal(plan.manque.resultat, null);
    assert.equal(plan.coursManquants, 1);
  });
});
