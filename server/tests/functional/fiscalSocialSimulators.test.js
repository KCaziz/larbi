import '../helpers/setup-env.js';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { boot } from '../helpers/server.js';
import { lateFilingRate, latePaymentRate } from '../../src/constants/finFiscalSocialRules.js';

// Simulateurs IFU, CNAS et CASNOS (demande du client du 2026-12-12), d'après
// son « Référentiel Algérie 2026 » (F01, F02, F09, F16, F17, S01 à S08).

let t;
const DA = (units) => units * 100;
const post = (kind, json) => t.request('POST', `/tools/fiscal-social/${kind}`, { json });
const value = (body, name) => body.resultats[name].resultat;

before(async () => {
  t = await boot();
});
after(() => t.close());

describe('IFU', () => {
  test('régime général: 5 % on sales, 12 % on other activities, paid in full or 50/25/25', async () => {
    const res = await post('ifu', { regime: 'general', year: 2026, salesTurnover: DA(3_000_000), otherTurnover: DA(1_000_000) });
    assert.equal(res.status, 200);
    assert.equal(value(res.body, 'impot'), DA(270_000));
    assert.equal(res.body.resultats.impot.formule_id, 'FS-F01');
    assert.deepEqual(res.body.echeancier.fractionne.map((step) => step.amount), [DA(135_000), DA(67_500), DA(67_500)]);
    assert.deepEqual(res.body.echeancier.fractionne.map((step) => step.to), ['2026-06-30', '2026-09-15', '2026-12-15']);
    assert.deepEqual(res.body.declarations, [{ form: 'G12', due: '2026-06-30' }, { form: 'G12bis', due: '2027-01-20' }]);
  });

  test('the minimum applies, and the ceiling makes the IFU not computable', async () => {
    let res = await post('ifu', { regime: 'general', year: 2026, salesTurnover: DA(200_000) });
    assert.equal(value(res.body, 'impot'), DA(30_000), '5 % of 200 000 is below the 30 000 DA minimum');
    assert.equal(res.body.minimumApplique, true);
    // The référentiel (F09): « minimum non fractionnable »: paid in one go, never split in instalments.
    assert.equal(res.body.echeancier.fractionne, null);
    assert.equal(res.body.echeancier.minimumNonFractionnable, true);
    res = await post('ifu', { regime: 'general', year: 2026, salesTurnover: DA(8_000_001) });
    assert.equal(res.body.eligible, false);
    assert.equal(value(res.body, 'impot'), null, 'never 0: not computable');
    assert.deepEqual(res.body.avertissements, ['overCeiling']);
  });

  test('auto-entrepreneur: 0.5 % with a 10 000 DA minimum, 5 M DA ceiling, first year G12 bis only', async () => {
    let res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000) });
    assert.equal(value(res.body, 'impot'), DA(20_000));
    assert.equal(res.body.resultats.impot.formule_id, 'FS-F02');
    // 2026-12-20 (the client): only the refunds and credit notes come off the turnover collected — 4 000 000 − 400 000.
    res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000), refunds: DA(400_000) });
    assert.equal(value(res.body, 'impot'), DA(18_000));
    assert.equal((await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000), expenses: DA(400_000) })).status, 400, 'no expenses field any more');
    // The ceiling too: 5 500 000 collected less 600 000 refunded = 4 900 000, under the 5 M ceiling → 24 500.
    res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(5_500_000), refunds: DA(600_000) });
    assert.equal(value(res.body, 'impot'), DA(24_500));
    res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(1_000_000), firstYear: true });
    assert.equal(value(res.body, 'impot'), DA(10_000));
    assert.equal(res.body.echeancier, null);
    assert.deepEqual(res.body.declarations, [{ form: 'G12bis', due: '2027-01-20' }]);
    res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(5_500_000) });
    assert.equal(res.body.eligible, false);
  });

  test('late payment and late filing surcharges are computed apart', async () => {
    assert.deepEqual([0, 1, 2, 3, 6, 12].map(latePaymentRate), [0, 0.1, 0.13, 0.16, 0.25, 0.25]);
    assert.deepEqual([0, 1, 2, 3].map(lateFilingRate), [0, 0.1, 0.2, 0.25]);
    const res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000), latePaymentMonths: 2, lateFilingMonths: 1 });
    assert.equal(value(res.body, 'majorationPaiement'), DA(2_600));
    assert.equal(value(res.body, 'majorationDepot'), DA(2_000));
  });

  test('a value the administration has not confirmed is said provisional', async () => {
    const res = await post('ifu', { regime: 'general', year: 2026, salesTurnover: DA(1_000_000) });
    // The test data answer PARM-002/003 with « test », not a number: the référentiel value is kept, flagged.
    assert.ok(res.body.provisoires.includes('PARM-002'));
  });

  test('refusals: unknown regime, decimals, missing turnover, unknown simulator', async () => {
    assert.equal((await post('ifu', { regime: 'reel', year: 2026, turnover: 1 })).status, 400);
    assert.equal((await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: 10.5 })).status, 400);
    assert.equal((await post('ifu', { regime: 'auto_entrepreneur', year: 2026 })).status, 400);
    assert.equal((await post('ibs', { regime: 'general', year: 2026 })).status, 404);
  });
});

