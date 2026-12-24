import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome } from '../helpers/browser.js';
import { DA, fr, open } from './_s2common.js';

// R60-65 — point 16 (RGL-0003) in the browser: a sale invoice whose mentions are incomplete shows a warning, never a block.
const M = fr.business.inv.mentions;

describe('invoice mentions, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let s;
  before(async () => {
    s = await open({ publicKey: 'PUB-06', name: 'Atelier Blida' });
    const call = s.call(s.owner);
    const client = await call('POST', '/tiers', { kind: 'client', name: 'Société Atlas' });
    assert.equal(client.status, 201);
    const made = await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.body.tiers.id, label: 'Vente', issuedAt: new Date().toISOString(), currency: 'DZD', lines: [{ label: 'Table', quantity: 2, unitPrice: DA(5_000) }] });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
  });
  after(() => s?.close());

  test('the sales screen lists what the invoice lacks and says it is not blocking', async () => {
    await s.tab('sales');
    assert.ok(await s.b.waitFor("!!document.querySelector('[data-measure=mentions]')", 'the mentions warning', 20_000));
    const warning = await s.b.ev("document.querySelector('[data-measure=mentions]').textContent");
    assert.ok(warning.includes(M.keys.vendeur.taxId), warning);
    assert.ok(warning.includes(M.keys.client.taxId), warning);
    assert.ok(warning.includes(M.notBlocking), warning);
    await s.clean('sales with mentions');
    await s.b.shot('s2-invoice-mentions');
  });

  test('once the organisation identity is filled, the seller mentions are gone', async () => {
    await s.t.prisma.finBusiness.update({ where: { id: s.orgId }, data: { taxId: '000123', tradeRegister: '16/00-123', statisticalId: '1234' } });
    await s.tab('sales');
    assert.ok(await s.b.waitFor("!!document.querySelector('[data-measure=mentions]')", 'the mentions warning', 20_000));
    const warning = await s.b.ev("document.querySelector('[data-measure=mentions]').textContent");
    assert.ok(!warning.includes(M.keys.vendeur.taxId), warning);
    assert.ok(warning.includes(M.keys.client.taxId), 'the client file still lacks its NIF');
  });
});
