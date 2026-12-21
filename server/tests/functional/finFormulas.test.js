import '../helpers/setup-env.js';
import { after, before, beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { FORMULA_IDS, runFormula } from '../../src/services/finFormulas.js';

// test.txt E10 (2026-12-22) — the client's calculation formulas (CAL-xxxx). Each case is worked by hand.

let t;
before(async () => {
  t = await boot();
});
beforeEach(() => t.reset());
after(() => t.close());

const calc = (code, entrees) => runFormula(`CAL-${code}`, entrees).resultat;

describe('formulas worked by hand', () => {
  test('working capital, liquidity, turnover days', () => {
    assert.equal(calc('0011', { stocks: 50, creances: 80, dettes: 60 }), 70);
    assert.equal(calc('0020', { disponibilites: 90, passifsCourants: 60 }), 1.5);
    assert.equal(calc('0404', { creancesMoyennes: 200, ventesCredit: 1200, jours: 30 }), 5);
    assert.equal(calc('0404', { creancesMoyennes: 200, ventesCredit: 0, jours: 30 }), null, 'a zero denominator is null, not Infinity');
  });

  test('loan annuity: 1 000 000 at 0,5 %/month over 60 months = 19 332,80; at 0 % = capital / n', () => {
    assert.equal(Math.round(calc('0294', { capital: 1_000_000, tauxPeriodique: 0.005, periodes: 60 }) * 100) / 100, 19332.8);
    assert.equal(calc('0294', { capital: 1200, tauxPeriodique: 0, periodes: 12 }), 100);
  });

  test('subscription metrics', () => {
    assert.equal(calc('0170', { mrrDebut: 1000, nouveau: 200, expansion: 100, reduction: 40, perdu: 60 }), 1200);
    assert.equal(calc('0396', { mrrDebut: 1000, churn: 50, contraction: 30, expansion: 120 }), 1.04);
    assert.equal(calc('0393', { mrrFin: 1200 }), 14400);
    assert.equal(calc('0397', { depensesAcquisition: 50_000, nouveauxClients: 25 }), 2000);
  });

  test('dilution and founder share', () => {
    assert.equal(calc('0060', { montantLeve: 1_000_000, valorisationPreMoney: 4_000_000 }), 0.2);
    assert.equal(calc('0648', { nouveauCapital: 1_000_000, postMoney: 5_000_000 }), 20);
    assert.equal(calc('0558', { partFondateurPre: 0.6, preMoney: 4_000_000, nouvelInvestissement: 1_000_000 }), 0.48);
  });

  test('earned value: CPI = EV/AC, SPI = EV/PV, EAC = BAC/CPI, VAC = BAC − EAC', () => {
    assert.deepEqual(calc('0475', { bac: 1000, pv: 500, ev: 400, ac: 500 }), { cpi: 0.8, spi: 0.8, eac: 1250, vac: -250 });
    assert.equal(calc('0390', { eac: 1250, cr: 500 }), 750);
  });

  test('receivables: never negative per invoice; net of credit notes and payments', () => {
    assert.equal(calc('0073', { totalFacture: 119_000, avoirs: 19_000, paiements: 40_000 }), 60_000);
    assert.equal(calc('0337', { factures: [{ total: 100, paiements: 30, avoirs: 0 }, { total: 50, paiements: 60, avoirs: 0 }] }), 70);
  });

  test('a journal entry balances to 0; the gap is shown otherwise', () => {
    assert.equal(calc('0211', { debits: [100, 50], credits: [150] }), 0);
    assert.equal(calc('0211', { debits: [100], credits: [90] }), 10);
  });

  test('payback, delivered cost, OEE', () => {
    assert.equal(calc('0529', { investissement: 100, fluxNets: [30, 40, 50] }), 3);
    assert.equal(calc('0529', { investissement: 1000, fluxNets: [30, 40, 50] }), null, 'never recovered over the horizon');
    assert.equal(calc('0618', { achatDevise: 1000, taux: 147, frais: [5000, 2000] }), 154_000);
    assert.equal(Math.round(calc('0583', { tempsPlanifie: 480, arretNonPlanifie: 48, cycleIdeal: 1, quantite: 400, tempsFonctionnement: 432, unitesBonnes: 380 }) * 100) / 100, 79.17);
  });

  test('the micro-importer’s trip limit needs the published ceiling; without it, no verdict', () => {
    assert.equal(calc('0613', { nombreVoyagesMois: 2, plafondApplicable: 2 }), true);
    assert.equal(calc('0613', { nombreVoyagesMois: 3, plafondApplicable: 2 }), false);
    const missing = runFormula('CAL-0613', { nombreVoyagesMois: 2 });
    assert.equal(missing.resultat, null);
    assert.deepEqual(missing.manquantes, ['plafondApplicable']);
  });

  test('a missing input is named and gives null, never 0; the dates formulas count days', () => {
    const answer = runFormula('CAL-0011', { stocks: 50, creances: 80 });
    assert.equal(answer.resultat, null);
    assert.deepEqual(answer.manquantes, ['dettes']);
    assert.match(answer.avertissements[0], /dettes/);
    assert.equal(calc('0266', { dateArrete: '2026-03-31', echeance: '2026-03-01', soldeOuvert: 500 }), 30);
    assert.equal(calc('0266', { dateArrete: '2026-03-31', echeance: '2026-03-01', soldeOuvert: 0 }), 0, 'settled: no delay');
    assert.equal(calc('0539', { dateEcheance: '2026-06-30', dateReference: '2026-06-20' }), 10);
  });

  test('the catalogue is large and every id is a real CAL code', () => {
    assert.ok(FORMULA_IDS.length >= 150, `only ${FORMULA_IDS.length}`);
    assert.ok(FORMULA_IDS.every((id) => /^CAL-\d{2,4}$/.test(id)));
  });
});

describe('the route', () => {
  test('answers a formula, lists the catalogue, refuses an unknown code and a stranger', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Formules', currency: 'DZD', publicKey: 'PUB-05' } });
    assert.equal(created.status, 201);
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });

    const answer = await call('POST', '/formules/0011', { entrees: { stocks: 50, creances: 80, dettes: 60 } });
    assert.equal(answer.status, 200, JSON.stringify(answer.body).slice(0, 300));
    assert.equal(answer.body.resultat, 70);
    assert.equal(answer.body.formule_id, 'CAL-0011');

    const list = await call('GET', '/formules');
    assert.ok(list.body.formules.length >= 150);

    assert.equal((await call('POST', '/formules/9999', { entrees: {} })).status, 404);
    assert.equal((await call('POST', '/formules/0011', { entrees: { stocks: { a: 1 } } })).status, 400, 'an input of the wrong shape is refused');

    const stranger = await t.adult();
    assert.equal((await call('POST', '/formules/0011', { entrees: { stocks: 1, creances: 1, dettes: 1 } }, stranger)).status, 404);
  });
});

