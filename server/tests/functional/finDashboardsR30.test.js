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

  // test.txt D2 (2026-12-16): the figures the client names per public are now answered.
  test('D2: the auto-entrepreneur reads its threshold and its provision; a PMI without work order reads « non calculé »', async () => {
    const ae = await organisation('PUB-02');
    const sale = await ae.call('POST', '/documents', { kind: 'sale', label: 'Mission', issuedAt: new Date().toISOString(), amountExcl: 100_000_000, currency: 'DZD', number: 'F-1' });
    assert.equal(sale.status, 201, JSON.stringify(sale.body).slice(0, 200));
    const res = await ae.call('GET', '/tableaux');
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    const all = res.body.tableaux.flatMap((board) => board.indicateurs);
    const bySource = (source) => all.find((i) => i.source === source);
    // 1 000 000 DA invoiced, nothing collected yet: 0 % of the ceiling (read against the turnover collected,
    // 2026-12-20); IFU at its minimum 10 000 + CASNOS 24 000.
    assert.equal(bySource('aeSeuil')?.reponse.resultat, 0);
    assert.equal(bySource('aeProvision')?.reponse.resultat, 3_400_000);
    assert.ok(!bySource('aeSeuil').reponse.nonSuivi);
    // 2026-12-20: « Charges par famille » is computed once a purchase is entered (it read « non calculé »: the steering's
    // list of the same name hid it).
    const buy = await ae.call('POST', '/documents', { kind: 'purchase', number: 'A-1', label: 'Matériel', issuedAt: new Date().toISOString(), amountExcl: 8_400_000, taxAmount: 1_600_000, currency: 'DZD' });
    assert.equal(buy.status, 201, JSON.stringify(buy.body).slice(0, 200));
    const again = (await ae.call('GET', '/tableaux')).body.tableaux.flatMap((board) => board.indicateurs);
    assert.equal(again.find((i) => i.source === 'chargesParFamille')?.reponse.resultat, 10_000_000); // under the IFU the VAT paid is part of the charge (TTC)

    const pmi = await organisation('PUB-07');
    const p = await pmi.call('GET', '/tableaux');
    assert.equal(p.status, 200, JSON.stringify(p.body).slice(0, 300));
    const ofs = p.body.tableaux.flatMap((board) => board.indicateurs).find((i) => i.source === 'pmiOfOuverts');
    assert.ok(ofs, 'the open work orders are followed');
    assert.equal(ofs.reponse.resultat, null, 'never 0 without work order');
  });

  // test.txt I.8 (2026-12-16): the client wants the data the indicators lack — entered by the organisation, dated.
  test('I.8: a PMI enters its rework hours and material gap; the dashboard shows the latest, said to be entered', async () => {
    const pmi = await organisation('PUB-07');
    const keys = (await pmi.call('GET', '/tableaux/saisies')).body.cles;
    assert.ok(keys.includes('heures_retouche') && keys.includes('ecart_matiere') && keys.includes('goulot_principal'));
    assert.ok(!keys.includes('taux_rebut'), 'a computed indicator takes no entry');
    // Computed since 2026-12-19 (R47-1): no longer entered by hand.
    assert.ok(!keys.includes('cadence') && !keys.includes('economies_energie') && !keys.includes('pieces_manquantes'));

    const refused = await pmi.call('PUT', '/tableaux/saisies', { cle: 'taux_rebut', periode: '2026-11', valeur: 3, unite: 'ratio' });
    assert.equal(refused.status, 422);
    assert.equal((await pmi.call('PUT', '/tableaux/saisies', { cle: 'heures_retouche', periode: '2026-10', valeur: 110, unite: 'nombre', note: 'heures de retouche' })).status, 200);
    const nov = await pmi.call('PUT', '/tableaux/saisies', { cle: 'heures_retouche', periode: '2026-11', valeur: 120, unite: 'nombre', note: 'heures de retouche', preuve: 'Relevé ligne 1' });
    assert.equal(nov.status, 200, JSON.stringify(nov.body).slice(0, 300));
    assert.equal((await pmi.call('PUT', '/tableaux/saisies', { cle: 'ecart_matiere', periode: '2026-11', valeur: 45000, unite: 'money' })).status, 200);

    const boards = (await pmi.call('GET', '/tableaux')).body.tableaux.flatMap((board) => board.indicateurs);
    const rework = boards.find((i) => i.cle === 'heures_retouche').reponse;
    assert.deepEqual([rework.resultat, rework.unite, rework.formule_id, rework.saisie.periode, rework.saisie.preuve], [120, 'nombre', 'SAISIE', '2026-11', 'Relevé ligne 1']);
    const gap = boards.find((i) => i.cle === 'ecart_matiere').reponse;
    assert.deepEqual([gap.resultat, gap.unite], [4_500_000, 'DZD'], 'money kept in cents, in the organisation currency');

    // Removed: back to the previous month.
    assert.equal((await pmi.call('PUT', '/tableaux/saisies', { cle: 'heures_retouche', periode: '2026-11', valeur: null, unite: 'nombre' })).status, 200);
    const after = (await pmi.call('GET', '/tableaux')).body.tableaux.flatMap((board) => board.indicateurs).find((i) => i.cle === 'heures_retouche').reponse;
    assert.equal(after.resultat, 110);
  });
});

// SOC-F027 (2026-12-23): the organisation counts its high risks by the project's rule (15/25, residual with its evidence,
// a mandatory control always).
describe('SOC-F027 — the high risks of the organisation follow the project threshold', () => {
  test('12/25 is not high any more, 16/25 is, and a mandatory control counts whatever its score', async () => {
    const { call } = await organisation('PUB-06');
    const risk = (title, probability, impact, extra = {}) => call('POST', '/risques-projets', { scope: 'Usine', title, category: 'delai', probability, impact, ownerName: 'Karim', ...extra });
    assert.equal((await risk('Retard fournisseur', 3, 4)).status, 201);
    await risk('Panne de la ligne', 4, 4);
    await risk('Agrément sanitaire', 1, 1, { blocker: true });
    const boards = (await call('GET', '/tableaux')).body.tableaux;
    const row = boards.flatMap((b) => b.indicateurs).find((i) => i.source === 'risquesEleves');
    assert.equal(row.reponse.resultat, 2);
  });
});
