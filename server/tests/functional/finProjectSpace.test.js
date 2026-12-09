import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R42 (2026-12-09, the client): « Pour la gestion de projet il faut qu'il y ait un espace dédié spécialement avec
// des fonctionnalités appropriées pour chaque public cible » — and « pour les auto-entrepreneurs le circuit dépasse
// largement celui de l'auto-entrepreneur »: each public keeps the parts of its own screens (02_ECRANS « Publics »).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(publicKey, currency = 'DZD') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: `Org ${publicKey}`, currency, publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner, extra = {}) => t.request(method, `/fin/entreprise${path}`, { user, headers: { ...headers, ...extra }, json });
  return { owner, call };
}

const reason = (response) => response.body?.error?.details?.reason;

describe('R42 — the project space of each public', () => {
  test('each public has its own types of project, with their models; a type or a field of another public is refused', async () => {
    const ae = await organisation('PUB-02');
    const frame = (await ae.call('GET', '/projets')).body.cadre;
    assert.deepEqual(frame.types.map((type) => type.key), ['commande', 'prestation', 'equipement', 'autre']);
    assert.deepEqual(frame.fonctions, ['client', 'gain']);
    assert.equal(frame.types.find((type) => type.key === 'commande').jalons.reduce((total, m) => total + m.weight, 0), 100);

    const base = { name: 'Projet', budget: 100_000, currency: 'DZD' };
    assert.equal(reason(await ae.call('POST', '/projets', { ...base, kind: 'machine' })), 'projectKindNotForPublic');
    assert.equal(reason(await ae.call('POST', '/projets', { ...base, kind: 'equipement', currency: 'EUR' })), 'projectCurrencyNotForPublic');
    const pmi = await organisation('PUB-07');
    assert.equal(reason(await pmi.call('POST', '/projets', { ...base, kind: 'machine', clientName: 'Client' })), 'projectFieldNotForPublic');
    assert.equal((await pmi.call('POST', '/projets', { ...base, kind: 'machine', annualGain: 50_000 })).status, 201);

    // The diaspora's type is the nature of its project in Algeria.
    const diaspora = await organisation('PUB-10', 'EUR');
    const remote = await diaspora.call('POST', '/projets', { ...base, currency: 'EUR', kind: 'construction', location: 'Tizi Ouzou' });
    assert.equal(remote.status, 201, JSON.stringify(remote.body).slice(0, 200));
    assert.equal(remote.body.projet.nature, 'construction');
  });

  test('ECR-0178 to ECR-0181: a project from its model, its reference budget approved, the earned value and the costs committed, invoiced, paid', async () => {
    const pme = await organisation('PUB-06');
    const second = await t.adult();
    const invited = await pme.call('POST', '/membres', { email: second.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: second });

    const past = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
    const created = await pme.call('POST', '/projets', {
      name: 'Contrat client',
      kind: 'client',
      clientName: 'Sonatrach',
      expectedRevenue: 1_500_000,
      budget: 1_000_000,
      currency: 'DZD',
      startAt: past(60),
      milestones: [
        { label: 'Cadrage', weight: 40, dueAt: past(30) },
        { label: 'Réalisation', weight: 60, dueAt: past(1) },
      ],
    });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const id = created.body.projet.id;
    const project = async () => (await pme.call('GET', '/projets')).body.projets.find((p) => p.id === id);

    // Without an approved reference budget, no earned value.
    let p = await project();
    assert.equal(p.milestones.length, 2);
    assert.equal(p.calcul.valeurAcquise.resultat, null);
    assert.equal(p.calcul.budgetApprouve, false);
    const approved = await pme.call('POST', `/projets/${id}/budget/approuver`, undefined, pme.owner, { 'If-Match': String(p.version) });
    assert.equal(approved.status, 200, JSON.stringify(approved.body).slice(0, 300));
    assert.equal(reason(await pme.call('POST', `/projets/${id}/budget/approuver`, undefined, pme.owner, { 'If-Match': String(approved.body.projet.version) })), 'budgetAlreadyApproved');

    // The first milestone accepted: EV = 400 000; both are due: PV = 1 000 000.
    const cadrage = p.milestones.find((m) => m.label === 'Cadrage');
    assert.equal((await pme.call('POST', `/projets/${id}/jalons/${cadrage.id}/declarer`, { proofRef: 'PV-1' })).status, 200);
    assert.equal((await pme.call('POST', `/projets/${id}/jalons/${cadrage.id}/accepter`, {})).status, 200);

    // A committed order of 200 000, an invoice of 300 000 validated by the second person.
    const order = await pme.call('POST', `/projets/${id}/depenses`, { label: 'Bon de commande', amount: 200_000, currency: 'DZD', spentAt: past(5), stage: 'committed' });
    assert.equal(order.status, 201, JSON.stringify(order.body).slice(0, 300));
    const invoice = await pme.call('POST', `/projets/${id}/depenses`, { label: 'Facture', amount: 300_000, currency: 'DZD', spentAt: past(3), proofRef: 'FA-1' });
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${invoice.body.depense.id}/valider`, {}, second)).status, 200);
    // A committed cost is not paid before its invoice.
    const orderId = order.body.depense.id;
    assert.equal(reason(await pme.call('POST', `/projets/${id}/depenses/${orderId}/payer`, {}, second)), 'invalidTransition');

    p = await project();
    assert.equal(p.calcul.valeurAcquise.resultat, 400_000);
    assert.equal(p.calcul.valeurPlanifiee.resultat, 1_000_000);
    assert.equal(p.calcul.realise.resultat, 300_000, 'the incurred cost is the validated invoice');
    assert.equal(p.calcul.cpi.resultat, 1.33);
    assert.equal(p.calcul.spi.resultat, 0.4);
    assert.equal(p.calcul.resteEngage.resultat, 200_000);
    assert.equal(p.calcul.marge.resultat, 1_200_000);
    assert.equal(p.calcul.margePrevue.resultat, 500_000);

    // The order's invoice arrives: checked again by another person before it is a cost.
    assert.equal(reason(await pme.call('POST', `/projets/${id}/depenses/${orderId}/facturer`, {})), 'proofRequired');
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${orderId}/facturer`, { proofRef: 'FA-2' })).status, 200);
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${orderId}/valider`, {}, second)).status, 200);
    p = await project();
    assert.equal(p.calcul.resteEngage.resultat, 0);
    assert.equal(p.calcul.realise.resultat, 500_000);

    // A new budget is no longer the approved reference (« révisions versionnées »).
    assert.equal((await pme.call('PUT', `/projets/${id}`, { budget: 1_200_000 }, pme.owner, { 'If-Match': String(p.version) })).status, 200);
    p = await project();
    assert.equal(p.calcul.budgetApprouve, false);
    assert.equal(p.calcul.valeurAcquise.resultat, null);
  });

  test('the parts of a screen follow the public: an auto-entrepreneur has no shareholders, crowdfunding, receivables financing, debt register nor books', async () => {
    const ae = await organisation('PUB-02');
    for (const path of ['/associes', '/campagnes', '/financement-factures', '/lots-factures', '/dettes', '/compta/ecritures']) {
      const answer = await ae.call('GET', path);
      assert.equal(answer.status, 403, `${path} → ${answer.status}`);
      assert.equal(reason(answer), 'moduleNotForPublic', path);
    }
    // What is its own: its invoices, its tax return (the G12 of the IFU), its projects.
    assert.equal((await ae.call('GET', '/fiscalite/liasse?year=2026')).status, 200);
    assert.equal((await ae.call('GET', '/projets')).status, 200);
    const board = (await ae.call('GET', '')).body;
    for (const action of ['captable.read', 'crowdfunding.read', 'factoring.read', 'debt.read', 'ledger.read', 'workingcap.read']) {
      assert.ok(!board.permissions.includes(action), action);
    }
    assert.ok(board.permissions.includes('project.read'));

    // The PME keeps them.
    const pme = await organisation('PUB-06');
    for (const path of ['/campagnes', '/financement-factures', '/dettes']) assert.equal((await pme.call('GET', path)).status, 200, path);
    // The startup has its shareholders; the PME has none in its screens (ECR-0069: Start-uppeur, Startup).
    assert.equal((await pme.call('GET', '/associes')).status, 403);
    const startup = await organisation('PUB-04');
    assert.equal((await startup.call('GET', '/associes')).status, 200);
  });
});
