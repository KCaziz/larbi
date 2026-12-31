import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { payslip } from '../../src/services/finPayrollEngine.js';
import { IRG_MONTHLY_SCALE, IRG_RULES } from '../../src/constants/finEmployerRules.js';
import { annualIrgGross } from '../../src/services/finTax.service.js';
import { landedCost, microImportIfu } from '../../src/services/finTradeView.service.js';
import { payrollDeadlines } from '../../src/services/finHrFile.service.js';
import { compareFunding } from '../../src/services/finFundingChoice.service.js';
import { compareTransfers } from '../../src/services/finTransferChannels.service.js';
import { compareProjectModes } from '../../src/services/finProjectModes.service.js';
import { orientNeed, comparePublicSchemes } from '../../src/services/finFinancingGuide.service.js';
import { compareIslamic } from '../../src/services/finIslamicCompare.service.js';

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
  test('31/12: no duties line — the legal 5 %: (1 120 000 + 56 000) × 1.3 × 0.5 % = 7 644 DA', () => {
    const ifu = microImportIfu(landedCost({ costs: costs.filter((c) => c.kind !== 'duties'), base: 'DZD' }));
    assert.equal(ifu.droits, DA(56_000));
    assert.equal(ifu.sourceDroits, 'estimation');
    assert.equal(ifu.impot.resultat, DA(7_644));
  });
  test('31/12: the official liquidation wins over the estimate', () => {
    const op = { customsValueOfficial: DA(1_200_000), dutiesOfficial: DA(60_000) };
    const ifu = microImportIfu(landedCost({ costs: costs.filter((c) => c.kind !== 'duties'), base: 'DZD' }), new Date(), op);
    assert.equal(ifu.sourceDroits, 'liquidation');
    assert.equal(ifu.impot.resultat, DA(8_190)); // (1 200 000 + 60 000) × 1.3 × 0.5 %
  });
  test('no goods converted: not computable, never assumed', () => {
    const ifu = microImportIfu(landedCost({ costs: [{ kind: 'goods', amount: 100_000, currency: 'EUR' }], base: 'DZD' }));
    assert.equal(ifu.impot.resultat, null);
    assert.equal(ifu.droits, null);
  });
  test('goods above 1 800 000 DA per trip are flagged', () => {
    const ifu = microImportIfu(landedCost({ costs: [{ kind: 'goods', amount: DA(2_000_000), currency: 'DZD' }, costs[3]], base: 'DZD' }));
    assert.equal(ifu.depassePlafond, true);
    assert.equal(ifu.impot.avertissements.some((w) => w.includes("1 800 000")), true);
  });
});

describe('payroll deadlines follow the employer’s regime and the client’s dates', () => {
  const now = new Date('2026-12-21T00:00:00Z');
  const codes = (regime) => payrollDeadlines(3, now, regime).map((d) => `${d.code} ${d.periode} ${d.echeance}`);
  test('réel: G50 every month on the 20th; DAS on 30 January', () => {
    assert.ok(codes('reel').includes('G50 2026-12 2027-01-20'));
    assert.ok(codes('reel').includes('G50 2027-01 2027-02-20'));
    assert.ok(codes('reel').includes('DAS 2026 2027-01-30'));
  });
  test('BNC: G50 every quarter; IFU employer: G50 ter every quarter; never a monthly line', () => {
    assert.deepEqual(codes('bnc').filter((c) => c.startsWith('G50')), ['G50 2026-T4 2027-01-20', 'G50 2027-T1 2027-04-20']);
    assert.deepEqual(codes('ifu').filter((c) => c.startsWith('G50')), ['G50TER 2026-T4 2027-01-20', 'G50TER 2027-T1 2027-04-20']);
  });
});