describe('CNAS', () => {
  test('34.5 %: 9 % employee, 25 % employer, 0.5 % social works, with the branches', async () => {
    const res = await post('cnas', { grossSalary: DA(60_000), employees: 3 });
    assert.equal(res.status, 200);
    assert.equal(value(res.body, 'salariale'), DA(5_400));
    assert.equal(value(res.body, 'patronale'), DA(15_000));
    assert.equal(value(res.body, 'oeuvresSociales'), DA(300));
    assert.equal(value(res.body, 'totalCotisations'), DA(20_700));
    assert.equal(value(res.body, 'coutEmployeur'), DA(75_000), 'the client (Paie RH §05, référentiel): 60 000 + 15 000; the 300 fund is followed apart');
    assert.equal(value(res.body, 'salaireNet'), DA(60_000) - DA(5_400) - value(res.body, 'irg'));
    assert.equal(res.body.totaux.annuel.cotisations, DA(20_700) * 3 * 12);
    const sum = (key) => res.body.branches.reduce((total, branch) => total + branch[key], 0);
    assert.deepEqual([sum('employer'), sum('employee'), sum('socialWorks')], [DA(15_000), DA(5_400), DA(300)]);
    assert.equal(res.body.declaration.periodicite, 'trimestrielle', 'fewer than 10 employees');
  });

  test('ten employees or more declare monthly; below the SNMG is flagged', async () => {
    const res = await post('cnas', { grossSalary: DA(20_000), employees: 10 });
    assert.equal(res.body.declaration.periodicite, 'mensuelle');
    assert.deepEqual(res.body.avertissements, ['belowMinimumWage']);
    assert.equal((await post('cnas', { grossSalary: 0 })).status, 400);
  });
});

describe('CASNOS', () => {
  test('15 % of an income kept between the yearly SNMG and 20 times it', async () => {
    let res = await post('casnos', { regime: 'ordinaire', annualIncome: DA(1_000_000), year: 2026 });
    assert.equal(value(res.body, 'cotisation'), DA(150_000));
    assert.deepEqual(res.body.repartition, { assurances: DA(75_000), retraite: DA(75_000) });
    assert.equal(res.body.echeance, '2026-07-01');
    assert.deepEqual(res.body.bornes, { plancher: DA(288_000), plafond: DA(5_760_000), cotisationMin: DA(43_200), cotisationMax: DA(864_000) });
    res = await post('casnos', { regime: 'ordinaire', annualIncome: DA(100_000), year: 2026, agriculture: true });
    assert.equal(value(res.body, 'cotisation'), DA(43_200));
    assert.equal(res.body.ramene, 'plancher');
    assert.equal(res.body.echeance, '2026-10-01');
    res = await post('casnos', { regime: 'ordinaire', annualIncome: DA(10_000_000), year: 2026 });
    assert.equal(value(res.body, 'cotisation'), DA(864_000));
  });

  test('auto-entrepreneur: the 24 000 DA flat rate is an option, shown beside the 15 %', async () => {
    const res = await post('casnos', { regime: 'auto_entrepreneur', annualIncome: DA(1_000_000), year: 2026 });
    assert.equal(value(res.body, 'forfait'), DA(24_000));
    assert.equal(value(res.body, 'cotisation'), DA(150_000));
    assert.equal(res.body.moinsCher, 'forfait');
  });
});

