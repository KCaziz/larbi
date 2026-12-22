import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R61-1 (2026-12-22): the sales measures reach the screens that show them — the dashboard (sales tab), each invoice,
// the client portfolio and a client's sheet. The figures themselves are worked by hand in tests/unit/finSalesMeasures.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const sale = (contactId, amount, extra = {}) => ({ kind: 'sale', contactId, label: 'Marchandises', issuedAt: day(-1), dueAt: day(29), amountExcl: amount, taxAmount: 0, currency: 'DZD', ...extra });

describe('R61-1 — sales measures on the invoicing screens', () => {
  test('turnover, receivables, collections, rates and days late, by organisation, invoice and client', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Épicerie', currency: 'DZD', publicKey: 'PUB-05' } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const headers = { 'X-Organisation': created.body.entreprise.id };
    const ok = async (method, path, json) => {
      const res = await t.request(method, `/fin/entreprise${path}`, { user: owner, headers, json });
      assert.ok(res.status < 400, `${method} ${path} → ${res.status} ${JSON.stringify(res.body).slice(0, 300)}`);
      return res.body;
    };

    // Before anything: not computed, with a reason.
    const empty = (await ok('GET', '/tableau-de-bord')).mesuresVentes;
    assert.deepEqual([empty.caNet.resultat, empty.caNet.raison], [null, 'noInvoice']);

    // Hamid: 90 000 due 30 days ago, 10 000 paid → 80 000 unpaid of 90 000 due. Salima: 20 000, not due yet.
    const hamid = (await ok('POST', '/tiers', { kind: 'client', name: 'Hamid' })).tiers;
    const salima = (await ok('POST', '/tiers', { kind: 'client', name: 'Salima' })).tiers;
    const late = (await ok('POST', '/documents', sale(hamid.id, 90_000, { issuedAt: day(-45), dueAt: day(-30) }))).document;
    await ok('POST', `/documents/${late.id}/reglements`, { value: 10_000, receivedAt: day(-20), currency: 'DZD' });
    await ok('POST', '/documents', sale(salima.id, 20_000));
    await ok('POST', '/documents', { docType: 'quote', kind: 'sale', contactId: salima.id, label: 'Devis', issuedAt: day(-1), validUntil: day(30), lines: [{ label: 'Lot', quantity: 1, unitPrice: 500_000 }], currency: 'DZD' });

    const m = (await ok('GET', '/tableau-de-bord')).mesuresVentes;
    assert.deepEqual(
      [m.caNet.resultat, m.creancesOuvertes.resultat, m.encaissements.resultat, m.tauxImpayeEchu.resultat, m.tauxRecouvrement.resultat, m.retardMax.resultat],
      [110_000, 100_000, 10_000, 0.889, 0.111, 30],
    );

    const invoice = (await ok('GET', '/documents')).documents.find((d) => d.id === late.id);
    assert.deepEqual([invoice.mesures.retard.resultat, invoice.mesures.tauxRecouvrement.resultat], [30, 0.111]);

    const view = await ok('GET', '/clients');
    const h = view.clients.find((c) => c.id === hamid.id);
    const s = view.clients.find((c) => c.id === salima.id);
    assert.deepEqual([h.tauxImpayeEchu.resultat, h.tauxRecouvrement.resultat], [0.889, 0.111]);
    assert.deepEqual([s.tauxRecouvrement.resultat, s.tauxRecouvrement.raison], [null, 'noDueInvoice']);
    assert.deepEqual([view.mesures.creancesOuvertes.resultat, view.mesures.retardMax.resultat], [100_000, 30]);

    const sheet = await ok('GET', `/clients/${hamid.id}`);
    assert.deepEqual([sheet.mesures.creancesOuvertes.resultat, sheet.mesures.tauxRecouvrement.resultat, sheet.mesures.devise], [80_000, 0.111, 'DZD']);
  });
});
