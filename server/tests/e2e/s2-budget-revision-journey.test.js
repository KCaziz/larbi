import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome } from '../helpers/browser.js';
import { DA, fr, open, waitPlain } from './_s2common.js';

// R60-65 — point 18 in the browser: a budget revision waits for someone other than its author, who approves it on screen.
const R = fr.business.pilot.revision;
const MONTH = new Date().toISOString().slice(0, 7);

describe('budget revision, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let s;
  let manager;
  before(async () => {
    s = await open({ publicKey: 'PUB-06', name: 'Atelier Blida' });
    manager = await s.t.adult({ name: 'Karim Finances', finCurrency: 'DZD', finOnboardedAt: new Date() });
    await s.t.prisma.finOrganizationMember.create({ data: { businessId: s.orgId, userId: manager.id, email: manager.email, role: 'finance_manager', status: 'active', acceptedAt: new Date() } });
    const call = s.call(s.owner);
    assert.equal((await call('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(100_000) })).status, 200);
    const proposed = await call('PUT', '/budgets', { category: 'loyer', month: MONTH, amount: DA(130_000) });
    assert.equal(proposed.body.budget.revisionAmount, DA(130_000));
  });
  after(() => s?.close());

  test('the author sees the revision waiting, without the approve button', async () => {
    await s.tab('steer');
    assert.ok(await s.b.waitFor("!!document.querySelector('[data-measure=budgetRevisions]')", 'the pending revisions', 20_000));
    const block = await s.b.ev("document.querySelector('[data-measure=budgetRevisions]').textContent");
    assert.ok(block.includes(R.title), block);
    assert.ok(block.includes(R.waiting), block);
    assert.ok(!block.includes(R.approve), 'the author is not offered to approve');
    await s.clean('steer, author');
  });

  test('the other person approves it: the block goes and the budget is the revised amount', async () => {
    await s.as(manager);
    await s.tab('steer');
    assert.ok(await s.b.waitFor("!!document.querySelector('[data-measure=budgetRevisions] button')", 'the approve button', 20_000));
    await s.b.shot('s2-budget-revision-pending');
    assert.ok(await s.b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(R.approve)}`));
    assert.ok(await s.b.waitText(R.approvedOk, 10_000));
    assert.ok(await s.b.waitFor("!document.querySelector('[data-measure=budgetRevisions]')", 'nothing waits any more', 10_000));
    assert.ok(await waitPlain(s.b, '130 000'), 'the revised amount is in force');
    await s.clean('steer, approved');
  });
});
