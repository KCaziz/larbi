import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome } from '../helpers/browser.js';
import { DA, fr, open } from './_s2common.js';

// R60-65 — point 19 in the browser: fixed costs shared between the services, by revenue or by direct cost.
const P = fr.profitability;

describe('fixed costs shared between services, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let s;
  before(async () => {
    s = await open({ publicKey: 'PUB-01', name: 'Cabinet Dr' });
    const call = s.call(s.owner);
    const client = await call('POST', '/tiers', { kind: 'client', name: 'Patient SARL' });
    const made = await call('POST', '/documents', { docType: 'invoice', kind: 'sale', contactId: client.body.tiers.id, label: 'Vente', issuedAt: new Date(Date.now() - 3 * 864e5).toISOString(), dueAt: new Date(Date.now() + 30 * 864e5).toISOString(), currency: 'DZD', lines: [{ label: 'Consultation', quantity: 10, unitPrice: DA(3_000) }, { label: 'Expertise', quantity: 2, unitPrice: DA(20_000) }] });
    assert.equal(made.status, 201, JSON.stringify(made.body).slice(0, 200));
    await call('PUT', '/rentabilite/prestations', { label: 'Consultation', directCost: DA(500) });
    await call('PUT', '/rentabilite/prestations', { label: 'Expertise', directCost: DA(4_000) });
  });
  after(() => s?.close());

  // 2026-12-25: the reports page shows other tables of the same style above (N / N-1, budget); the table of the services is
// the one with the fixed-costs column.
const servicesTable = `[...document.querySelectorAll('.pilot-table')].find((t) => [...t.querySelectorAll('th')].some((th) => th.textContent === ${JSON.stringify(P.cols.fixed)}))`;
const fixedInput = `[...document.querySelectorAll('label')].find(l => l.textContent.startsWith(${JSON.stringify(P.hourly.fixedCosts.split('(')[0].trim())})).querySelector('input')`;

  test('without fixed costs, no shared columns', async () => {
    await s.tab('reports');
    assert.ok(await s.b.waitText(P.hourly.allocationKey, 20_000));
    const heads = await s.b.ev("[...document.querySelectorAll('.pilot-table th')].map(e => e.textContent).join('|')");
    assert.ok(!heads.includes(P.cols.fixed), heads);
    await s.clean('reports, no fixed costs');
  });

  test('7 000 of fixed costs: two columns appear, by revenue then by direct cost', async () => {
    await s.b.ev(`(() => { const e = ${fixedInput}; e.focus(); e.select(); return true; })()`);
    await s.b.send('Input.insertText', { text: '7000' });
    assert.ok(await s.b.waitFor(`[...document.querySelectorAll('.pilot-table th')].some(e => e.textContent === ${JSON.stringify(P.cols.afterFixed)})`, 'the after-fixed-costs column', 15_000));
    let heads = await s.b.ev("[...document.querySelectorAll('.pilot-table th')].map(e => e.textContent).join('|')");
    assert.ok(heads.includes(P.cols.fixed), heads);
    await s.b.shot('s2-fixed-costs-revenue');
    const byRevenue = await s.b.ev(`${servicesTable}.textContent`);
    await s.b.ev(`(() => { const el = [...document.querySelectorAll('select')].find(x => [...x.options].some(o => o.value === 'coutDirect')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(el, 'coutDirect'); el.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    assert.ok(await s.b.waitFor(`${servicesTable}.textContent !== ${JSON.stringify(byRevenue)}`, 'the shares change with the key', 15_000));
    heads = await s.b.ev("[...document.querySelectorAll('.pilot-table th')].map(e => e.textContent).join('|')");
    assert.ok(heads.includes(P.cols.afterFixed), heads);
    await s.clean('reports, fixed costs by direct cost');
  });
});
