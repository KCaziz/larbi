import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Lot Q, 2nd part (2026-12-06, public_cible 05/06/07 and 04): depots, transfers and counts (ECR-0261), customer
// orders reserved, delivered and invoiced (ECR-0262), cost centres and their keys (ECR-0263, ECR-0230).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (iso) => `${iso}T08:00:00.000Z`;

async function setUp(publicKey = 'PUB-06') {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atlas Équipements', currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
  const ok = async (method, path, json, user = owner) => {
    const res = await call(method, path, json, user);
    assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
    return res.body;
  };
  return { owner, call, ok };
}

// 100 boxes of screws at 10 DA each, in the main depot.
async function screws(ok) {
  const item = (await ok('POST', '/stock/articles', { name: 'Vis inox', unit: 'boîte' })).article;
  await ok('POST', '/stock/mouvements', { itemId: item.id, kind: 'in', quantity: 100, totalCost: 100_000, lotRef: 'V-01', movedAt: day('2026-11-02') });
  return item;
}

describe('depots, transfers, counts (ECR-0261)', () => {
  test('a transfer carries its value; a count books its gaps; the minimum and the shortage rate', async () => {
    const { ok, call } = await setUp();
    const item = await screws(ok);
    const oran = (await ok('POST', '/depots', { name: 'Dépôt Oran', code: 'ORN' })).depot;
    assert.equal((await call('POST', '/depots', { name: 'Dépôt Oran' })).status, 409);
    assert.equal((await call('POST', '/depots/transferts', { itemId: item.id, fromDepotId: oran.id, toDepotId: oran.id, quantity: 1, movedAt: day('2026-11-05') })).body.error.details.reason, 'sameDepot');
    await ok('POST', '/depots/transferts', { itemId: item.id, toDepotId: oran.id, quantity: 30, movedAt: day('2026-11-05') });
    const tooMuch = await call('POST', '/depots/transferts', { itemId: item.id, fromDepotId: oran.id, quantity: 80, movedAt: day('2026-11-06') });
    assert.deepEqual([tooMuch.body.error.details.reason, tooMuch.body.error.details.available], ['notEnoughInDepot', 30]);

    let view = await ok('GET', '/depots');
    let row = view.articles.find((a) => a.id === item.id);
    assert.deepEqual([row.quantite, row.valeur, row.cump], [100, 100_000, 1000]);
    assert.deepEqual(row.parDepot, [{ depotId: null, quantite: 70 }, { depotId: oran.id, quantite: 30 }]);

    // Oran counts 27 (3 missing), the main depot 72 (2 found).
    await ok('POST', '/depots/inventaires', { depotId: oran.id, countedAt: day('2026-11-20'), lines: [{ itemId: item.id, counted: 27 }] });
    await ok('POST', '/depots/inventaires', { countedAt: day('2026-11-20'), lines: [{ itemId: item.id, counted: 72 }] });
    view = await ok('GET', '/depots');
    row = view.articles.find((a) => a.id === item.id);
    // The loss stays in the cost of the remaining units (the client's rule); the surplus enters at 10 DA.
    assert.deepEqual([row.quantite, row.valeur], [99, 102_000]);
    const oranCount = view.inventaires.find((i) => i.depotId === oran.id);
    assert.deepEqual(oranCount.lignes[0], { itemId: item.id, theorique: 30, compte: 27, ecart: -3, valeurEcart: -3000 });
    assert.match(oranCount.numero, /^INV-2026-000\d$/);

    await ok('PUT', `/depots/articles/${item.id}/minimum`, { minStock: 120 });
    view = await ok('GET', '/depots');
    assert.equal(view.articles.find((a) => a.id === item.id).sousMinimum, true);
    assert.deepEqual([view.alertes.sousMinimum.length, view.alertes.tauxRupture], [1, 100]);
  });
});

