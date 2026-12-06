import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Lot Q (2026-12-06, public_cible 05/06/07): the purchasing chain — suppliers and their evaluation (ECR-0258),
// purchase orders (ECR-0259), receptions, refusals and returns (ECR-0260) — one month of a plant's flour.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T08:00:00.000Z`;

async function setUp(publicKey = 'PUB-07') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Biscuiterie Rouiba', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const ok = async (method, path, json, user = owner) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  const member = async (role) => {
    const user = await t.adult();
    const invited = await ok('POST', '/membres', { email: user.email, role });
    await t.request('POST', `/fin/entreprise/invitations/${invited.membre.id}/accepter`, { user });
    return user;
  };
  return { owner, call, ok, member };
}

async function supplierAndFlour(ok) {
  const supplier = (await ok('POST', '/tiers', { kind: 'supplier', name: 'Minoterie du Sahel' })).tiers;
  const flour = (await ok('POST', '/stock/articles', { name: 'Farine', unit: 'kg' })).article;
  return { supplier, flour };
}

// 1 000 kg of flour at 100 DA, and its transport (a service: no stock).
const orderBody = (supplier, flour, extra = {}) => ({
  contactId: supplier.id,
  orderedAt: day('2026-11-02'),
  expectedAt: day('2026-11-06'),
  category: 'matieres',
  lines: [
    { itemId: flour.id, label: 'Farine T55', quantity: 1000, unitPrice: 10_000 },
    { label: 'Transport', quantity: 1, unitPrice: 500_000 },
  ],
  ...extra,
});