describe('D3 — own funds, loan or grant side by side (CMP-062)', () => {
  const base = { amount: DA(1_000_000), months: 60 };
  test('the loan reproduces the client’s case: 19 332.80 a month, 159 968 DA of interest', () => {
    const r = compareFunding({ ...base, loan: { annualRate: 0.06 } });
    const credit = r.options.find((o) => o.option === 'credit');
    assert.equal(credit.cash.mensualite, 1_933_280);
    assert.equal(credit.cout.detail.interets, DA(159_968));
    assert.equal(credit.cout.total, DA(159_968));
  });
  test('fees and insurance add to the cost; the guarantee is shown as control', () => {
    const credit = compareFunding({ ...base, loan: { annualRate: 0.06, feesRate: 0.01, insuranceRate: 0.002, guarantee: DA(500_000) } }).options[1];
    assert.equal(credit.cout.detail.frais, DA(10_000));
    assert.equal(credit.cout.detail.assurance, DA(10_000));
    assert.equal(credit.cout.total, DA(159_968 + 20_000));
    assert.equal(credit.controle.garantie, DA(500_000));
    assert.equal(credit.cash.fondsObtenus, DA(990_000), 'the fees are taken at the start');
  });
  test('own funds: the whole sum leaves the pocket, the cost is the return given up; a partner costs a share, not cash', () => {
    const own = compareFunding({ ...base, own: { opportunityRate: 0.03 } }).options[0];
    assert.equal(own.cash.decaisseAuDepart, DA(1_000_000));
    assert.equal(own.cout.total, DA(150_000), '3 % a year over 5 years');
    const partner = compareFunding({ ...base, own: { dilution: 0.2, valuation: DA(5_000_000) } }).options[0];
    assert.equal(partner.cash.decaisseAuDepart, 0);
    assert.equal(partner.controle.dilution, 0.2);
    assert.equal(partner.cout.total, DA(1_000_000), '20 % of 5 000 000');
  });
  test('grant: the person pays the rest and advances the grant while waiting; no cost, no dilution', () => {
    const grant = compareFunding({ ...base, grant: { grantShare: 0.5, delayMonths: 6, reportingMonths: 24 } }).options[2];
    assert.equal(grant.cash.decaisseAuDepart, DA(500_000));
    assert.equal(grant.cash.fondsObtenus, DA(500_000));
    assert.equal(grant.cash.aPrefinancer, DA(500_000));
    assert.equal(grant.cout.total, 0);
    assert.equal(grant.controle.obligations.includes('periodicReporting'), true);
  });
  test('what is not given is not computed, never 0 — and never ranked', () => {
    const r = compareFunding({ ...base });
    const [own, credit, grant] = r.options;
    assert.equal(own.cout.total, null);
    assert.equal(credit.cout.total, null);
    assert.equal(credit.cash.mensualite, null);
    assert.equal(grant.cout.total, null);
    assert.equal(r.meilleurs.coutTotal, null, 'no cost can be compared');
    assert.deepEqual(r.avertissements.sort(), ['grantShareMissing', 'loanRateMissing', 'opportunityRateMissing']);
    assert.equal(r.offreFerme, false);
  });
  test('without the sum or the horizon nothing is computed', () => {
    assert.equal(compareFunding({ amount: 0, months: 60 }).calculable, false);
    assert.equal(compareFunding({ amount: DA(1000) }).calculable, false);
  });
});

describe('D4 — transfer channels: the theoretical net amount, from documented quotes only (CMP-089)', () => {
  const base = { amount: DA(1000), sendCurrency: 'EUR', receiveCurrency: 'DZD', transferDate: '2026-12-21', referenceRate: 150, referenceRateDate: '2026-12-21' };
  const bank = { label: 'Banque A', kind: 'bank', feeFixed: DA(25), feeRate: 0.005, rate: 147, rateDate: '2026-12-20', rateSource: 'Tarif de la banque A', delayDays: 3, restrictions: 'Domiciliation' };
  test('1 000 EUR, 25 EUR + 0,5 % of fees, rate 147: 30 EUR of fees, 142 590 DZD received, 4,94 % against the reference', () => {
    const c = compareTransfers({ ...base, channels: [bank] }).canaux[0];
    assert.equal(c.frais.total, DA(30));
    assert.equal(c.netRecuTheorique, DA(142_590));
    assert.equal(c.coutTotalPart, 0.0494);
    assert.deepEqual(c.avertissements, []);
  });
  test('two channels: the highest net, the lowest fees and the shortest delay are named — never « recommended »', () => {
    const operator = { label: 'Opérateur B', kind: 'operator', feeRate: 0.02, rate: 145, rateDate: '2026-12-21', rateSource: 'Site', delayDays: 0, restrictions: 'Plafond 2 000 EUR' };
    const r = compareTransfers({ ...base, channels: [bank, operator] });
    assert.equal(r.canaux[1].netRecuTheorique, DA(142_100), '980 × 145');
    assert.deepEqual(r.meilleurs, { netRecu: [0], frais: [1], delai: [1] });
    assert.equal(r.transfereDesFonds, false);
  });
  test('a rate without a date or a source gives no net amount; an old rate is flagged; a rate after the transfer is refused', () => {
    const [noDate, noSource, stale, future] = compareTransfers({
      ...base,
      channels: [{ ...bank, rateDate: null }, { ...bank, rateSource: '' }, { ...bank, rateDate: '2026-12-01' }, { ...bank, rateDate: '2026-12-25' }],
    }).canaux;
    assert.equal(noDate.netRecuTheorique, null);
    assert.equal(noDate.avertissements.includes('rateNotDated'), true);
    assert.equal(noSource.netRecuTheorique, null);
    assert.equal(stale.netRecuTheorique, DA(142_590), 'a stale rate still computes, with the warning');
    assert.equal(stale.avertissements.includes('rateStale'), true);
    assert.equal(future.netRecuTheorique, null);
  });
  test('no rate at all is « not computed », never 0; a channel above its published ceiling is not ranked', () => {
    const r = compareTransfers({ ...base, channels: [{ label: 'Sans taux', kind: 'other', feeRate: 0.01 }, { ...bank, maxAmount: DA(500) }, { ...bank, label: 'Autre', rate: 140 }] });
    assert.equal(r.canaux[0].netRecuTheorique, null);
    assert.equal(r.canaux[1].auDessusDuPlafond, true);
    assert.deepEqual(r.meilleurs.netRecu, [2], 'only the channel under its ceiling is ranked');
  });
  test('fees above the amount give no net amount', () => {
    assert.equal(compareTransfers({ ...base, channels: [{ ...bank, feeFixed: DA(2000) }] }).canaux[0].netRecuTheorique, null);
  });
});