describe('REC-012 / REC-038 — la recherche de l’organisation trouve les calculs et les risques', () => {
  test('un calcul se trouve par son nom ou son code ; un risque par son titre ; un étranger ne voit rien', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Recherche', currency: 'DZD', publicKey: 'PUB-05' } });
    const as = { 'X-Organisation': created.body.entreprise.id };
    const call = (method, path, json, user = owner) => t.request(method, `/fin/entreprise${path}`, { user, headers: as, json });
    assert.equal((await call('POST', '/risques-projets', { scope: 'Atelier', title: 'Retard de livraison', category: 'delai', probability: 3, impact: 3, ownerName: 'Karim' })).status, 201);

    const byName = await call('GET', '/recherche?q=Annuité');
    assert.ok(byName.body.resultats.some((r) => r.type === 'formula' && r.title.includes('Annuité')), JSON.stringify(byName.body).slice(0, 300));
    const byCode = await call('GET', '/recherche?q=0294');
    assert.ok(byCode.body.resultats.some((r) => r.type === 'formula' && r.id === 'CAL-0294'));
    const risk = await call('GET', '/recherche?q=livraison');
    assert.ok(risk.body.resultats.some((r) => r.type === 'risk' && r.title === 'Retard de livraison'));

    const stranger = await t.adult();
    assert.equal((await call('GET', '/recherche?q=livraison', undefined, stranger)).status, 404);
  });
});