describe('customer orders (ECR-0262)', () => {
  test('reserve, deliver from the lots, invoice what is delivered — the stock drawn once', async () => {
    const { ok, call } = await setUp();
    const item = await screws(ok);
    const client = (await ok('POST', '/tiers', { kind: 'client', name: 'BTP El Amel' })).tiers;
    const order = (
      await ok('POST', '/commandes-clients', {
        contactId: client.id,
        orderedAt: day('2026-11-08'),
        wantedAt: day('2026-11-15'),
        lines: [
          { itemId: item.id, label: 'Vis inox', quantity: 50, unitPrice: 2500, discountRate: 10 },
          { label: 'Pose', quantity: 1, unitPrice: 20_000 },
        ],
      })
    ).commande;
    assert.equal(order.number, 'CC-2026-0001');
    let view = await ok('GET', '/commandes-clients');
    let row = view.commandes[0];
    // 50 × 25 DA less 10 % = 1 125 DA, and the fitting: « CA commandes », distinct from what is invoiced.
    assert.deepEqual([row.statut, row.montantNet, row.margeAttendue], ['draft', 132_500, 62_500]);
    assert.equal(view.indicateurs.caCommandes, 0, 'a draft is not an open order');

    await ok('POST', `/commandes-clients/${order.id}/confirmer`, {});
    let stock = (await ok('GET', '/depots')).articles.find((a) => a.id === item.id);
    assert.deepEqual([stock.quantite, stock.reserve, stock.disponible], [100, 50, 50]);

    const [screwLine, fittingLine] = (await ok('GET', '/commandes-clients')).commandes[0].lignes;
    await ok('POST', `/commandes-clients/${order.id}/livraisons`, { deliveredAt: day('2026-11-10'), lines: [{ lineId: screwLine.id, quantity: 30 }, { lineId: fittingLine.id, quantity: 1 }] });
    const over = await call('POST', `/commandes-clients/${order.id}/livraisons`, { deliveredAt: day('2026-11-11'), lines: [{ lineId: screwLine.id, quantity: 25 }] });
    assert.deepEqual([over.body.error.details.reason, over.body.error.details.left], ['overDelivery', 20]);
    stock = (await ok('GET', '/depots')).articles.find((a) => a.id === item.id);
    assert.deepEqual([stock.quantite, stock.reserve], [70, 20]);

    const invoice = (await ok('POST', `/commandes-clients/${order.id}/facture`, { issuedAt: day('2026-11-12'), dueAt: day('2026-12-12') })).document;
    // 30 × 22.50 DA + 200 DA; its cost of sales is what the delivery drew (30 × 10 DA).
    assert.equal(invoice.amountExcl, 87_500);
    stock = (await ok('GET', '/depots')).articles.find((a) => a.id === item.id);
    assert.equal(stock.quantite, 70, 'the invoice did not draw the stock again');
    const documents = (await ok('GET', '/documents')).documents;
    assert.equal(documents.find((d) => d.id === invoice.id).costExcl, 30_000);
    assert.equal((await call('POST', `/commandes-clients/${order.id}/facture`, { issuedAt: day('2026-11-12') })).body.error.details.reason, 'nothingToInvoice');

    view = await ok('GET', '/commandes-clients');
    row = view.commandes[0];
    assert.deepEqual([row.statut, row.factureHT, row.cycleJours, row.lignes[0].aLivrer, row.lignes[0].aFacturer], ['partial', 87_500, 2, 20, 0]);
    await ok('POST', `/commandes-clients/${order.id}/livraisons`, { deliveredAt: day('2026-11-14'), lines: [{ lineId: screwLine.id, quantity: 20 }] });
    assert.equal((await ok('GET', '/commandes-clients')).commandes[0].statut, 'delivered');
    assert.equal((await call('POST', `/commandes-clients/${order.id}/annuler`, { reason: 'x' })).body.error.details.reason, 'orderClosed');

    // Not enough in stock: refused, nothing moved.
    const big = (await ok('POST', '/commandes-clients', { contactId: client.id, orderedAt: day('2026-11-20'), lines: [{ itemId: item.id, label: 'Vis inox', quantity: 500, unitPrice: 2500 }] })).commande;
    await ok('POST', `/commandes-clients/${big.id}/confirmer`, {});
    const bigLine = (await ok('GET', '/commandes-clients')).commandes.find((o) => o.id === big.id).lignes[0];
    const short = await call('POST', `/commandes-clients/${big.id}/livraisons`, { deliveredAt: day('2026-11-21'), lines: [{ lineId: bigLine.id, quantity: 500 }] });
    assert.equal(short.body.error.details.reason, 'notEnoughStock');
    assert.equal((await ok('GET', '/depots')).articles.find((a) => a.id === item.id).quantite, 50);
  });
});

describe('cost centres (ECR-0263, ECR-0230)', () => {
  test('direct costs, common costs by a validated key, margins, budget gap, management result', async () => {
    const { ok, call } = await setUp();
    const atelier = (await ok('POST', '/analytique/centres', { name: 'Atelier', kind: 'centre', monthlyBudget: 50_000 })).centre;
    const projet = (await ok('POST', '/analytique/centres', { name: 'Chantier Arzew', kind: 'projet' })).centre;
    const doc = async (json) => (await ok('POST', '/documents', { issuedAt: day('2026-11-10'), currency: 'DZD', ...json })).document;
    const sale = await doc({ kind: 'sale', label: 'Chantier Arzew', amountExcl: 200_000 });
    const direct = await doc({ kind: 'purchase', number: 'F-1', label: 'Matériaux chantier', amountExcl: 60_000 });
    await doc({ kind: 'purchase', number: 'F-2', label: 'Loyer', amountExcl: 40_000 });
    const tools = await doc({ kind: 'purchase', number: 'F-3', label: 'Outillage', amountExcl: 30_000 });
    for (const [d, c] of [[sale, projet], [direct, projet], [tools, atelier]]) await ok('PUT', '/analytique/affectations', { documentId: d.id, costCenterId: c.id });

    let view = await ok('GET', '/analytique?mois=2026-11');
    assert.equal(view.chargesCommunes, 40_000);
    assert.equal(view.centres.find((c) => c.id === projet.id).coutsAlloues, null, 'no key validated: not computed');

    assert.deepEqual((await call('PUT', '/analytique/cles', { month: '2026-11', shares: [{ costCenterId: atelier.id, share: 25 }, { costCenterId: projet.id, share: 70 }] })).body.error.details, { reason: 'keysNot100', total: 95 });
    await ok('PUT', '/analytique/cles', { month: '2026-11', basis: 'Surface occupée', shares: [{ costCenterId: atelier.id, share: 25 }, { costCenterId: projet.id, share: 75 }] });
    view = await ok('GET', '/analytique?mois=2026-11');
    const a = view.centres.find((c) => c.id === atelier.id);
    const p = view.centres.find((c) => c.id === projet.id);
    assert.deepEqual([a.coutsDirects, a.coutsAlloues, a.coutComplet, a.ecartBudget, a.partDepenses], [30_000, 10_000, 40_000, -10_000, 33.33]);
    assert.deepEqual([p.ventes, p.coutsDirects, p.coutsAlloues, p.margeBrute, p.tauxMargeBrute, p.margeNette, p.partDepenses], [200_000, 60_000, 30_000, 140_000, 70, 110_000, 66.67]);
    assert.deepEqual(view.resultatGestion, { ventes: 200_000, charges: 130_000, resultat: 70_000 });

    const other = await setUp('PUB-05');
    assert.equal((await other.call('GET', '/analytique')).body.error.details.reason, 'moduleNotForPublic');
  });
});