describe('D5 — project modes: total cost, gap and expected progress, from documented quotes only (CMP-088)', () => {
  const base = { currency: 'DZD', budget: DA(18_000_000), startDate: '2026-01-01', checkMonth: 6 };
  const lots = { label: 'Par lots', mode: 'direct', provider: 'Entreprises locales', quoteAmount: DA(15_000_000), quoteCurrency: 'DZD', quoteRef: 'D-1', quoteDate: '2025-12-01', supervisionRate: 0.05, contingencyRate: 0.1, durationMonths: 12, advanceRate: 0.1, retentionRate: 0.05, guaranteeRate: 1 };
  const turnkey = { label: 'Clé en main', mode: 'turnkey', provider: 'Bâtisseurs', quoteAmount: DA(17_000_000), quoteCurrency: 'DZD', quoteRef: 'D-2', quoteDate: '2025-12-01', durationMonths: 10 };
  test('15 M DA + 5 % + 10 % = 17,25 M DA; at month 6 of 12 half is done: 9 099 375 DA paid, 388 125 DA held back', () => {
    const [s] = compareProjectModes({ ...base, scenarios: [lots] }).scenarios;
    assert.equal(s.cout.total, DA(17_250_000));
    assert.equal(s.ecartBudget, -DA(750_000));
    assert.equal(s.garanties.avance, DA(1_725_000));
    assert.equal(s.avancement.part, 0.5);
    assert.equal(s.avancement.paye, DA(9_099_375));
    assert.equal(s.avancement.retenue, DA(388_125));
    assert.equal(s.delai.finPrevue, '2027-01-01');
  });
  test('two scenarios: the cheapest and the shortest are named, never recommended', () => {
    const r = compareProjectModes({ ...base, scenarios: [lots, turnkey] });
    assert.deepEqual(r.meilleurs.coutTotal, [1]);
    assert.deepEqual(r.meilleurs.delai, [1]);
    assert.equal(r.conseil, false);
    assert.equal(r.scenarios[0].ecartMoinsCher, DA(250_000), 'the gap with the cheapest');
  });
  test('a foreign quote without a dated and sourced rate gives no cost; an unguaranteed advance is flagged', () => {
    const [noRate, unguaranteed] = compareProjectModes({ ...base, scenarios: [{ ...lots, quoteCurrency: 'EUR' }, { ...lots, guaranteeRate: 0.4 }] }).scenarios;
    assert.equal(noRate.cout.total, null);
    assert.equal(noRate.avertissements.includes('rateMissing'), true);
    assert.equal(unguaranteed.avertissements.includes('advanceNotFullyGuaranteed'), true);
    assert.equal(unguaranteed.garanties.avanceNonGarantie, DA(1_035_000), '60 % of the 1,725 M DA advance');
  });
});