describe('purchase orders and receptions (ECR-0259, ECR-0260)', () => {
  test('create, approve, receive with a refusal, receive the rest; the commitment, the budget, the stock', async () => {
    const { ok, call, member } = await setUp();
    const { supplier, flour } = await supplierAndFlour(ok);
    await ok('PUT', `/achats/fournisseurs/${supplier.id}`, { paymentTerms: '30j', leadTimeDays: 4 });
    await ok('PUT', '/budgets', { category: 'matieres', month: '2026-11', amount: 20_000_000 });
    const order = (await ok('POST', '/achats/commandes', orderBody(supplier, flour))).commande;
    assert.match(order.number, /^BC-2026-0001$/);
    assert.equal(order.paymentTerms, '30j', 'the supplier’s terms by default');

    let view = await ok('GET', '/achats?mois=2026-11');
    let row = view.commandes.find((o) => o.id === order.id);
    assert.deepEqual([row.statut, row.total, row.engage], ['draft', 10_500_000, 0], 'a draft commits nothing');

    // The collaborator orders, but does not approve.
    const collaborator = await member('collaborator');
    const refused = await call('POST', `/achats/commandes/${order.id}/approuver`, {}, collaborator);
    assert.equal(refused.status, 403);
    // A draft is not received.
    const early = await call('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-08'), proof: 'BL-1', lines: [{ orderLineId: row.lignes[0].id, received: 1, accepted: 1 }] });
    assert.equal(early.body.error.details.reason, 'orderNotApproved');

    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});
    view = await ok('GET', '/achats?mois=2026-11');
    row = view.commandes.find((o) => o.id === order.id);
    assert.equal(row.engage, 10_500_000);
    assert.deepEqual(view.budgets[0], { categorie: 'matieres', mois: '2026-11', budget: 20_000_000, reel: 0, engage: 10_500_000, reste: 9_500_000 });

    const [flourLine, transportLine] = row.lignes;
    // A refusal says why.
    const noDefect = await call('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-08'), proof: 'BL-1', lines: [{ orderLineId: flourLine.id, received: 600, accepted: 580 }] });
    assert.equal(noDefect.body.error.details.reason, 'defectRequired');
    // 600 kg came, 20 kg torn: 580 kept; the transport is done.
    await ok('POST', `/achats/commandes/${order.id}/receptions`, {
      receivedAt: day('2026-11-08'),
      proof: 'BL-1',
      lines: [
        { orderLineId: flourLine.id, received: 600, accepted: 580, lotRef: 'F-77', defect: 'Sacs déchirés' },
        { orderLineId: transportLine.id, received: 1, accepted: 1 },
      ],
    });
    view = await ok('GET', '/achats?mois=2026-11');
    row = view.commandes.find((o) => o.id === order.id);
    assert.equal(row.statut, 'partial');
    assert.deepEqual([row.lignes[0].accepte, row.lignes[0].refuse, row.lignes[0].reste, row.lignes[0].ecart], [580, 20, 420, 420]);
    assert.equal(row.engage, 4_200_000);
    assert.equal(row.valeurRecue, 6_300_000);
    assert.equal(row.ecartReception, true);
    assert.equal(row.enRetard, true, 'expected on the 6th, still open');
    let stock = (await ok('GET', '/stock')).articles.find((a) => a.id === flour.id);
    assert.equal(stock.quantite, 580);

    // More than ordered is refused (the surplus is another order).
    const over = await call('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-09'), proof: 'BL-2', lines: [{ orderLineId: flourLine.id, received: 500, accepted: 500 }] });
    assert.equal(over.body.error.details.reason, 'overReception');
    assert.equal(over.body.error.details.left, 420);
    // A partly received order is not cancelled.
    const cancel = await call('POST', `/achats/commandes/${order.id}/annuler`, { reason: 'Trop tard' });
    assert.equal(cancel.body.error.details.reason, 'orderPartlyReceived');

    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-09'), proof: 'BL-2', lines: [{ orderLineId: flourLine.id, received: 420, accepted: 420 }] });
    view = await ok('GET', '/achats?mois=2026-11');
    row = view.commandes.find((o) => o.id === order.id);
    assert.deepEqual([row.statut, row.engage, row.valeurRecue, row.aFacturer], ['received', 0, 10_500_000, 10_500_000]);

    // The supplier's invoice: tied to the order, it brings nothing more into the stock.
    await ok('POST', `/achats/commandes/${order.id}/facture`, { number: 'MS-2026-118', issuedAt: day('2026-11-10'), dueAt: day('2026-12-10'), amountExcl: 10_600_000, taxAmount: 2_014_000 });
    stock = (await ok('GET', '/stock')).articles.find((a) => a.id === flour.id);
    assert.equal(stock.quantite, 1000, 'the reception brought the flour, not the invoice');
    view = await ok('GET', '/achats?mois=2026-11');
    row = view.commandes.find((o) => o.id === order.id);
    assert.deepEqual([row.facture, row.ecartFacture, row.aFacturer], [10_600_000, 100_000, 0]);
    assert.deepEqual(view.budgets[0], { categorie: 'matieres', mois: '2026-11', budget: 20_000_000, reel: 10_600_000, engage: 0, reste: 9_400_000 });
  });

  test('cancel a draft or an approved order with its reason; close the rest of a partial one', async () => {
    const { ok, call } = await setUp('PUB-05');
    const { supplier, flour } = await supplierAndFlour(ok);
    const first = (await ok('POST', '/achats/commandes', orderBody(supplier, flour))).commande;
    assert.equal((await call('POST', `/achats/commandes/${first.id}/annuler`, {})).body.error.details.reason, 'cancelReasonRequired');
    await ok('POST', `/achats/commandes/${first.id}/annuler`, { reason: 'Prix revu' });
    const second = (await ok('POST', '/achats/commandes', orderBody(supplier, flour, { orderedAt: day('2026-11-03') }))).commande;
    assert.equal(second.number, 'BC-2026-0002');
    await ok('POST', `/achats/commandes/${second.id}/approuver`, {});
    const lines = (await ok('GET', '/achats')).commandes.find((o) => o.id === second.id).lignes;
    await ok('POST', `/achats/commandes/${second.id}/receptions`, { receivedAt: day('2026-11-05'), proof: 'BL-9', lines: [{ orderLineId: lines[0].id, received: 300, accepted: 300 }] });
    await ok('POST', `/achats/commandes/${second.id}/solder`, { reason: 'Le reste ne viendra pas' });
    const row = (await ok('GET', '/achats')).commandes.find((o) => o.id === second.id);
    assert.deepEqual([row.statut, row.engage, row.motifAnnulation], ['received', 0, 'Le reste ne viendra pas']);
    assert.equal((await ok('GET', '/achats')).commandes.find((o) => o.id === first.id).statut, 'cancelled');
  });
});

