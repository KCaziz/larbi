import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// P13-05, lot E (2026-11-24): the diaspora — the rules that matter most:
// two people for an expense (DEC-018), access by project (CNV-14), and a
// patrimony consolidated only at dated rates (CNV-10). Client's cases of
// 30_TESTS_CALCUL: budget 4 000 000 − 2 450 000 = 1 550 000; net worth
// 15 000 000 − 5 000 000 = 10 000 000.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const C = (n) => Math.round(n * 100);
const day = (iso) => `${iso}T00:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Projets Kabylie', currency: 'EUR', publicKey: 'PUB-10' } });
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
  const site = await t.adult();
  const invited = await call('POST', '/membres', { email: site.email, role: 'project_manager' });
  await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: site });
  return { owner, site, siteMemberId: invited.body.membre.id, call, as };
}

describe('a project followed from abroad', () => {
  test('shared to the site manager, who declares; the owner validates; the budget left is 1 550 000', async () => {
    const { site, siteMemberId, call } = await setUp();
    const project = (await call('POST', '/projets', { name: 'Maison Tizi Ouzou', nature: 'construction', budget: C(4_000_000), currency: 'DZD', fundsConfirmed: C(1_000_000) })).body.projet;

    assert.equal((await call('GET', '/projets', undefined, site)).body.projets.length, 0, 'not shared: nothing');
    assert.equal((await call('POST', `/projets/${project.id}/depenses`, { label: 'X', amount: 1, currency: 'DZD', spentAt: day('2026-11-01') }, site)).status, 404);

    assert.equal((await call('POST', `/projets/${project.id}/partages`, { memberId: siteMemberId, access: 'contribute', purpose: 'Suivi du chantier' })).status, 201);
    const expense = await call('POST', `/projets/${project.id}/depenses`, { label: 'Ciment et fer', amount: C(2_450_000), currency: 'DZD', spentAt: day('2026-11-01') }, site);
    assert.equal(expense.status, 201, JSON.stringify(expense.body));
    assert.equal(expense.body.depense.status, 'to_justify');

    // The site manager cannot validate; the proof first.
    assert.equal((await call('POST', `/projets/${project.id}/depenses/${expense.body.depense.id}/valider`, {}, site)).status, 403);
    assert.equal((await call('POST', `/projets/${project.id}/depenses/${expense.body.depense.id}/valider`, {})).body.error.details.reason, 'invalidTransition');
    await call('POST', `/projets/${project.id}/depenses/${expense.body.depense.id}/justifier`, { proofRef: 'Facture 2026-118' }, site);
    assert.equal((await call('POST', `/projets/${project.id}/depenses/${expense.body.depense.id}/valider`, {})).status, 200);

    const view = (await call('GET', '/projets')).body.projets[0].calcul;
    assert.equal(view.realise.resultat, C(2_450_000));
    assert.equal(view.reste.resultat, C(1_550_000));
    assert.equal(view.aFinancer.resultat, C(550_000));
    assert.equal(view.paye, 0, 'validated is not paid');
  });

  test('whoever declares an expense does not validate it', async () => {
    const { call } = await setUp();
    const project = (await call('POST', '/projets', { name: 'Atelier', nature: 'industrie', budget: C(100), currency: 'EUR' })).body.projet;
    const expense = (await call('POST', `/projets/${project.id}/depenses`, { label: 'Outils', amount: C(10), currency: 'EUR', spentAt: day('2026-11-01'), proofRef: 'Ticket 4' })).body.depense;
    const res = await call('POST', `/projets/${project.id}/depenses/${expense.id}/valider`, {});
    assert.equal(res.status, 409);
    assert.equal(res.body.error.details.reason, 'secondPersonRequired');
  });

  test('a revoked share closes the project; the patrimony is never shared', async () => {
    const { site, siteMemberId, call } = await setUp();
    const project = (await call('POST', '/projets', { name: 'Verger', nature: 'agriculture', budget: C(100), currency: 'EUR' })).body.projet;
    const share = (await call('POST', `/projets/${project.id}/partages`, { memberId: siteMemberId, access: 'read', purpose: 'Lecture' })).body.partage;
    assert.equal((await call('GET', '/projets', undefined, site)).body.projets.length, 1);
    assert.equal((await call('POST', `/projets/${project.id}/depenses`, { label: 'X', amount: 1, currency: 'EUR', spentAt: day('2026-11-01') }, site)).status, 403, 'read only');
    assert.equal((await call('GET', '/patrimoine', undefined, site)).status, 403);
    await call('DELETE', `/projets/${project.id}/partages/${share.id}`);
    assert.equal((await call('GET', '/projets', undefined, site)).body.projets.length, 0);
    // SOC-F043 (2026-12-23): the revocation is immediate and kept in the journal with who lost what; the history has no
    // route to change it, and a contributor cannot even read the organisation's journal.
    assert.equal((await call('GET', `/projets/${project.id}`, undefined, site)).status, 404, 'revoked at once');
    const entry = (await call('GET', '/journal')).body.journal.find((e) => e.action === 'project.unshared');
    assert.equal(entry.details.memberId, siteMemberId);
    assert.equal(entry.details.access, 'read');
    for (const m of ['PUT', 'DELETE', 'PATCH']) assert.equal((await call(m, '/journal', {}, site)).status, 404, `no ${m} on the journal`);
    assert.equal((await call('GET', '/journal', undefined, site)).status, 403, 'a contributor does not read the organisation journal');
  });
});

describe('the patrimony across countries', () => {
  test('15 000 000 − 5 000 000 = 10 000 000, and nothing without a rate', async () => {
    const { call } = await setUp();
    const house = await call('POST', '/patrimoine', { kind: 'asset', category: 'immobilier', label: 'Maison', country: 'DZ', currency: 'DZD', value: C(15_000_000 * 145), valuedAt: day('2026-10-01'), mode: 'estimated' });
    assert.equal(house.status, 201, JSON.stringify(house.body));
    let view = (await call('GET', '/patrimoine')).body;
    assert.equal(view.net.resultat, null, 'DZD in a EUR organisation, no rate: not computable');

    await call('POST', `/patrimoine/${house.body.bien.id}/valeurs`, { value: C(15_000_000 * 145), valuedAt: day('2026-11-01'), mode: 'verified', rate: 1 / 145, rateDate: day('2026-11-01'), rateSource: 'Banque' });
    await call('POST', '/patrimoine', { kind: 'debt', category: 'pret', label: 'Prêt', country: 'FR', currency: 'EUR', value: C(5_000_000), valuedAt: day('2026-11-01'), mode: 'declared' });
    view = (await call('GET', '/patrimoine')).body;
    assert.equal(view.net.resultat, C(10_000_000));
    assert.equal(view.lignes[0].values.length, 2, 'the former valuation is kept');
  });
});

describe('TST-00256 — diaspora: compare the budget with what was realised, and project the final cost', () => {
  test('realised, left to spend, committed, the projected final cost and its gap to the budget', async () => {
    const { owner, call, as } = await setUp();
    // Budget 8 000 000 DA. Realised: a validated invoice of 10 000 EUR at 250 DA = 2 500 000 DA, and one of 1 500 000 DA.
    // Committed (an order not yet invoiced): 1 000 000 DA. The rest to do, not yet committed: 3 000 000 DA.
    // Final cost = 4 000 000 + 1 000 000 + 3 000 000 = 8 000 000: on budget. Then the rest to do rises to 4 000 000: +1 000 000 (12,5 %).
    const project = (await call('POST', '/projets', { name: 'Maison Tizi Ouzou', nature: 'construction', budget: C(8_000_000), currency: 'DZD' })).body.projet;
    const base = `/projets/${project.id}`;
    const eur = await call('POST', `${base}/depenses`, { label: 'Gros œuvre', amount: C(10_000), currency: 'EUR', rate: 250, rateDate: '2026-11-01', rateSource: 'Banque d’Algérie', spentAt: day('2026-11-01'), proofRef: 'FA-1' });
    const dza = await call('POST', `${base}/depenses`, { label: 'Menuiserie', amount: C(1_500_000), currency: 'DZD', spentAt: day('2026-11-05'), proofRef: 'FA-2' });
    const order = await call('POST', `${base}/depenses`, { label: 'Commande carrelage', amount: C(1_000_000), currency: 'DZD', spentAt: day('2026-11-10'), stage: 'committed' });
    for (const e of [eur, dza, order]) assert.equal(e.status, 201, JSON.stringify(e.body).slice(0, 200));
    // Only a validated expense is realised: a finance manager, another person than the declarer, validates the two invoices.
    const second = await t.adult();
    const invited = await call('POST', '/membres', { email: second.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: second });
    for (const e of [eur, dza]) assert.equal((await call('POST', `${base}/depenses/${e.body.depense.id}/valider`, {}, second)).status, 200);

    const read = async () => (await call('GET', '/projets')).body.projets.find((p) => p.id === project.id);
    let p = await read();
    assert.equal(p.calcul.realise.resultat, C(4_000_000), '10 000 EUR × 250 + 1 500 000');
    assert.equal(p.calcul.reste.resultat, C(4_000_000), 'budget − realised');
    assert.equal(p.calcul.resteEngage.resultat, C(1_000_000));
    assert.equal(p.calcul.coutFinal.resultat, null, 'without the rest to do the projection is not computed, never the realised alone');

    const setRest = async (amount) => {
      const current = await read();
      return t.request('PUT', `/fin/entreprise${base}`, { user: owner, headers: { ...as, 'If-Match': String(current.version) }, json: { remainingToDo: C(amount) } });
    };
    assert.equal((await setRest(3_000_000)).status, 200);
    p = await read();
    assert.equal(p.calcul.coutFinal.resultat, C(8_000_000));
    assert.equal(p.calcul.ecartBudget.montant, 0, 'on budget');
    assert.equal((await setRest(4_000_000)).status, 200);
    p = await read();
    assert.equal(p.calcul.coutFinal.resultat, C(9_000_000));
    assert.equal(p.calcul.ecartBudget.montant, C(1_000_000));
    assert.equal(p.calcul.ecartBudget.taux.resultat, 0.125);
  });

  test('without the dated rate of a foreign expense the realised is not computed, never a partial sum', async () => {
    const { call } = await setUp();
    const project = (await call('POST', '/projets', { name: 'Atelier', nature: 'industrie', budget: C(1_000_000), currency: 'DZD' })).body.projet;
    const refused = await call('POST', `/projets/${project.id}/depenses`, { label: 'Machine', amount: C(1_000), currency: 'EUR', spentAt: day('2026-11-01'), proofRef: 'F' });
    assert.equal(refused.status, 422);
    assert.equal(refused.body.error.details.reason, 'rateRequired');
  });
});