describe('D6 — orientation of a financing need: the families, the documents and an indicative cost only from a rate given (ECR-0018)', () => {
  test('no need chosen: the « why » questionnaire comes back, nothing is computed', () => {
    const r = orientNeed({});
    assert.equal(r.calculable, false);
    assert.deepEqual(r.questions, ['why', 'amount', 'duration', 'documents']);
    assert.equal(r.methodeSansPartenaire, true);
  });
  test('an investment of 5 M DA over 60 months at the 6 % the person gives: 96 664,01 DA a month, 799 840,60 DA of interest', () => {
    const r = orientNeed({ need: 'capex', amount: DA(5_000_000), months: 60, annualRate: 0.06, available: ['identityAndStatus', 'businessPlan', 'quotations'] });
    const loan = r.familles.find((f) => f.cle === 'investmentLoan');
    assert.equal(loan.cout.mensualite, DA(96_664.01));
    assert.equal(loan.cout.interets, DA(799_840.6));
    assert.equal(loan.cout.total, DA(5_799_840.6));
    assert.equal(r.offreFerme, false);
  });
  test('without a rate there is no cost; a family without a rate to apply says so; readiness counts the documents at hand', () => {
    const r = orientNeed({ need: 'capex', amount: DA(5_000_000), months: 60, available: ['identityAndStatus', 'businessPlan', 'quotations'] });
    const loan = r.familles.find((f) => f.cle === 'investmentLoan');
    assert.equal(loan.cout, null);
    assert.equal(loan.avertissements.includes('rateNotGiven'), true);
    assert.equal(r.familles.find((f) => f.cle === 'leasing').avertissements.includes('noRateToApply'), true);
    assert.equal(r.preparation.part, 0.38, '3 of the 8 documents the proposed families ask for');
    assert.equal(r.preparation.manquantes.includes('taxClearance'), true);
  });
});

describe('D7 — public schemes: neutral ranking among dated sources, never an eligibility taken for granted (ECR-0184)', () => {
  const today = '2026-12-21';
  const a = { label: 'A', organism: 'angem', source: 'Guichet', sourceDate: '2026-12-01', ceiling: DA(1_000_000), personalShareRate: 0.05, annualRate: 0, delayDays: 30 };
  const b = { label: 'B', organism: 'bank', source: 'Tarif', sourceDate: '2026-06-01', ceiling: DA(2_000_000), annualRate: 0.06, feesRate: 0.01, delayDays: 15, eligibilityConfirmed: true };
  test('2 M DA over 36 months: the ceiling of A covers half, the bank costs 190 379,32 DA of interest and 20 000 DA of fees', () => {
    const r = comparePublicSchemes({ amount: DA(2_000_000), months: 36, today, schemes: [a, b] });
    assert.equal(r.dispositifs[0].couverture, 0.5);
    assert.equal(r.dispositifs[0].cout.interets, 0, 'a zero rate costs nothing');
    assert.equal(r.dispositifs[0].apportPersonnel, DA(100_000));
    // R60-54 (MES-0138, MES-0139): 100 000 ÷ 2 000 000 = 5 %; 2 000 000 − 100 000 − 1 000 000 = 900 000 left to finance.
    assert.equal(r.dispositifs[0].apportRelatif, 0.05);
    assert.equal(r.dispositifs[0].resteAFinancer, DA(900_000));
    assert.equal(r.dispositifs[1].apportRelatif, null, 'no personal share given: not computed');
    assert.equal(r.dispositifs[1].resteAFinancer, null);
    assert.equal(r.dispositifs[1].cout.interets, DA(190_379.32));
    assert.equal(r.dispositifs[1].cout.frais, DA(20_000));
    assert.deepEqual(r.meilleurs, { couverture: [1], apport: [0], coutTotal: [0], delai: [1] });
  });
  test('an eligibility not confirmed stays « non_confirmee »; an old source is flagged; a scheme without a dated source is not ranked', () => {
    const c = { label: 'C', organism: 'anade', ceiling: DA(3_000_000), delayDays: 1, annualRate: 0 };
    const r = comparePublicSchemes({ amount: DA(2_000_000), months: 36, today, schemes: [a, b, c] });
    assert.equal(r.dispositifs[0].eligibilite, 'non_confirmee');
    assert.equal(r.dispositifs[1].eligibilite, 'confirmee');
    assert.equal(r.dispositifs[1].avertissements.includes('sourceStale'), true);
    assert.equal(r.dispositifs[2].avertissements.includes('sourceMissing'), true);
    assert.equal(r.meilleurs.delai.includes(2), false, 'the shortest delay of C is not retained: no dated source');
    assert.equal(r.offreFerme, false);
  });
});

