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

    // IND-0339 / IND-0415 (2026-12-23): the portfolio's indicators read these same figures — committed beyond budget, cash paid, estimate at completion.
    // Only the projects under way count: this one is started.
    const started = await pme.call('PUT', `/projets/${id}`, { status: 'active' }, pme.owner, { 'If-Match': String(p.version) });
    assert.equal(started.status, 200, JSON.stringify(started.body).slice(0, 300) + ' v' + p.version);
    const figures = Object.fromEntries((await pme.call('GET', '/indicateurs-gestion')).body.indicateurs.map((i) => [i.cle, i.reponse.resultat]));
    assert.equal(figures.surcoutEngage, -500_000, 'engaged 500 000 against a budget of 1 000 000: under budget');
    assert.equal(figures.investissementPaye, 0, 'nothing paid yet, apart from what is committed');
    assert.equal(figures.coutATerminaison, 1_250_000, 'budget 1 000 000 ÷ cost index 0.8');
    p = await project();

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

// test.txt B5 / GP-T06 (2026-12-16): « cas B : coût final 2,1 M DA ; écart +5 %, sans double comptage » — the final
// cost of the client's method (réalisé + engagé restant + reste à faire non engagé) against a reference budget of
// 2 M DA; and the invoices tied to the project by its analytic key, a cost centre of the organisation.
describe('test.txt B5 — the project’s financial integration', () => {
  test('GP-T06: the final cost 2,1 M DA, +5 % of the budget, and nothing counted twice when the order is invoiced', async () => {
    const pme = await organisation('PUB-06');
    const second = await t.adult();
    const invited = await pme.call('POST', '/membres', { email: second.email, role: 'finance_manager' });
    await t.request('POST', `/fin/entreprise/invitations/${invited.body.membre.id}/accepter`, { user: second });
    const past = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
    const created = await pme.call('POST', '/projets', { name: 'Cas B', kind: 'investissement', budget: 2_000_000, currency: 'DZD' }, pme.owner, { 'Idempotency-Key': 'gpt06' });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const id = created.body.projet.id;
    const project = async () => (await pme.call('GET', '/projets')).body.projets.find((p) => p.id === id);

    const invoice = await pme.call('POST', `/projets/${id}/depenses`, { label: 'Travaux', amount: 1_200_000, currency: 'DZD', spentAt: past(10), proofRef: 'FA-1' }, pme.owner, { 'Idempotency-Key': 'gpt06-1' });
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${invoice.body.depense.id}/valider`, {}, second, { 'Idempotency-Key': 'gpt06-2' })).status, 200);
    const order = await pme.call('POST', `/projets/${id}/depenses`, { label: 'Commande machine', amount: 500_000, currency: 'DZD', spentAt: past(5), stage: 'committed' }, pme.owner, { 'Idempotency-Key': 'gpt06-3' });
    assert.equal(order.status, 201);

    let p = await project();
    assert.equal(p.calcul.coutFinal.resultat, null, 'without the rest to do, not computed — never 0');
    const updated = await pme.call('PUT', `/projets/${id}`, { remainingToDo: 400_000 }, pme.owner, { 'If-Match': String(p.version) });
    assert.equal(updated.status, 200, JSON.stringify(updated.body).slice(0, 300));
    p = await project();
    assert.equal(p.calcul.coutFinal.resultat, 2_100_000);
    assert.equal(p.calcul.ecartBudget.montant, 100_000);
    assert.equal(p.calcul.ecartBudget.taux.resultat, 0.05);

    // The order is invoiced and validated: it moves from committed to realised, the final cost stays 2,1 M DA.
    const orderId = order.body.depense.id;
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${orderId}/facturer`, { proofRef: 'FA-2' }, pme.owner, { 'Idempotency-Key': 'gpt06-4' })).status, 200);
    assert.equal((await pme.call('POST', `/projets/${id}/depenses/${orderId}/valider`, {}, second, { 'Idempotency-Key': 'gpt06-5' })).status, 200);
    p = await project();
    assert.deepEqual([p.calcul.realise.resultat, p.calcul.resteEngage.resultat, p.calcul.coutFinal.resultat], [1_700_000, 0, 2_100_000]);
  });

  test('the analytic key: the invoices of the project’s cost centre and their payments; another organisation’s centre is refused', async () => {
    const pme = await organisation('PUB-06');
    const other = await organisation('PUB-06');
    const centre = (await pme.call('POST', '/analytique/centres', { name: 'Projet ligne 2', code: 'P-L2', kind: 'projet' }, pme.owner, { 'Idempotency-Key': 'ak-1' })).body;
    const centreId = centre.centre?.id ?? centre.costCenter?.id ?? centre.id;
    assert.ok(centreId, JSON.stringify(centre).slice(0, 200));
    const foreign = (await other.call('POST', '/analytique/centres', { name: 'Autre', kind: 'projet' }, other.owner, { 'Idempotency-Key': 'ak-2' })).body;
    const foreignId = foreign.centre?.id ?? foreign.costCenter?.id ?? foreign.id;

    const refused = await pme.call('POST', '/projets', { name: 'Ligne 2', kind: 'investissement', budget: 1_000_000, currency: 'DZD', costCenterId: foreignId }, pme.owner, { 'Idempotency-Key': 'ak-3' });
    assert.equal(reason(refused), 'costCenterNotFound');
    const created = await pme.call('POST', '/projets', { name: 'Ligne 2', kind: 'investissement', budget: 1_000_000, currency: 'DZD', costCenterId: centreId }, pme.owner, { 'Idempotency-Key': 'ak-4' });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));

    const doc = async (kind, n, excl) => (await pme.call('POST', '/documents', { kind, number: `${kind}-${n}`, label: kind, issuedAt: new Date().toISOString().slice(0, 10), amountExcl: excl, taxAmount: 0, currency: 'DZD' }, pme.owner, { 'Idempotency-Key': `ak-doc-${kind}-${n}` })).body.document;
    const sale = await doc('sale', 1, 300_000);
    const purchase = await doc('purchase', 1, 120_000);
    await doc('purchase', 2, 999_000); // not tied to the project
    for (const d of [sale, purchase]) assert.equal((await pme.call('PUT', '/analytique/affectations', { documentId: d.id, costCenterId: centreId })).status, 200);
    await pme.call('POST', `/documents/${sale.id}/reglements`, { value: 100_000, receivedAt: new Date().toISOString().slice(0, 10), currency: 'DZD' }, pme.owner, { 'Idempotency-Key': 'ak-pay' });

    const p = (await pme.call('GET', '/projets')).body.projets.find((x) => x.id === created.body.projet.id);
    assert.equal(p.costCenter.name, 'Projet ligne 2');
    assert.deepEqual(
      { v: p.calcul.analytique.ventesHT, a: p.calcul.analytique.achatsHT, e: p.calcul.analytique.encaisse, n: p.calcul.analytique.pieces },
      { v: 300_000, a: 120_000, e: 100_000, n: 2 },
    );
  });

  test('B5: a purchase order and a validated entry tied to the project, shown beside its costs, never added to them', async () => {
    const pme = await organisation('PUB-06');
    const created = await pme.call('POST', '/projets', { name: 'Atelier', kind: 'investissement', budget: 1_000_000, currency: 'DZD' }, pme.owner, { 'Idempotency-Key': 'lk-1' });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 300));
    const id = created.body.projet.id;
    const supplier = (await pme.call('POST', '/tiers', { kind: 'supplier', name: 'Fournisseur Atelier' }, pme.owner, { 'Idempotency-Key': 'lk-2' })).body.tiers;
    const order = await pme.call('POST', '/achats/commandes', { contactId: supplier.id, orderedAt: new Date().toISOString().slice(0, 10), projectId: id, lines: [{ label: 'Établi', quantity: 2, unitPrice: 150_000 }] }, pme.owner, { 'Idempotency-Key': 'lk-3' });
    assert.ok(order.status < 300, JSON.stringify(order.body).slice(0, 300));
    const entry = await pme.call('POST', '/compta/ecritures', { journal: 'OD', date: new Date().toISOString().slice(0, 10), label: 'Petit matériel', projectId: id, lines: [{ account: '606', debit: 4_000_000 }, { account: '512', credit: 4_000_000 }] }, pme.owner, { 'Idempotency-Key': 'lk-4' });
    assert.equal(entry.status, 201, JSON.stringify(entry.body).slice(0, 300));
    // A draft is not tied yet: only validated entries count.
    let p = (await pme.call('GET', '/projets')).body.projets.find((x) => x.id === id);
    assert.equal(p.rattachements.ecritures.length, 0);
    assert.equal((await pme.call('POST', `/compta/ecritures/${entry.body.ecriture.id}/valider`, {}, pme.owner, { 'Idempotency-Key': 'lk-5' })).status, 200);
    p = (await pme.call('GET', '/projets')).body.projets.find((x) => x.id === id);
    assert.equal(p.rattachements.commandes.length, 1);
    assert.equal(p.rattachements.commandes[0].total, 300_000);
    assert.equal(p.rattachements.ecritures.length, 1);
    assert.equal(p.rattachements.chargesComptables, 4_000_000);
    assert.ok(!p.calcul.realise.resultat, 'the project’s own costs are unchanged: nothing counted twice');

    // An entry cannot name another organisation's project.
    const other = await organisation('PUB-06');
    const foreign = await other.call('POST', '/compta/ecritures', { journal: 'OD', date: new Date().toISOString().slice(0, 10), label: 'Ailleurs', projectId: id, lines: [{ account: '606', debit: 100 }, { account: '512', credit: 100 }] }, other.owner, { 'Idempotency-Key': 'lk-6' });
    assert.ok(foreign.status >= 400 && foreign.status < 500, String(foreign.status));
  });
});

