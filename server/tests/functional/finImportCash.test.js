import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { simulateImportCash } from '../../src/services/finImportCash.service.js';

// R57-5 — ECR-0358 « Simuler le besoin de trésorerie import ».

const DA = (n) => n * 100;
let t;
let call;
before(async () => {
  t = await boot();
});
beforeEach(async () => {
  await t.reset();
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Micro Import', currency: 'DZD', publicKey: 'PUB-08' } });
  const headers = { 'X-Organisation': created.body.entreprise.id };
  call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers, json });
});
after(() => t.close());

describe('ECR-0358 — besoin de trésorerie d\'un import', () => {
  test('the peak is what goes out before the first sale; the curve rises with the sales; the shortfall is what the reserve does not cover', () => {
    const r = simulateImportCash({ purchase: DA(400_000), costs: DA(100_000), storageDays: 30, reserve: DA(300_000), sales: [{ days: 30, amount: DA(350_000) }, { days: 60, amount: DA(400_000) }] });
    assert.equal(r.incomplet, false);
    assert.equal(r.picBesoin, DA(500_000));
    assert.equal(r.manque, DA(200_000));
    assert.equal(r.couvert, false);
    assert.equal(r.encaissementsAttendus, DA(750_000));
    assert.equal(r.gainIndicatif, DA(250_000));
    const week = (n) => r.courbe.find((w) => w.semaine === n);
    assert.equal(week(0).solde, -DA(500_000));
    assert.equal(week(4).solde, -DA(500_000), 'day 28: the first sale (day 30) is not in yet');
    assert.equal(week(5).solde, -DA(150_000), 'day 35: the first sale is in');
    assert.equal(week(9).solde, DA(250_000), 'day 63: both sales are in');
    assert.equal(r.semaineRetourPositif, 9);
    assert.equal(r.promesseDeFinancement, false);
  });

  test('with no sale calendar the scenario is incomplete: the peak is shown, no gain is given', () => {
    const r = simulateImportCash({ purchase: DA(100_000), costs: DA(20_000), storageDays: 45, reserve: DA(200_000) });
    assert.equal(r.incomplet, true);
    assert.deepEqual(r.motifsIncomplet, ['noSaleCalendar']);
    assert.equal(r.picBesoin, DA(120_000));
    assert.equal(r.couvert, true);
    assert.equal(r.gainIndicatif, null);
    assert.equal(r.encaissementsAttendus, null);
  });

  test('the route validates the figures, keeps nothing and refuses a stranger', async () => {
    const ok = await call('POST', '/operations/simulation-tresorerie', { purchase: DA(250_000), costs: DA(30_000), reserve: DA(100_000), sales: [{ days: 20, amount: DA(400_000) }] });
    assert.equal(ok.status, 200, JSON.stringify(ok.body).slice(0, 200));
    assert.equal(ok.body.picBesoin, DA(280_000));
    assert.equal(ok.body.manque, DA(180_000));
    assert.equal((await call('POST', '/operations/simulation-tresorerie', { purchase: 0 })).status, 400);
    assert.equal((await call('POST', '/operations/simulation-tresorerie', { purchase: DA(1), sales: [{ days: 5, amount: -3 }] })).status, 400);
    const stranger = await t.adult();
    assert.ok([403, 404].includes((await call('POST', '/operations/simulation-tresorerie', { purchase: DA(1) }, stranger)).status));
  });
});