describe('overview', () => {
  test('the page reads the rules in force and every formula, without an account', async () => {
    const res = await t.request('GET', '/tools/fiscal-social');
    assert.equal(res.status, 200);
    assert.equal(res.body.ifu.general.salesRate, 0.05);
    assert.equal(res.body.casnos.rate, 0.15);
    assert.equal(res.body.formules.length, 23);
    assert.ok(res.body.formules.every((formula) => formula.rule && formula.label));
  });
});

describe('Audit 26/12 — amendes fixes et pénalités CNAS (F16, F17, S17 à S19)', () => {
  test('IFU: G8 non déposée 30 000 DA, défaut de registre 10 000 DA, G12 bis sans paiement 2 500 / 5 000 / 10 000 DA', async () => {
    const res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000), g8Missing: true, registerMissing: true, g12bisUnpaidMonths: 2 });
    assert.equal(res.status, 200);
    assert.equal(value(res.body, 'amendeG8'), DA(30_000));
    assert.equal(value(res.body, 'amendeRegistre'), DA(10_000));
    assert.equal(value(res.body, 'amendeG12bis'), DA(5_000));
    assert.equal(res.body.resultats.amendeG8.formule_id, 'FS-F17');
    for (const [months, amount] of [[1, 2_500], [2, 5_000], [3, 10_000], [12, 10_000]]) {
      const r = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000), g12bisUnpaidMonths: months });
      assert.equal(value(r.body, 'amendeG12bis'), DA(amount), `${months} mois`);
    }
  });

  test('IFU: aucune amende quand rien n’est signalé', async () => {
    const res = await post('ifu', { regime: 'auto_entrepreneur', year: 2026, turnover: DA(4_000_000) });
    assert.equal(res.body.resultats.amendeG8, undefined);
    assert.equal(res.body.resultats.amendeRegistre, undefined);
    assert.equal(res.body.resultats.amendeG12bis, undefined);
  });

  test('CNAS: 60 000 DA brut, 10 salariés — cotisations 20 700 DA par salarié, 207 000 DA par mois', async () => {
    const base = { grossSalary: DA(60_000), employees: 10 };
    const plain = await post('cnas', base);
    assert.equal(value(plain.body, 'totalCotisations'), DA(20_700));
    const res = await post('cnas', { ...base, activityLateMonths: 2, unaffiliatedEmployees: 3, dasLateMonths: 4, dasErrorEmployees: 2 });
    assert.equal(res.status, 200);
    // S17: 5 000 + 20 % × 2 mois × 207 000 = 5 000 + 82 800.
    assert.equal(value(res.body, 'penaliteActivite'), DA(87_800));
    // S18: 1 000 DA × 3 salariés.
    assert.equal(value(res.body, 'penaliteAffiliation'), DA(3_000));
    // S19: (15 % + 5 % × 4 mois) × (207 000 × 12) = 35 % × 2 484 000.
    assert.equal(value(res.body, 'majorationDas'), DA(869_400));
    assert.equal(value(res.body, 'penaliteDas'), DA(2_000));
    assert.deepEqual([res.body.resultats.penaliteActivite.formule_id, res.body.resultats.majorationDas.formule_id], ['FS-F20', 'FS-F22']);
    assert.equal(plain.body.resultats.penaliteActivite, undefined, 'nothing entered: no penalty shown');
  });
});