describe('suppliers and their evaluation (ECR-0258)', () => {
  test('conform deliveries, on time, the delay, the score explained, the exposure; a risk flagged', async () => {
    const { ok, call } = await setUp();
    const { supplier, flour } = await supplierAndFlour(ok);
    const order = (await ok('POST', '/achats/commandes', orderBody(supplier, flour))).commande;
    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});
    const [flourLine, transportLine] = (await ok('GET', '/achats')).commandes[0].lignes;
    // Two deliveries, 2 and 3 days late; the first with a refusal.
    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-08'), proof: 'BL-1', lines: [{ orderLineId: flourLine.id, received: 600, accepted: 580, defect: 'Humidité' }, { orderLineId: transportLine.id, received: 1, accepted: 1 }] });
    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-09'), proof: 'BL-2', lines: [{ orderLineId: flourLine.id, received: 400, accepted: 400 }] });
    const view = await ok('GET', '/achats');
    const s = view.fournisseurs.find((f) => f.id === supplier.id);
    assert.deepEqual(
      [s.evaluation.receptions, s.evaluation.conformes, s.evaluation.tauxConformite, s.evaluation.enRetard, s.evaluation.tauxPonctualite, s.evaluation.retardMoyenJours, s.evaluation.delaiMoyenJours, s.evaluation.score],
      [2, 1, 50, 2, 0, 2.5, 6.5, 25],
    );
    // 20 kg still awaited at 100 DA; nothing invoiced yet.
    assert.deepEqual([s.engage, s.du, s.exposition], [200_000, 0, 200_000]);

    assert.equal((await call('PUT', `/achats/fournisseurs/${supplier.id}/risque`, { flagged: true })).body.error.details.reason, 'riskNoteRequired');
    await ok('PUT', `/achats/fournisseurs/${supplier.id}/risque`, { flagged: true, note: 'Retards répétés' });
    const flagged = (await ok('GET', '/achats')).fournisseurs.find((f) => f.id === supplier.id);
    assert.equal(flagged.risque.note, 'Retards répétés');
    await ok('PUT', `/achats/fournisseurs/${supplier.id}/risque`, { flagged: false });
    assert.equal((await ok('GET', '/achats')).fournisseurs.find((f) => f.id === supplier.id).risque, null);
  });

  test('the storekeeper receives, sees no price and orders nothing; another public has no purchasing', async () => {
    const { ok, call, member } = await setUp();
    const { supplier, flour } = await supplierAndFlour(ok);
    const order = (await ok('POST', '/achats/commandes', orderBody(supplier, flour))).commande;
    await ok('POST', `/achats/commandes/${order.id}/approuver`, {});
    const keeper = await member('storekeeper');
    const theirs = await ok('GET', '/achats', undefined, keeper);
    const line = theirs.commandes[0].lignes[0];
    assert.equal(line.prixUnitaire, undefined);
    assert.equal(theirs.commandes[0].total, undefined);
    assert.equal(theirs.fournisseurs[0].exposition, undefined);
    assert.equal(theirs.budgets, undefined);
    await ok('POST', `/achats/commandes/${order.id}/receptions`, { receivedAt: day('2026-11-06'), proof: 'BL-1', lines: [{ orderLineId: line.id, received: 1000, accepted: 1000 }] }, keeper);
    assert.equal((await call('POST', '/achats/commandes', orderBody(supplier, flour), keeper)).status, 403);

    const other = await setUp('PUB-03');
    const res = await other.call('GET', '/achats');
    assert.equal(res.status, 403);
    assert.equal(res.body.error.details.reason, 'moduleNotForPublic');
  });
});