describe('D8 — conventional credit against Murabaha and Ijara: the same asset, horizon and contribution (CMP-017 / CMP-061)', () => {
  const base = { amount: DA(1_000_000), months: 60, contribution: DA(200_000) };
  const all = { ...base, conventional: { annualRate: 0.06, feesRate: 0.01 }, murabaha: { margin: DA(120_000), feesRate: 0.01 }, ijara: { monthlyRent: DA(16_000), purchasePrice: DA(10_000), feesRate: 0.01 } };
  test('800 000 DA financed over 60 months: the credit costs 127 974,40 of interest + 8 000 of fees, the Murabaha 120 000 + 8 000, the Ijara 178 000', () => {
    const { options } = compareIslamic(all);
    assert.equal(options.conventional.mensualite, DA(15_466.24));
    assert.equal(options.conventional.coutDuFinancement, DA(135_974.4));
    assert.equal(options.murabaha.prixContractuel, DA(920_000));
    assert.equal(options.murabaha.coutTotal, DA(928_000));
    assert.equal(options.murabaha.coutDuFinancement, DA(128_000));
    assert.equal(options.ijara.coutTotal, DA(978_000), '16 000 × 60 + the final price 10 000 + fees 8 000');
    assert.equal(options.ijara.coutDuFinancement, DA(178_000));
    assert.equal(options.conventional.cashInitial, DA(208_000), 'the contribution + the fees, up front');
  });
  test('the calendar adds up, the lowest total is named without a recommendation, an Islamic offer carries no rate', () => {
    const r = compareIslamic(all);
    assert.equal(r.options.ijara.calendrier.length, 5);
    assert.equal(r.options.ijara.calendrier[4].paye, DA(16_000 * 12 + 10_000), 'the final price falls in the last year');
    assert.deepEqual(r.meilleurs.coutTotal, ['murabaha']);
    assert.equal(r.offreFerme, false);
    assert.equal(r.options.murabaha.avertissements.includes('noStandardRate'), true);
    assert.equal(r.options.conventional.propriete, 'buyerFromStart');
    assert.equal(r.options.ijara.propriete, 'lessorUntilTransfer');
  });
  test('without a rate, a margin or a rent there is no cost; a contribution covering the whole price computes nothing', () => {
    const r = compareIslamic({ ...base, conventional: {}, murabaha: {}, ijara: {} });
    assert.equal(r.options.conventional.coutTotal, null);
    assert.equal(r.options.murabaha.coutTotal, null);
    assert.equal(r.options.ijara.coutTotal, null);
    assert.deepEqual(r.meilleurs.coutTotal, []);
    assert.equal(compareIslamic({ ...base, contribution: DA(1_000_000), conventional: { annualRate: 0.06 } }).calculable, false);
  });
});


// MES-0593 (R60-59): the need routed by duration, guarantee and own funds — a family is never removed, it is ranked after.
describe('MES-0593 — routage du besoin selon durée, garantie et apport', () => {
  test('a long cash gap puts the short-term families after; no guarantee puts the investment loan after', async () => {
    const { orientNeed } = await import('../../src/services/finFinancingGuide.service.js');
    const gap = orientNeed({ need: 'cashGap', amount: 1_000_000_00, months: 24 });
    assert.deepEqual(gap.familles.map((f) => f.cle), ['ownFundsOrPartner', 'treasuryCredit', 'receivableFinancing'], 'the two short-term families after');
    assert.ok(gap.familles.find((f) => f.cle === 'treasuryCredit').avertissements.includes('durationBeyondShortTerm'));
    assert.deepEqual(gap.routage.criteres, ['need', 'duration']);
    const capex = orientNeed({ need: 'capex', amount: 5_000_000_00, months: 60, guaranteeAvailable: false, ownFunds: 1_000_000_00 });
    assert.equal(capex.familles.at(-1).cle, 'investmentLoan');
    assert.ok(capex.familles.at(-1).avertissements.includes('guaranteeUnavailable'));
    assert.equal(capex.familles.length, 5, 'nothing removed');
    assert.equal(capex.routage.resteAFinancer, 4_000_000_00);
    assert.equal(capex.routage.couvertParApport, false);
    const short = orientNeed({ need: 'capex', amount: 1_000_00, months: 6 });
    assert.deepEqual(short.familles.slice(-2).map((f) => f.cle).sort(), ['investmentLoan', 'leasing']);
  });

  test('own funds covering the need come first; nothing said, nothing routed', async () => {
    const { orientNeed } = await import('../../src/services/finFinancingGuide.service.js');
    const covered = orientNeed({ need: 'stock', amount: 500_000_00, ownFunds: 600_000_00 });
    assert.equal(covered.familles[0].cle, 'ownFundsOrPartner');
    assert.deepEqual([covered.routage.couvertParApport, covered.routage.resteAFinancer], [true, 0]);
    const plain = orientNeed({ need: 'stock', amount: 500_000_00 });
    assert.deepEqual(plain.familles.map((f) => f.cle), ['stockFinancing', 'treasuryCredit', 'ownFundsOrPartner'], 'no criterion given: the order of the need');
    assert.equal(plain.routage.resteAFinancer, null);
  });
});
