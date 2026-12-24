import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Browser, findChrome, startSite } from '../helpers/browser.js';
import { boot } from '../helpers/server.js';

// R60-67 — the panels of the project space stand out from their card (the client: « même couleur que le fond »,
// « jalons de modèle … mono couleur »): a new project of a diaspora organisation (the model's milestones) and a file
// (change the model, composition).
describe('project panels have their own colour', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let t;
  let site;
  let b;
  before(async () => {
    t = await boot();
    await t.reset();
    const owner = await t.adult({ name: 'Titulaire', finCurrency: 'DZD', finOnboardedAt: new Date() });
    const org = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Diaspora', currency: 'DZD', publicKey: 'PUB-10' } });
    const orgId = org.body.entreprise.id;
    site = await startSite(t.baseUrl);
    b = await Browser.launch({ width: 1280, height: 1100 });
    await b.goto(`${site.url}/a-propos`);
    await b.ev(`localStorage.clear(); localStorage.setItem('lang','fr'); localStorage.setItem('fincludia.organisation.projets', ${JSON.stringify(orgId)}); localStorage.setItem('fincludia.organisation', ${JSON.stringify(orgId)}); true`);
    await b.send('Network.setCookie', { name: 'session', value: t.signSession(owner.id), url: site.url, httpOnly: true });
  });
  after(async () => {
    await b?.close();
    site?.stop();
    await t?.close();
  });

  const ground = (selector) => b.ev(`(() => { const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; const s = getComputedStyle(e); const p = getComputedStyle(e.parentElement.closest('section, .business-card, .card, form') ?? document.body); return JSON.stringify({ bg: s.backgroundColor, parent: p.backgroundColor, edge: s.borderInlineStartWidth }); })()`);

  test('the model milestones of a new project', async () => {
    await b.goto(`${site.url}/projets/nouveau`);
    const seen = await b.waitFor("!!document.querySelector('.project-model')", 'the model milestones', 25_000);
    await b.shot('s2-project-model-milestones');
    assert.ok(seen, 'the milestones panel is shown');
    const g = JSON.parse(await ground('.project-model'));
    assert.notEqual(g.bg, 'rgba(0, 0, 0, 0)', JSON.stringify(g));
    assert.notEqual(g.bg, g.parent, JSON.stringify(g));
    assert.equal(g.edge, '4px');
    const num = await b.ev("getComputedStyle(document.querySelector('.project-model .academy-steps li'), '::before').backgroundColor");
    assert.notEqual(num, 'rgba(0, 0, 0, 0)', 'the step numbers are coloured');
  });
});
