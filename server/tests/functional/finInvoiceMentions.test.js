import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { invoiceMentions } from '../../src/services/finInvoiceMentions.service.js';

// Point 16 de QUESTIONS_AU_CLIENT.md (24/12) — RGL-0003: the mentions that a sale invoice still lacks are listed, as a warning.
// Nothing is blocked, and only what the application holds is claimed missing.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const complete = {
  business: { name: 'Atelier', taxId: '000123', tradeRegister: '16/00-123', statisticalId: '1234' },
  document: { docType: 'invoice', kind: 'sale', state: 'issued', number: 'FAC-2026-0001', issuedAt: new Date(), taxAmount: 1900, contactId: 'c1', contact: { taxId: '0099', address: 'Alger' }, lines: [{ label: 'Table', quantity: 2, unitPrice: 5000 }] },
};
const keys = (r) => r.manquantes.map((m) => `${m.partie}.${m.cle}`).sort();

describe('invoice mentions (point 16)', () => {
  test('a complete sale invoice has nothing missing; it is never a block', () => {
    const r = invoiceMentions(complete);
    assert.deepEqual([r.complete, r.bloquant, r.manquantes.length], [true, false, 0]);
  });

  test('the seller identity and the client file are listed when missing; a repeated line mention is said once', () => {
    const r = invoiceMentions({
      business: { name: 'Atelier', taxId: null, tradeRegister: '', statisticalId: null },
      document: { ...complete.document, contactId: null, contact: null, lines: [{ label: '', quantity: 0, unitPrice: 5000 }, { label: ' ', quantity: 0, unitPrice: 1 }] },
    });
    assert.deepEqual(keys(r), ['client.contact', 'lignes.designation', 'lignes.quantity', 'vendeur.statisticalId', 'vendeur.taxId', 'vendeur.tradeRegister']);
    assert.equal(r.complete, false);
  });

  test('a draft is not asked for its number yet; a purchase invoice, a quote and a down payment are not concerned', () => {
    assert.equal(invoiceMentions({ ...complete, document: { ...complete.document, state: 'draft', number: null } }).manquantes.length, 0);
    assert.equal(invoiceMentions({ ...complete, document: { ...complete.document, kind: 'purchase' } }), null);
    assert.equal(invoiceMentions({ ...complete, document: { ...complete.document, docType: 'quote' } }), null);
    assert.equal(invoiceMentions({ ...complete, document: { ...complete.document, deposit: true } }), null);
  });
});

describe('invoice mentions on the documents of an organisation', () => {
  test('the list carries them; filling the identity of the organisation removes the seller mentions; issuing is not refused', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Atelier Blida', currency: 'DZD', publicKey: 'PUB-06' } });
    assert.equal(created.status, 201);
    const businessId = created.body.entreprise.id;
    const call = (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: { 'X-Organisation': businessId }, json });
    const client = await call('POST', '/tiers', { kind: 'client', name: 'Société Atlas' });
    assert.equal(client.status, 201);
    const made = await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.body.tiers.id, label: 'Vente', issuedAt: new Date().toISOString(), lines: [{ label: 'Table', quantity: 2, unitPrice: 500000 }], currency: 'DZD' });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));

    const read = async () => (await call('GET', '/documents')).body.documents.find((d) => d.id === made.body.document.id).mentions;
    let mentions = await read();
    assert.equal(mentions.bloquant, false);
    assert.ok(keys(mentions).includes('vendeur.taxId'));
    assert.ok(keys(mentions).includes('client.taxId'));

    await t.prisma.finBusiness.update({ where: { id: businessId }, data: { taxId: '000123', tradeRegister: '16/00-123', statisticalId: '1234' } });
    mentions = await read();
    assert.ok(!keys(mentions).some((k) => k.startsWith('vendeur.')), keys(mentions).join());
  });
});
