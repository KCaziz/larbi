import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';
import { SERVER_DIR } from '../helpers/env.js';
import { tradeDomiciliate, tradeReady, tradeSetUp } from '../helpers/tradeFile.js';

// plan.txt, mise en service (2026-12-24): the international-trade file in the browser — an import by documentary credit,
// qualified, its common base complete, domiciliated, the credit issued with a discrepant presentation, a guarantee and its
// incident; the screen shows the base, the money, the commitments, the closing and the 17 indicators, with no raw key; a
// guarantee is requested and the internal review refused until the other conditions hold.

const fr = JSON.parse(readFileSync(path.resolve(SERVER_DIR, '../client/src/i18n/locales/fr.json'), 'utf8'));
const F = fr.tradeFile;

describe('the international-trade file, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  let s;
  const nbsp = (x) => x.replace(/[  ]/g, ' ');
  const text = async () => nbsp(await b.ev('document.body.textContent'));
  const button = (label) => b.clickWhere(`e => e.tagName === 'BUTTON' && e.textContent.trim() === ${JSON.stringify(label)}`);

  before(async () => {
    t = await boot();
    await t.reset();
    s = await tradeSetUp(t, { name: 'Import Oran CDI' });
    await t.prisma.user.update({ where: { id: s.owner.id }, data: { finOnboardedAt: new Date(), finCurrency: 'DZD', accountType: 'import-export', spaces: ['particulier', 'international'] } });
    const ok = async (method, p, json) => {
      const res = await s.call(method, p, json);
      assert.ok(res.status < 400, `${method} ${p} → ${res.status} ${JSON.stringify(res.body).slice(0, 200)}`);
      return res.body;
    };
    await ok('POST', `${s.base}/qualification`, { nature: 'goods', circuit: 'CDI', bankName: 'BEA', bankBranch: 'Oran' });
    await tradeReady(t, s);
    await tradeDomiciliate(t, s);
    const lc = (await ok('POST', `${s.base}/instruments`, { mode: 'sight', bank: 'BEA Oran', amount: 1_000_000, currency: 'EUR', tolerancePct: 0.05, partialAllowed: true, expiresAt: new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10) })).instrument;
    await ok('POST', `${s.base}/instruments/${lc.id}/demande`, {});
    await ok('POST', `${s.base}/instruments/${lc.id}/emission`, { externalRef: 'LC-ALG-2027-0042', docId: await s.proof('MT700') });
    const shown = (await ok('POST', `${s.base}/instruments/${lc.id}/presentations`, { presentedAt: new Date().toISOString().slice(0, 10), amount: 600_000 })).instrument;
    await ok('POST', `${s.base}/presentations/${shown.presentations[0].id}/decision`, { decision: 'discrepant', externalRef: 'MT734-1', docId: await s.proof(), reserves: ['Facture non signée'] });
    await ok('POST', `${s.base}/garanties`, { direction: 'issued', type: 'advance', beneficiary: 'Industrias Valencia SL', bank: 'BEA', contractPct: 0.1 });

    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1280, height: 1400 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.setItem('lang', 'fr'); localStorage.setItem('fincludia.organisation', ${JSON.stringify(s.businessId)}); true`);
    await b.clearCookies();
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(s.owner.id), url: site.url, httpOnly: true });
  });

  after(async () => {
    await b?.close();
    site?.stop();
    await t.close();
  });

  test('the file shows its base, money, commitments, closing and indicators', async () => {
    await b.goto(`${site.url}/international/import-export`);
    const seen = await b.waitText(F.kpi.title, 25_000);
    if (!seen) await b.shot('trade-pro-landing');
    assert.ok(seen, 'the indicators');
    await button(fr.business.trade.details);
    assert.ok(await b.waitFor("!!document.querySelector('[data-trade-file=\"CDI\"]')", 'the file', 20_000));
    for (const part of ['data-trade-base', 'data-trade-money', 'data-trade-instruments', 'data-trade-guarantees', 'data-trade-closing', 'data-trade-incidents']) {
      assert.ok(await b.waitFor(`!!document.querySelector('[${part}]')`, part, 10_000), part);
    }
    const page = await text();
    assert.ok(page.includes('LC-ALG-2027-0042'), 'the credit and its bank reference');
    assert.ok(page.includes(F.close.kinds.lc_reserves), 'the incident opened by the reserves');
    assert.ok(page.includes(F.base.complete), 'the common base complete');
    assert.ok(!/tradeFile\.|\{\{/.test(page), 'no raw key nor placeholder on screen');
    await b.shot('trade-pro-file');
  });

  test('a guarantee requested; the review refused while conditions are missing', async () => {
    await button(F.commit.request);
    assert.ok(await b.waitFor("!!document.querySelector('[data-trade-guarantee=\"requested\"]')", 'the guarantee requested', 15_000));
    await button(F.close.audit);
    assert.ok(await b.waitText(F.errors.closingIncomplete, 15_000), 'the reason is shown');
    await b.shot('trade-pro-closing');
    const file = (await s.call('GET', s.base)).body;
    assert.equal(file.engagements.garanties[0].statut, 'requested');
    assert.equal(file.cloture.etat, 'to_regularise');
  });
});
