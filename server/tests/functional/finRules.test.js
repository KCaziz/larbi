import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// test.txt E10 (2026-12-22) — the client's business rules (RGL-xxxx, invoicing cycle). The rules that finInvoicing.test.js
// already proves (numbering, immutability, credit note ceiling, aged balance) are not repeated; this file adds the ones it
// did not touch: replayed issue (RGL-0007), issue leaves the cash alone (RGL-0008), overpayment (RGL-0013), partial then
// settled (RGL-0123/0124), overdue only with a positive balance (RGL-0017).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const DA = (n) => n * 100;
const day = (iso) => `${iso}T00:00:00.000Z`;

async function setUp() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Cabinet Ait', currency: 'DZD', publicKey: 'PUB-01' } });
  assert.equal(created.status, 201);
  const as = { 'X-Organisation': created.body.entreprise.id };
  const call = (method, path, json, headers = {}) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { ...as, ...headers }, json });
  const client = await call('POST', '/tiers', { kind: 'client', name: 'Société Atlas', email: 'compta@atlas.example' });
  return { call, clientId: client.body.tiers.id };
}

// A sale created directly is issued at once (numbered, owed); only a quote goes through a draft.
const draftInvoice = async (call, clientId, amount, extra = {}, headers = {}) => {
  const res = await call('POST', '/documents', { kind: 'sale', contactId: clientId, label: 'Prestation', issuedAt: day('2026-01-10'), amountExcl: amount, currency: 'DZD', ...extra }, headers);
  assert.equal(res.status, 201, JSON.stringify(res.body).slice(0, 300));
  return res.body.document;
};

describe('RGL-0007 — une émission rejouée ne crée qu’une créance', () => {
  test('la même clé d’idempotence rend la même facture, sans second numéro', async () => {
    const { call, clientId } = await setUp();
    const body = { kind: 'sale', contactId: clientId, label: 'Prestation', issuedAt: day('2026-01-10'), amountExcl: DA(10000), currency: 'DZD' };
    const a = await call('POST', '/documents', body, { 'Idempotency-Key': 'emit-1' });
    const b = await call('POST', '/documents', body, { 'Idempotency-Key': 'emit-1' });
    assert.equal(a.status, 201, JSON.stringify(a.body).slice(0, 300));
    assert.equal(b.headers.get('idempotent-replayed'), 'true');
    assert.equal(b.body.document.id, a.body.document.id);
    assert.equal(b.body.document.number, a.body.document.number);
    const board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.creances.resultat, DA(10000), 'une seule créance, pas deux');
    const next = await draftInvoice(call, clientId, DA(500));
    assert.notEqual(next.number, a.body.document.number, 'le rejeu n’a pas consommé un numéro');
  });
});

describe('RGL-0008 / RGL-0012 / RGL-0013 / RGL-0123 / RGL-0124 — émission, paiements, surpaiement', () => {
  test('émettre ne touche pas le cash ; un paiement partiel réduit la créance ; le solde règle la facture ; un excédent est refusé', async () => {
    const { call, clientId } = await setUp();
    const invoice = await draftInvoice(call, clientId, DA(100000));

    let board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.creances.resultat, DA(100000));
    assert.ok(!board.encaissements.resultat, 'RGL-0008 : l’émission ne crée aucun encaissement');

    const partial = await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(40000), currency: 'DZD', receivedAt: day('2026-01-20') });
    assert.equal(partial.status, 201);
    board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.creances.resultat, DA(60000), 'RGL-0123 : la créance baisse');
    assert.equal(board.encaissements.resultat, DA(40000), 'RGL-0123 : le cash monte du montant réglé');

    const over = await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(60001), currency: 'DZD', receivedAt: day('2026-01-25') });
    assert.equal(over.status, 422, 'RGL-0013 : un surpaiement n’est pas absorbé en silence');
    assert.equal(over.body.error.details.reason, 'overpayment');
    assert.equal((await call('GET', '/tableau-de-bord')).body.creances.resultat, DA(60000), 'rien n’a bougé');

    assert.equal((await call('POST', `/documents/${invoice.id}/reglements`, { value: DA(60000), currency: 'DZD', receivedAt: day('2026-02-01') })).status, 201);
    board = (await call('GET', '/tableau-de-bord')).body;
    assert.ok(!board.creances.resultat, 'RGL-0124 : créance à zéro une fois soldée');
    assert.equal(board.encaissements.resultat, DA(100000));
  });
});

describe('RGL-0017 — échue = date du jour après l’échéance ET solde positif', () => {
  test('une facture échue apparaît ; réglée, elle n’apparaît plus', async () => {
    const { call, clientId } = await setUp();
    const late = await draftInvoice(call, clientId, DA(30000), { dueAt: day('2026-02-01') });
    await draftInvoice(call, clientId, DA(9000), { dueAt: day('2099-12-31') });

    let board = (await call('GET', '/tableau-de-bord')).body;
    assert.equal(board.echu.resultat, DA(30000), 'seule la facture dont l’échéance est passée est échue');
    assert.equal(board.enRetard.length, 1);

    await call('POST', `/documents/${late.id}/reglements`, { value: DA(30000), currency: 'DZD', receivedAt: day('2026-02-10') });
    board = (await call('GET', '/tableau-de-bord')).body;
    assert.ok(!board.echu.resultat, 'soldée : plus échue');
    assert.equal(board.enRetard.length, 0);
  });
});
