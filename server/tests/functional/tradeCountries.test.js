import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R45-A (2026-12-14): the register of countries (FATF, EU, agreements of Algeria) — read by everyone, filled from the
// client's document the first time, corrected by an administrator only, every change kept.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const FULL = {
  fatf: 'grey', fatfMeasure: null, euListed: false, euSection: null, euChange: 'none', euAgreement: false, gzale: false, bilateral: false,
  zlecafSigned: null, zlecafRatified: null, zlecafDgd: null, note: null, source: 'GAFI, plénière', verifiedAt: '2027-02-20',
};

describe('R45-A — the register of countries', () => {
  test('the starting state is the document’s, free to read', async () => {
    const res = await t.request('GET', '/tools/pays');
    assert.equal(res.status, 200);
    const pays = res.body.pays;
    const by = Object.fromEntries(pays.map((row) => [row.iso, row]));
    assert.equal(pays.filter((row) => row.fatf === 'call_action').length, 3);
    assert.equal(pays.filter((row) => row.fatf === 'grey').length, 18);
    assert.equal(pays.filter((row) => row.euListed).length, 26);
    assert.equal(pays.filter((row) => row.euAgreement).length, 27);
    assert.equal(pays.filter((row) => row.gzale).length, 17);
    assert.equal(pays.filter((row) => row.zlecafRatified).length, 49);
    assert.deepEqual([by.IR.fatf, by.IR.fatfMeasure, by.IR.euSection], ['call_action', 'countermeasures', 'II']);
    assert.deepEqual([by.DZ.fatf, by.DZ.euListed, by.DZ.euChange, by.DZ.zlecafRatified], ['none', true, 'removal', '2021-06-07']);
    assert.equal(by.KW.euChange, 'addition');
    assert.equal(by.SS.zlecafDgd, 'divergence');
    assert.equal(res.body.listes.fatfDate, '2026-10-30');
  });

  test('an administrator corrects a country; the state before is kept with the decision', async () => {
    const admin = await t.admin();
    const user = await t.adult();
    assert.equal((await t.request('PUT', '/admin/pays/KE', { user, json: FULL })).status, 403);

    const saved = await t.request('PUT', '/admin/pays/ke', { user: admin, json: { ...FULL, fatf: 'none', decision: 'Sortie de la liste grise' } });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.pays.fatf, 'none');
    const created = await t.request('PUT', '/admin/pays/XK', { user: admin, json: { ...FULL, nameFr: 'Kosovo' } });
    assert.equal(created.status, 200);
    assert.equal((await t.request('PUT', '/admin/pays/K1', { user: admin, json: FULL })).status, 404);
    assert.equal((await t.request('PUT', '/admin/pays/FR', { user: admin, json: { ...FULL, fatf: 'black' } })).status, 400);

    const history = (await t.request('GET', '/admin/pays/KE/historique', { user: admin })).body.historique;
    assert.equal(history.length, 1);
    assert.equal(history[0].before.fatf, 'grey');
    assert.equal(history[0].after.fatf, 'none');
    assert.equal(history[0].decision, 'Sortie de la liste grise');

    assert.equal((await t.request('DELETE', '/admin/pays/XK', { user: admin, json: { decision: 'Saisie par erreur' } })).status, 204);
    const gone = (await t.request('GET', '/admin/pays/XK/historique', { user: admin })).body.historique;
    assert.deepEqual(gone.map((row) => row.action), ['delete', 'create'], 'the history outlives the country');

    const lists = await t.request('PUT', '/admin/pays-listes', { user: admin, json: { fatfDate: '2027-02-20' } });
    assert.equal(lists.body.listes.fatfDate, '2027-02-20');
    assert.equal(lists.body.listes.euDate, '2026-01-29');
    assert.equal((await t.request('GET', '/tools/pays')).body.listes.fatfDate, '2027-02-20');
    // platform_settings survives the reset between tests: back to the document's dates.
    await t.prisma.platformSetting.delete({ where: { key: 'tradeCountryLists' } });
  });
});
