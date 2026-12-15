import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';

// R45-D (2026-12-15, complément 2): the financial statements in the models of the State (EF01, EF02, EF03), checked
// against the complete case of the client's manual (« 02_SCF_Algerien_Manuel_Schemas_Comptables », chapter 10:
// a trading SARL, 19 entries, balance sheet total 1 603 000 DA, net result 48 100 DA). The manual asks for this case
// to be kept as a non-regression test. TVA accounts: 445-D → 4456, 445-C → 4457 (the crédit de TVA stays in 4456).

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const PRO = { 'X-Espace': 'professionnel' };
const year = new Date().getUTCFullYear() - 1;
const DA = (n) => n * 100;

const CASE = [
  ['Capital libéré', [['512', 1000000], ['101', -1000000]]],
  ['Emprunt', [['512', 500000], ['164', -500000]]],
  ['Achat machine payé', [['215', 300000], ['4456', 57000], ['512', -357000]]],
  ['Achat marchandises', [['380', 200000], ['4456', 38000], ['401', -238000]]],
  ['Réception', [['30', 200000], ['380', -200000]]],
  ['Vente à crédit', [['411', 416500], ['700', -350000], ['4457', -66500]]],
  ['Sortie stock', [['600', 120000], ['30', -120000]]],
  ['Encaissement client', [['512', 300000], ['411', -300000]]],
  ['Paiement fournisseur', [['401', 150000], ['512', -150000]]],
  ['Paie', [['631', 60000], ['431', -5400], ['442', -4000], ['421', -50600]]],
  ['Charges patronales', [['635', 15000], ['431', -15000]]],
  ['Salaires payés', [['421', 50600], ['512', -50600]]],
  ['CNAS payée', [['431', 20400], ['512', -20400]]],
  ['IRG salaires payé', [['442', 4000], ['512', -4000]]],
  ['Loyer payé', [['613', 20000], ['4456', 3800], ['512', -23800]]],
  ['Échéance prêt', [['164', 50000], ['661', 10000], ['512', -60000]]],
  ['Dotation machine', [['681', 60000], ['2815', -60000]]],
  ['Liquidation TVA', [['4457', 66500], ['4456', -66500]]],
  ['IBS courant', [['695', 16900], ['444', -16900]]],
];

async function bookedCase() {
  const owner = await t.adult();
  const created = await t.request('POST', '/fin/entreprise', { user: owner, headers: PRO, json: { name: 'SARL Négoce', currency: 'DZD', publicKey: 'PUB-07' } });
  assert.equal(created.status, 201);
  const as = { ...PRO, 'X-Organisation': created.body.entreprise.id };
  for (const [i, [label, lines]] of CASE.entries()) {
    const json = { journal: 'OD', date: `${year}-06-${String(i + 1).padStart(2, '0')}`, label, lines: lines.map(([account, n]) => (n > 0 ? { account, debit: DA(n) } : { account, credit: DA(-n) })) };
    const entry = await t.request('POST', '/fin/entreprise/compta/ecritures', { user: owner, headers: { ...as, 'Idempotency-Key': `r45d-case-${i}` }, json });
    assert.equal(entry.status, 201, `${label}: ${JSON.stringify(entry.body).slice(0, 300)}`);
    const valid = await t.request('POST', `/fin/entreprise/compta/ecritures/${entry.body.ecriture.id}/valider`, { user: owner, headers: as, json: {} });
    assert.equal(valid.status, 200, `${label}: ${JSON.stringify(valid.body).slice(0, 300)}`);
  }
  return { owner, as };
}

const line = (lines, key) => lines.find((l) => l.cle === key);