describe('the six remaining computations, worked by hand', () => {
  test('balance gap and balance sheet totals', () => {
    assert.deepEqual(calc('0260', { debits: [100, 50.5], credits: [150.5] }), { totalDebits: 150.5, totalCredits: 150.5, ecart: 0, equilibree: true });
    assert.equal(calc('0260', { debits: [100, 50.5], credits: [150] }).ecart, 0.5, 'the gap is the figure, not an « OK »');
    const sheet = calc('0261', { actifs: [1000, 500], passifs: [900, 500], stocks: 200, creances: 300, dettesCourtes: 150 });
    assert.deepEqual(sheet, { totalActif: 1500, totalPassif: 1400, solde: 100, equilibre: false, bfr: 350 });
    assert.equal(calc('0261', { actifs: [10], passifs: [10] }).bfr, null, 'no working-capital need without its three parts');
  });

  test('payslips reconciled with their batch', () => {
    assert.equal(calc('0281', { bulletins: [60000, 45000.5], totalLot: 105000.5 }).reconcilie, true);
    const off = calc('0281', { bulletins: [60000, 45000.5], totalLot: 105000 });
    assert.equal(off.ecart, 0.5);
    assert.equal(off.reconcilie, false);
  });

  test('time-weighted return: +10 % then -10 % is -1 %, and the standard deviation of the two is 14,1421 %', () => {
    const r = calc('0664', { debuts: [100, 110], fins: [110, 99] });
    assert.deepEqual(r, { periodes: 2, twr: -1, ecartType: 14.1421 });
    assert.equal(calc('0664', { debuts: [100], fins: [120] }).ecartType, null, 'one period has no standard deviation');
    assert.equal(calc('0664', { debuts: [0, 100], fins: [10, 110] }), null, 'a nil opening value is refused');
  });

  test('shared expense: 1 000 among three, the rounding remainder goes to the largest share', () => {
    const r = calc('20', { montant: 1000, poids: [1, 1, 1], payeur: 0 });
    assert.deepEqual(r.parts, [333.34, 333.33, 333.33]);
    assert.equal(r.parts.reduce((a, b) => a + b, 0).toFixed(2), '1000.00');
    assert.deepEqual(r.soldes, [666.66, -333.33, -333.33]);
    assert.deepEqual(calc('20', { montant: 900, poids: [2, 1], payeur: 1 }).soldes, [-600, 600], 'weights 2:1');
    assert.equal(calc('20', { montant: 100, poids: [1, 1], payeur: 5 }), null);
  });

  test('household stress test', () => {
    const r = calc('23', { revenus: 100000, depensesEssentielles: 80000, reserve: 120000, choc: 30, objectifs: [5000] });
    assert.deepEqual(r, { nouveauFlux: -10000, deficit: 10000, couvert: false, moisCouverture: 12, objectifsTouches: 1 });
    const calm = calc('23', { revenus: 100000, depensesEssentielles: 80000, reserve: 50000, choc: 10, objectifs: [6000, 6000] });
    assert.deepEqual(calm, { nouveauFlux: 10000, deficit: 0, couvert: true, moisCouverture: null, objectifsTouches: 1 }, 'the second objective is no longer funded');
    assert.equal(calc('23', { revenus: 1, depensesEssentielles: 1, reserve: 1, choc: 120 }), null, 'a shock above 100 % is refused');
  });

  test('the route serves the two-digit codes', async () => {
    const owner = await t.adult();
    const created = await t.request('POST', '/fin/entreprise', { user: owner, json: { name: 'Formules 2', currency: 'DZD', publicKey: 'PUB-05' } });
    assert.equal(created.status, 201);
    const res = await t.request('POST', '/fin/entreprise/formules/23', {
      user: owner,
      headers: { 'X-Organisation': created.body.entreprise.id },
      json: { entrees: { revenus: 100, depensesEssentielles: 60, reserve: 40, choc: 50 } },
    });
    assert.equal(res.status, 200, JSON.stringify(res.body).slice(0, 200));
    assert.equal(res.body.resultat.deficit, 10);
    assert.equal(res.body.resultat.moisCouverture, 4);
  });
});
