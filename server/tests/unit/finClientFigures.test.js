import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { payslip } from '../../src/services/finPayrollEngine.js';
import { IRG_MONTHLY_SCALE, IRG_RULES } from '../../src/constants/finEmployerRules.js';
import { annualIrgGross } from '../../src/services/finTax.service.js';
import { landedCost, microImportIfu } from '../../src/services/finTradeView.service.js';

// 2026-12-20 — the site's figures against the client's own worked cases
// (Paie RH §05, référentiel juridique fiscal 2026 F02, LF 2026 art. 143).

const DA = (n) => Math.round(n * 100);
const rules = { snmg: DA(24_000), employeeRate: 0.09, employerRate: 0.25, socialWorksRate: 0.005, irg: { scale: IRG_MONTHLY_SCALE, ...IRG_RULES } };

describe('payroll: the client case of 60 000 DA', () => {
  test('5 400 employee, 15 000 employer, 300 fund apart; net before IRG 54 600; employer cost 75 000', () => {
    const slip = payslip({ baseSalary: DA(60_000) }, rules);
    assert.equal(slip.employeeContrib, DA(5_400));
    assert.equal(slip.employerContrib, DA(15_000));
    assert.equal(slip.socialWorks, DA(300));
    assert.equal(slip.taxable, DA(54_600));
    assert.equal(slip.employerCost, DA(75_000), 'the fund of 300 is followed apart, never added to the employer cost');
  });
});

describe('BNC: the gross IRG of the profit by the annual scale', () => {
  test('profit 1 100 000 DA: 55 200 + 129 600 + 42 000 = 226 800 DA', () => {
    assert.equal(annualIrgGross(DA(1_100_000)), DA(226_800));
  });
  test('0 up to 240 000 DA; nothing on a loss', () => {
    assert.equal(annualIrgGross(DA(240_000)), 0);
    assert.equal(annualIrgGross(0), 0);
  });
});

describe('micro-importation: IFU 0.5 % of (customs value + duties) × 1.30', () => {
  const costs = [
    { kind: 'goods', amount: DA(1_000_000), currency: 'DZD' },
    { kind: 'transport', amount: DA(100_000), currency: 'DZD' },
    { kind: 'insurance', amount: DA(20_000), currency: 'DZD' },
    { kind: 'duties', amount: DA(180_000), currency: 'DZD' },
  ];
  test('(1 120 000 + 180 000) × 1.3 × 0.5 % = 8 450 DA', () => {
    const ifu = microImportIfu(landedCost({ costs, base: 'DZD' }));
    assert.equal(ifu.impot.resultat, DA(8_450));
    assert.equal(ifu.depassePlafond, false);
  });
  test('no duties declared: not computable, never assumed', () => {
    const ifu = microImportIfu(landedCost({ costs: costs.filter((c) => c.kind !== 'duties'), base: 'DZD' }));
    assert.equal(ifu.impot.resultat, null);
  });
  test('goods above 1 800 000 DA per trip are flagged', () => {
    const ifu = microImportIfu(landedCost({ costs: [{ kind: 'goods', amount: DA(2_000_000), currency: 'DZD' }, costs[3]], base: 'DZD' }));
    assert.equal(ifu.depassePlafond, true);
    assert.equal(ifu.impot.avertissements.some((w) => w.includes("1 800 000")), true);
  });
});
