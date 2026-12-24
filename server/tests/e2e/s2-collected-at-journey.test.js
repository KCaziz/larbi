import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome } from '../helpers/browser.js';
import { fr, open } from './_s2common.js';

// R60-65 — point 25 (MES-0005, MES-0025) in the browser: the profile and the action centre say when they were last recorded.
const label = fr.freshness.collected;

describe('collection date, end to end', { skip: findChrome() ? false : 'no Chrome/Chromium found (set CHROME_PATH)' }, () => {
  let s;
  before(async () => {
    s = await open({ publicKey: 'PUB-06', name: 'Atelier Blida' });
  });
  after(() => s?.close());

  test('the organisation profile shows its last record', async () => {
    await s.tab('company');
    assert.ok(await s.b.waitFor("!!document.querySelector('[data-measure=collecte]')", 'the collection date on the profile', 20_000));
    const line = await s.b.ev("document.querySelector('[data-measure=collecte]').textContent");
    assert.ok(line.includes(label), line);
    assert.ok(line.trim().length > label.length, 'an age follows the label');
    await s.clean('company');
    await s.b.shot('s2-collected-profile');
  });

  test('the action centre shows its own collection date', async () => {
    await s.tab('steer');
    assert.ok(await s.b.waitText(fr.business.actions.title, 20_000));
    assert.ok(await s.b.waitFor("!!document.querySelector('#actions-title') && !!document.querySelector('[data-measure=collecte]')", 'the collection date of the actions', 15_000));
    const line = await s.b.ev("document.querySelector('[data-measure=collecte]').textContent");
    assert.ok(line.includes(label), line);
    await s.clean('steer, actions');
    await s.b.shot('s2-collected-actions');
  });
});
