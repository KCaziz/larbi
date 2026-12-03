import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// Audit de cohérence, troisième série (suite, 2026-12-03) : l'espace
// professionnel — factures, règlements, avoirs, acomptes, achats et stock.
// Après chaque action, on relit les documents, le tableau de bord et le stock :
//   B1  chaque facture : net = total − avoirs ; restant = net − réglé, jamais négatif ;
//       « soldée » quand le restant est nul ;
//   B2  créances = Σ restants des factures de vente ; dettes = Σ restants des achats ;
//   B3  encaissements = Σ règlements des ventes ; décaissements = Σ règlements des achats ;
//       trésorerie = encaissements − décaissements ;
//   B4  chiffre d'affaires facturé = Σ HT des factures de vente − Σ HT des avoirs ;
//   B5  stock d'un article = reçu − sorti − pertes ; valeur = Σ restant × coût du lot.

let t;
let call;
let clientId;
const DA = (n) => n * 100;
const daysAgo = (n) => new Date(Date.now() - n * 86_400_000).toISOString();

before(async () => {
  t = await boot({ subscribers: true });
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'PME Audit', currency: 'DZD', publicKey: 'PUB-06' } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
  clientId = (await call('POST', '/tiers', { kind: 'client', name: 'Atlas' })).body.tiers.id;
});
after(() => t.close());