describe('R45-D — the official financial statements (EF01, EF02, EF03)', () => {
  test('the complete case of the manual: balanced balance sheet of 1 603 000 DA, net result 48 100 DA, every account taken up', async () => {
    const { owner, as } = await bookedCase();
    const res = await t.request('GET', `/fin/entreprise/compta/etats-officiels?year=${year}`, { user: owner, headers: as });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 300));
    const s = res.body;
    assert.equal(s.annee, year);
    assert.equal(s.vide, false);

    // EF01 — Bilan actif.
    const a = (key) => line(s.bilanActif, key);
    assert.deepEqual([a('autresCorporelles').brut, a('autresCorporelles').amortissements, a('autresCorporelles').net], [DA(300000), DA(60000), DA(240000)]);
    assert.equal(a('totalNonCourant').net, DA(240000));
    assert.equal(a('stocks').net, DA(80000));
    assert.equal(a('clients').net, DA(116500));
    assert.equal(a('impotsActif').net, DA(32300), 'the crédit de TVA');
    assert.equal(a('tresorerie').net, DA(1134200));
    assert.equal(a('totalCourant').net, DA(1363000));
    assert.equal(a('totalActif').net, DA(1603000));
    assert.equal(a('nonCourants').nature, 'titre');

    // EF02 — Bilan passif: the year is not closed, the result comes from classes 6 and 7.
    const p = (key) => line(s.bilanPassif, key).montant;
    assert.equal(p('capitalEmis'), DA(1000000));
    assert.equal(p('resultatNet'), DA(48100));
    assert.equal(p('totalI'), DA(1048100));
    assert.equal(p('emprunts'), DA(450000));
    assert.equal(p('fournisseurs'), DA(88000));
    assert.equal(p('impotsPassif'), DA(16900), 'the IBS due');
    assert.equal(p('totalPassif'), DA(1603000));

    // EF03 — Compte de résultat par nature (the manual's 10.3).
    const r = (key) => line(s.compteResultat, key).montant;
    assert.equal(r('I'), DA(350000));
    assert.equal(r('II'), DA(140000));
    assert.equal(r('III'), DA(210000), 'valeur ajoutée');
    assert.equal(r('IV'), DA(135000), 'EBE');
    assert.equal(r('V'), DA(75000));
    assert.equal(r('VI'), DA(-10000));
    assert.equal(r('VII'), DA(65000));
    assert.equal(r('VIII'), DA(48100));
    assert.equal(r('X'), DA(48100));

    assert.deepEqual(s.controles, { totalActif: DA(1603000), totalPassif: DA(1603000), ecart: 0, resultat: DA(48100), comptesNonRepris: [], ecartTresorerie: 0, ecartCapitaux: 0 });
  });

  test('EF06 (indirect method) and EF07 of the same case: treasury 0 → 1 134 200, financing 1 450 000, equity 1 048 100', async () => {
    const { owner, as } = await bookedCase();
    const s = (await t.request('GET', `/fin/entreprise/compta/etats-officiels?year=${year}`, { user: owner, headers: as })).body;
    const f = (key) => line(s.fluxTresorerie, key).montant;
    assert.equal(f('resultat'), DA(48100));
    assert.equal(f('amortissements'), DA(60000));
    assert.equal(f('stocks'), DA(-80000));
    // The manual's 10.7 shows the clients (−116 500) and the TVA apart; the model has one line « clients et autres
    // créances »: the clients and the crédit de TVA (−32 300).
    assert.equal(f('creances'), DA(-148800));
    assert.equal(f('dettes'), DA(104900), 'suppliers 88 000 and the IBS due 16 900');
    // The machine without its TVA (300 000): the manual's TTC presentation (−357 000) moves 57 000 to the operations.
    assert.equal(f('A'), DA(-15800));
    assert.equal(f('acquisitions'), DA(-300000));
    assert.equal(f('B'), DA(-300000));
    assert.equal(f('augmentationCapital'), DA(1000000));
    assert.equal(f('emissionEmprunts'), DA(500000));
    assert.equal(f('remboursementEmprunts'), DA(-50000), 'the principal, not the interest');
    assert.equal(f('C'), DA(1450000));
    assert.equal(f('variation'), DA(1134200));
    assert.equal(f('ouverture'), 0);
    assert.equal(f('cloture'), DA(1134200));
    assert.equal(line(s.fluxTresorerie, 'operationnelles').nature, 'titre');

    // EF07 — the manual's 10.8.
    const e = (key) => line(s.variationCapitaux.n, key);
    assert.equal(e('ouverture').total, 0);
    assert.equal(e('augmentationCapital').capital, DA(1000000));
    assert.equal(e('resultat').reserves, DA(48100));
    assert.equal(e('autres').total, 0, 'nothing unexplained');
    assert.deepEqual([e('cloture').capital, e('cloture').reserves, e('cloture').total], [DA(1000000), DA(48100), DA(1048100)]);
    assert.equal(line(s.variationCapitaux.n1, 'cloture').total, 0, 'N−1: nothing yet');
  });

  test('the next year: N−1 columns carry the case, the balance sheet is carried forward, the income statement starts at zero', async () => {
    const { owner, as } = await bookedCase();
    const res = await t.request('GET', `/fin/entreprise/compta/etats-officiels?year=${year + 1}`, { user: owner, headers: as });
    assert.equal(res.status, 200);
    const s = res.body;
    assert.equal(s.vide, true, 'no entry dated in the year');
    const total = line(s.bilanActif, 'totalActif');
    assert.equal(total.net, DA(1603000));
    assert.equal(total.netN1, DA(1603000));
    const x = line(s.compteResultat, 'X');
    assert.equal(x.montant, 0);
    assert.equal(x.montantN1, DA(48100));
    assert.equal(line(s.bilanPassif, 'resultatNet').montantN1, DA(48100));
    // The flows of N−1 are the case's; those of N start from its treasury. EF07 N opens where N−1 closed.
    assert.equal(line(s.fluxTresorerie, 'variation').montantN1, DA(1134200));
    assert.equal(line(s.fluxTresorerie, 'ouverture').montant, DA(1134200));
    assert.equal(line(s.fluxTresorerie, 'variation').montant, 0);
    assert.equal(line(s.variationCapitaux.n, 'ouverture').total, DA(1048100));
    assert.equal(line(s.variationCapitaux.n, 'cloture').total, DA(1048100));
    assert.equal(s.controles.ecartTresorerie, 0);
    assert.equal(s.controles.ecartCapitaux, 0);
  });

  test('read permission: an outsider gets nothing; a bad year is refused', async () => {
    const { owner, as } = await bookedCase();
    const other = await t.adult();
    const denied = await t.request('GET', `/fin/entreprise/compta/etats-officiels?year=${year}`, { user: other, headers: as });
    assert.ok([403, 404].includes(denied.status), String(denied.status));
    const bad = await t.request('GET', '/fin/entreprise/compta/etats-officiels?year=abc', { user: owner, headers: as });
    assert.equal(bad.status, 400);
  });
});