describe('test.txt B6 — validation, change and closing of a project (GP-T08, GP-T09, GP-T10)', () => {
  // GP-T08 « hypothèse invalidée, jalon bloqué ; décision et preuve enregistrées ».
  test('GP-T08: a milestone resting on an invalidated hypothesis can be neither declared nor accepted; the result of the test stays', async () => {
    const st = await organisation('PUB-04');
    const project = (await st.call('POST', '/projets', { name: 'Lancement', kind: 'lancement', budget: 1_000_000, currency: 'DZD' })).body.projet;
    const hypothesis = (await st.call('POST', '/validation/hypotheses', { kind: 'prix', statement: 'Les clients paient 3 000 DA par mois', test: '10 pilotes', criterion: '3 pilotes sur 10 acceptent' })).body.hypothese;
    const other = await organisation('PUB-04');
    const foreign = (await other.call('POST', '/validation/hypotheses', { kind: 'prix', statement: 'Hypothèse d’une autre organisation' })).body.hypothese;
    assert.equal(reason(await st.call('POST', `/projets/${project.id}/jalons`, { label: 'Pilotes signés', weight: 40, hypothesisId: foreign.id }, st.owner, { 'Idempotency-Key': 'm-foreign' })), 'hypothesisNotFound');
    const created = await st.call('POST', `/projets/${project.id}/jalons`, { label: 'Pilotes signés', weight: 40, hypothesisId: hypothesis.id }, st.owner, { 'Idempotency-Key': 'm1' });
    assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
    const milestoneId = created.body.jalon?.id ?? created.body.milestone?.id ?? created.body.jalon;
    const step = (name, body, key) => st.call('POST', `/projets/${project.id}/jalons/${milestoneId}/${name}`, body, st.owner, { 'Idempotency-Key': key });

    // Still to test: the milestone goes on.
    assert.equal((await step('declarer', { proofRef: 'PV pilotes' }, 's1')).status, 200);
    // The test says otherwise: invalidated, with what it showed.
    const invalidated = await st.call('PUT', `/validation/hypotheses/${hypothesis.id}`, { status: 'invalidee', result: '2 pilotes sur 10 seulement' });
    assert.equal(invalidated.status, 200);
    const refused = await step('accepter', {}, 's2');
    assert.equal(refused.status, 409);
    assert.equal(reason(refused), 'hypothesisInvalidated');
    // Refusing it stays possible, and it cannot be declared again over the invalidated hypothesis.
    assert.equal((await step('refuser', {}, 's3')).status, 200);
    assert.equal(reason(await step('declarer', { proofRef: 'PV bis' }, 's4')), 'hypothesisInvalidated');
    const listed = (await st.call('GET', '/projets')).body.projets.find((p) => p.id === project.id);
    const m = listed.milestones.find((x) => x.label === 'Pilotes signés');
    assert.deepEqual([m.status, m.hypothesis.status, m.hypothesis.result], ['rejected', 'invalidee', '2 pilotes sur 10 seulement'], 'the decision and its proof kept');
    assert.ok(m.hypothesis.testedAt, 'dated');
    assert.equal(listed.calcul.avancement.resultat ?? 0, 0, 'no progress counted on it');
  });

  // GP-T09 « modification approuvée crée une nouvelle baseline ; ancienne intacte ».
  test('GP-T09: a revised budget is no longer the reference until approved again; the previous reference stays in the journal', async () => {
    const pme = await organisation('PUB-06');
    let project = (await pme.call('POST', '/projets', { name: 'Ligne 2', kind: 'investissement', budget: 1_000_000, currency: 'DZD' })).body.projet;
    project = (await pme.call('POST', `/projets/${project.id}/budget/approuver`, undefined, pme.owner, { 'If-Match': String(project.version), 'Idempotency-Key': 'a1' })).body.projet;
    assert.ok(project.budgetApprovedAt);
    project = (await pme.call('PUT', `/projets/${project.id}`, { budget: 1_200_000 }, pme.owner, { 'If-Match': String(project.version) })).body.projet;
    assert.equal(project.budgetApprovedAt, null, 'the change is not yet the reference');
    project = (await pme.call('POST', `/projets/${project.id}/budget/approuver`, undefined, pme.owner, { 'If-Match': String(project.version), 'Idempotency-Key': 'a2' })).body.projet;
    assert.ok(project.budgetApprovedAt, 'approved: the new reference');
    const journal = await t.prisma.finOrganizationJournal.findMany({ where: { objectId: project.id, action: { in: ['project.budgetApproved', 'project.budgetRevised'] } }, orderBy: { createdAt: 'asc' } });
    assert.deepEqual(journal.map((j) => [j.action, j.details.budget ?? j.details.from, j.details.to ?? null]), [
      ['project.budgetApproved', 1_000_000, null],
      ['project.budgetRevised', 1_000_000, 1_200_000],
      ['project.budgetApproved', 1_200_000, null],
    ], 'the previous reference intact');
  });

  // GP-T10 « obligation ouverte maintenue ; export et audit disponibles ».
  test('GP-T10: a closed project keeps the organisation’s obligations; its file exports with its journal, a formula neutralised', async () => {
    const ae = await organisation('PUB-02');
    const calendar = await ae.call('GET', '/fiscalite?year=2027');
    assert.equal(calendar.status, 200, 'the auto-entrepreneur has a fiscal calendar');
    const before = calendar.body;
    let project = (await ae.call('POST', '/projets', { name: '=Offre atelier', kind: 'prestation', budget: 20_000_00, currency: 'DZD' })).body.projet;
    const dossier = { model: 'GP01', mode: 'essentiel', tools: ['swot', 'smart'], swot: [{ id: 'S1', category: 'S', label: 'Savoir-faire', proof: null, impact: 4, urgency: 2, confirmed: true }], strategies: [], smart: [{ id: 'O1', label: '3 commandes', indicator: 'Commandes', base: 0, target: 3, operator: '>=', unit: 'commandes', dueAt: '2027-02-01', owner: 'Porteur', status: 'en_cours', measure: null }], bmc: { segments: '', valeur: '', canaux: '', relations: '', revenus: '', ressources: '', activites: '', partenaires: '', couts: '' }, chrono: { startAt: null, unit: 'semaine', items: [{ id: 'A1', label: 'Cadrer', from: 1, to: 2, prereq: null, owner: null, status: 'fait' }] }, checklist: [], indicators: [{ id: 'I1', label: 'CA cumulé', value: null }] };
    project = (await ae.call('PUT', `/projets/${project.id}/dossier`, dossier, ae.owner, { 'If-Match': String(project.version) })).body.projet;
    const closed = await ae.call('PUT', `/projets/${project.id}`, { status: 'done' }, ae.owner, { 'If-Match': String(project.version) });
    assert.equal(closed.status, 200);
    const after = (await ae.call('GET', '/fiscalite?year=2027')).body;
    assert.deepEqual(JSON.stringify(after.echeances ?? after), JSON.stringify(before.echeances ?? before), 'the obligations of the organisation unchanged by the closing');

    const exported = await ae.call('GET', `/projets/${project.id}/export`);
    assert.equal(exported.status, 200);
    const csv = exported.text ?? exported.body;
    assert.equal(typeof csv, 'string');
    for (const sheet of ['"Cadrage"', '"SWOT"', '"SMART"', '"Planning"', '"KPI"', '"Journal"']) assert.ok(csv.includes(sheet), sheet);
    assert.ok(csv.includes(`"'=Offre atelier"`), 'a name starting like a formula is neutralised');
    assert.ok(csv.includes('"20000.00"'), 'the budget in units of the currency');
    assert.ok(csv.includes('"non mesuré"'), 'a missing measure is said, never 0');
    assert.ok(csv.includes('"project.updated"') && csv.includes('"project.dossier"'), 'the audit');
    assert.equal(await t.prisma.finOrganizationJournal.count({ where: { objectId: project.id, action: 'project.exported' } }), 1);
    const outsider = await t.adult();
    assert.ok([403, 404].includes((await ae.call('GET', `/projets/${project.id}/export`, undefined, outsider)).status));
  });
});