const ok = async (method, path, json) => {
  const res = await call(method, path, json);
  assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
  return res.body;
};
const sale = (json) => ok('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: clientId, label: 'Vente', issuedAt: daysAgo(3), dueAt: daysAgo(-30), currency: 'DZD', ...json });
let supplierNumber = 0;
const purchase = (json) => ok('POST', '/documents', { docType: 'invoice', kind: 'purchase', number: `FOUR-${(supplierNumber += 1)}`, label: 'Achat', issuedAt: daysAgo(5), currency: 'DZD', ...json });

async function auditBusiness() {
  const problems = [];
  const check = (cond, message) => cond || problems.push(message);
  const documents = (await ok('GET', '/documents')).documents.filter((d) => !d.deletedAt);
  const invoices = documents.filter((d) => d.docType === 'invoice' && d.state !== 'draft' && d.state !== 'cancelled');
  const notes = documents.filter((d) => d.docType === 'credit_note');
  let receivables = 0;
  let payables = 0;
  let refunds = 0;
  for (const doc of invoices) {
    const r = doc.reglement;
    if (!r) continue;
    const name = `${doc.kind === 'sale' ? 'vente' : 'achat'} ${doc.number}`;
    check(r.net === r.total - r.credited, `B1 ${name} : net ${r.net} ≠ total ${r.total} − avoirs ${r.credited}`);
    // A negative remainder is an overpayment (credited after being paid): « à rembourser » on screen.
    check(r.outstanding === r.net - r.settled, `B1 ${name} : restant ${r.outstanding} ≠ net ${r.net} − réglé ${r.settled}`);
    check((r.outstanding < 0) === (r.state === 'overpaid'), `B1 ${name} : restant ${r.outstanding} et état « ${r.state} »`);
    check((r.outstanding === 0) === (r.state === 'paid' || r.state === 'cancelled'), `B1 ${name} : restant ${r.outstanding} et état « ${r.state} »`);
    const noted = (doc.avoirs ?? []).reduce((sum, note) => sum + note.total, 0);
    check(noted === r.credited, `B1 ${name} : avoirs listés ${noted} ≠ avoirs déduits ${r.credited}`);
    // Paid, then credited: what was paid beyond the net is owed back to the client.
    if (doc.kind === 'sale') refunds += Math.max(0, -r.outstanding);
    if (doc.kind === 'sale') receivables += Math.max(0, r.outstanding);
    else payables += Math.max(0, r.outstanding);
  }
  const board = await ok('GET', '/tableau-de-bord');
  const v = (answer) => answer?.resultat ?? 0;
  check(v(board.creances) === receivables, `B2 créances ${v(board.creances)} ≠ Σ restants des ventes ${receivables}`);
  check(v(board.aRembourser) === refunds, `B2 à rembourser ${v(board.aRembourser)} ≠ Σ trop-perçus après avoir ${refunds}`);
  check(v(board.dettes) === payables, `B2 dettes ${v(board.dettes)} ≠ Σ restants des achats ${payables}`);
  const settled = (kind) => invoices.filter((d) => d.kind === kind && d.reglement).reduce((sum, d) => sum + d.reglement.settled, 0);
  check(v(board.encaissements) === settled('sale'), `B3 encaissements ${v(board.encaissements)} ≠ Σ réglé des ventes ${settled('sale')}`);
  check(v(board.decaissements) === settled('purchase'), `B3 décaissements ${v(board.decaissements)} ≠ Σ réglé des achats ${settled('purchase')}`);
  check(v(board.tresorerie) === v(board.encaissements) - v(board.decaissements), `B3 trésorerie ${v(board.tresorerie)} ≠ encaissements − décaissements`);
  const billed = invoices.filter((d) => d.kind === 'sale').reduce((sum, d) => sum + d.amountExcl, 0) - notes.filter((d) => d.kind === 'sale').reduce((sum, d) => sum + d.amountExcl, 0);
  check(v(board.caFacture) === billed, `B4 CA facturé ${v(board.caFacture)} ≠ Σ HT ventes − Σ HT avoirs ${billed}`);
  for (const item of (await ok('GET', '/stock')).articles ?? []) {
    const lots = item.lots ?? [];
    const quantity = lots.reduce((sum, lot) => sum + lot.received - lot.outs - lot.losses, 0);
    // A loss is borne by the units left: the lot's cost over its net units, unrounded.
    const value = lots.reduce((sum, lot) => sum + (lot.net > 0 ? Math.round((lot.totalCost * lot.remaining) / lot.net) : 0), 0);
    check(item.quantite === quantity, `B5 « ${item.name} » : quantité ${item.quantite} ≠ reçu − sorti − pertes ${quantity}`);
    check(item.valeur === value, `B5 « ${item.name} » : valeur ${item.valeur} ≠ Σ restant × coût ${value} — lots ${JSON.stringify(lots.map((l) => ({ r: l.received, o: l.outs, p: l.losses, n: l.net, rest: l.remaining, cost: l.totalCost, unit: l.unitCost, v: l.value })))}`);
    check(item.quantite >= 0, `B5 « ${item.name} » : stock négatif ${item.quantite}`);
  }
  return problems;
}

async function steps(list) {
  const problems = [];
  for (const [label, action] of list) {
    try {
      await action();
    } catch (err) {
      problems.push(`[${label}] ${err.message.slice(0, 300)}`);
      continue;
    }
    problems.push(...(await auditBusiness()).map((p) => `[${label}] ${p}`));
  }
  assert.deepEqual(problems, [], `\n${problems.join('\n')}`);
}

// An answer that must be a refusal (4xx), never a silent acceptance.
const refused = async (label, method, path, json) => {
  const res = await call(method, path, json);
  if (res.status < 400) throw new Error(`${label} : accepté (${res.status}) alors qu’il devait être refusé`);
};

describe('Espace professionnel — factures et règlements', () => {
  test('E1 — vente réglée en deux fois, puis soldée ; achat réglé', async () => {
    let invoice;
    let bought;
    await steps([
      ['facture de vente', async () => {
        invoice = (await sale({ lines: [{ label: 'Mission', quantity: 3, unitPrice: DA(10_000) }], taxAmount: DA(5_700) })).document;
      }],
      ['premier règlement', () => ok('POST', `/documents/${invoice.id}/reglements`, { value: DA(15_000), currency: 'DZD', receivedAt: daysAgo(2) })],
      ['solde du règlement', () => ok('POST', `/documents/${invoice.id}/reglements`, { value: DA(20_700), currency: 'DZD', receivedAt: daysAgo(1) })],
      ['trop-perçu refusé', () => refused('un règlement au-delà du restant', 'POST', `/documents/${invoice.id}/reglements`, { value: DA(100), currency: 'DZD', receivedAt: daysAgo(0) })],
      ['facture d’achat', async () => {
        bought = (await purchase({ lines: [{ label: 'Fournitures', quantity: 1, unitPrice: DA(8_000) }] })).document;
      }],
      ['achat réglé', () => ok('POST', `/documents/${bought.id}/reglements`, { value: DA(8_000), currency: 'DZD', receivedAt: daysAgo(1) })],
    ]);
  });

  test('E2 — avoirs : partiel, puis au-delà du restant', async () => {
    let invoice;
    await steps([
      ['facture', async () => {
        invoice = (await sale({ lines: [{ label: 'Produit', quantity: 2, unitPrice: DA(5_000) }] })).document;
      }],
      ['règlement partiel', () => ok('POST', `/documents/${invoice.id}/reglements`, { value: DA(6_000), currency: 'DZD', receivedAt: daysAgo(1) })],
      ['avoir partiel', () => ok('POST', `/documents/${invoice.id}/avoirs`, { issuedAt: daysAgo(0), amountExcl: DA(1_000) })],
      ['avoir au-delà du restant : 1 000 à rembourser', () => ok('POST', `/documents/${invoice.id}/avoirs`, { issuedAt: daysAgo(0), amountExcl: DA(4_000) })],
      ['avoir au-delà de la facture refusé', () => refused('un avoir plus grand que la facture', 'POST', `/documents/${invoice.id}/avoirs`, { issuedAt: daysAgo(0), amountExcl: DA(50_000) })],
    ]);
  });

  test('E3 — modifier ou supprimer une facture émise et réglée', async () => {
    let invoice;
    await steps([
      ['facture réglée en partie', async () => {
        invoice = (await sale({ lines: [{ label: 'Service', quantity: 1, unitPrice: DA(12_000) }] })).document;
        await ok('POST', `/documents/${invoice.id}/reglements`, { value: DA(2_000), currency: 'DZD', receivedAt: daysAgo(1) });
      }],
      ['modification d’une facture émise refusée', () => refused('modifier une facture émise', 'PUT', `/documents/${invoice.id}`, { label: 'Autre', amountExcl: DA(1) })],
      ['suppression d’une facture réglée refusée', () => refused('supprimer une facture réglée', 'DELETE', `/documents/${invoice.id}`)],
    ]);
  });

  test('E4 — acompte puis facture finale', async () => {
    let invoice;
    await steps([
      ['devis accepté, acompte de 30 % puis facture', async () => {
        const quote = (await ok('POST', '/documents', { docType: 'quote', kind: 'sale', contactId: clientId, label: 'Projet', issuedAt: daysAgo(10), validUntil: daysAgo(-30), lines: [{ label: 'Projet', quantity: 1, unitPrice: DA(50_000) }], currency: 'DZD' })).document;
        await ok('POST', `/documents/${quote.id}/envoyer`, {});
        await ok('POST', `/documents/${quote.id}/accepter`, {});
        const deposit = (await ok('POST', `/documents/${quote.id}/acompte`, { amountExcl: DA(15_000), issuedAt: daysAgo(8) })).document;
        if (deposit?.state === 'draft') await ok('POST', `/documents/${deposit.id}/emettre`, {});
        if (deposit) await ok('POST', `/documents/${deposit.id}/reglements`, { value: deposit.amountExcl + (deposit.taxAmount ?? 0), currency: 'DZD', receivedAt: daysAgo(7) });
        invoice = (await ok('POST', `/documents/${quote.id}/facturer`, { issuedAt: daysAgo(5), dueAt: daysAgo(-25) })).document;
      }],
      ['facture émise', () => ok('POST', `/documents/${invoice.id}/emettre`, {})],
    ]);
  });
});

describe('Espace professionnel — le stock', () => {
  test('E5 — achat en stock, ventes, perte, vente au-delà du stock refusée', async () => {
    const item = (await ok('POST', '/stock/articles', { name: 'Chaise', unit: 'pièce' })).article;
    await steps([
      ['achat de 10 chaises', () => purchase({ lines: [{ label: 'Chaise', quantity: 10, unitPrice: DA(2_000), itemId: item.id }], stockEntry: { itemId: item.id, quantity: 10 } })],
      ['vente de 4', () => sale({ lines: [{ label: 'Chaise', quantity: 4, unitPrice: DA(3_500), itemId: item.id }] })],
      ['second achat de 5 à un autre prix', () => purchase({ lines: [{ label: 'Chaise', quantity: 5, unitPrice: DA(2_400), itemId: item.id }], stockEntry: { itemId: item.id, quantity: 5 } })],
      ['perte de 1', async () => {
        const lot = (await ok('GET', '/stock')).articles.find((row) => row.id === item.id).lots.find((row) => row.remaining > 0);
        await ok('POST', '/stock/mouvements', { itemId: item.id, kind: 'loss', quantity: 1, movedAt: daysAgo(0), lotId: lot.id });
      }],
      ['vente de 9 (tout le reste moins un)', () => sale({ lines: [{ label: 'Chaise', quantity: 9, unitPrice: DA(3_500), itemId: item.id }] })],
      ['vente au-delà du stock refusée', () => refused('vendre plus que le stock', 'POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: clientId, label: 'Trop', issuedAt: daysAgo(0), currency: 'DZD', lines: [{ label: 'Chaise', quantity: 5, unitPrice: DA(3_500), itemId: item.id }] })],
    ]);
  });
});
