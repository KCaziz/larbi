import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { PUBLIC_DASHBOARDS } from '../../src/constants/finDashboards.js';

// R30 (2026-12-03), the client: « chaque dashboard est spécifique, pas de
// dashboard standard » — each public has the dashboards of the référentiel (10_TABLEAUX).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

async function organisation(publicKey, space = 'professionnel') {
  const owner = await t.adult({ spaces: [space], solutions: space === 'international' ? [publicKey] : null });
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: { 'X-Espace': space }, json: { name: `Org ${publicKey}`, currency: 'DZD', publicKey } });
  assert.equal(created.status, 201, JSON.stringify(created.body).slice(0, 200));
  const as = { 'X-Espace': space, 'X-Organisation': created.body.entreprise.id };
  return { call: (method, path, json) => t.request(method, `/fin/entreprise${path}`, { user: owner, headers: as, json }) };
}

describe('R30 — each public, its own dashboards', () => {
  test('the catalog: ten publics, no two with the same dashboards', () => {
    const keys = Object.keys(PUBLIC_DASHBOARDS);
    assert.equal(keys.length, 10);
    const signatures = keys.map((key) => PUBLIC_DASHBOARDS[key].map((board) => board.id).join(','));
    assert.equal(new Set(signatures).size, 10);
  });

  test('a PME reads ITS dashboards, figures computed from its invoices, the rest « non calculé », never 0', async () => {
    const { call } = await organisation('PUB-06');
    const today = new Date().toISOString();
    const sale = await call('POST', '/documents', { kind: 'sale', label: 'Vente', issuedAt: today, amountExcl: 1_000_000, currency: 'DZD', number: 'F-1' });
    assert.equal(sale.status, 201, JSON.stringify(sale.body).slice(0, 200));
    const res = await call('GET', '/tableaux');
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    assert.deepEqual(
      res.body.tableaux.map((board) => board.id),
      PUBLIC_DASHBOARDS['PUB-06'].map((board) => board.id),
    );
    const cockpit = res.body.tableaux.find((board) => board.id === 'TDB-011');
    const ca = cockpit.indicateurs.find((i) => i.cle === 'ca_et_croissance');
    assert.equal(ca.reponse.resultat, 1_000_000);
    // R41-04 (2026-12-09): the debt coverage is followed now (ECR-0103) — without a loan declared, not computed,
    // never 0; what the platform still does not follow says so.
    const dscr = cockpit.indicateurs.find((i) => i.cle === 'dscr');
    assert.equal(dscr.reponse.resultat, null);
    assert.ok(!dscr.reponse.nonSuivi);
    assert.equal(cockpit.indicateurs.find((i) => i.cle === '3_actions').reponse.nonSuivi, true);
    const recouvrement = res.body.tableaux.find((board) => board.id === 'TDB-013');
    assert.ok(recouvrement.indicateurs.some((i) => i.source === 'delaiClients'));
  });

  test('the diaspora reads its projects dashboards; the micro-importer its operations ones', async () => {
    const diaspora = await organisation('PUB-10', 'international');
    const d = await diaspora.call('GET', '/tableaux');
    assert.equal(d.status, 200, JSON.stringify(d.body).slice(0, 300));
    assert.deepEqual(
      d.body.tableaux.map((board) => board.id),
      ['TDB-133', 'TDB-134', 'TDB-135', 'TDB-136'],
    );
    const micro = await organisation('PUB-08', 'international');
    const m = await micro.call('GET', '/tableaux');
    assert.deepEqual(
      m.body.tableaux.map((board) => board.id),
      ['TDB-125', 'TDB-126', 'TDB-127', 'TDB-128'],
    );
  });
});
