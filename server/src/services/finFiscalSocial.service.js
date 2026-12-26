import {
  CASNOS,
  CNAS_BRANCHES,
  CNAS_TOTALS,
  FISCAL_SOCIAL_FORMULAS,
  IFU_AE,
  IFU_CALENDAR,
  CNAS_PENALTIES,
  FIXED_PENALTIES,
  IFU_GENERAL,
  SIMULATOR_RULE_KEYS,
  g12bisUnpaidPenalty,
  lateFilingRate,
  latePaymentRate,
} from '../constants/finFiscalSocialRules.js';
import { computed } from './finance/contract.js';
import { describeFormula } from './finance/describe.js';
import { employerRules, payslip } from './finPayrollEngine.js';
import { confirmedValues } from './regulatoryParams.service.js';

/**
 * Simulateurs IFU, CNAS et CASNOS (2026-12-12). Ils ne lisent aucune donnée de
 * la personne et ne gardent rien : seules les règles en vigueur sont lues (la
 * valeur confirmée par l'administration, sinon celle du référentiel, marquée
 * provisoire). Chaque chiffre porte sa formule (contrat P4-09), pour le
 * « Pourquoi ? ».
 */

const round = (value) => Math.round(value);
const iso = (year, { month, day }) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const number = (text) => {
  if (text === null || text === undefined || String(text).trim() === '') return null;
  const n = Number(String(text).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** The rules in force on `at`, and the keys still provisional for each simulator. */
export async function fiscalSocialRules(at = new Date()) {
  const keys = [...new Set(Object.values(SIMULATOR_RULE_KEYS).flat())];
  const confirmed = await confirmedValues(keys, at);

  // PARM-002 (taux) and PARM-003 (plafond, en dinars) are numbers the
  // administration may correct; anything unreadable keeps the référentiel's value.
  const aeRate = number(confirmed['PARM-002']);
  const aeCeiling = number(confirmed['PARM-003']);
  const payroll = await employerRules(at);
  const provisional = new Set(payroll.provisoires);
  if (aeRate === null || aeRate > 1) provisional.add('PARM-002');
  if (aeCeiling === null || aeCeiling === 0) provisional.add('PARM-003');
  for (const key of keys) if (confirmed[key] === null) provisional.add(key);

  const provisoires = Object.fromEntries(Object.entries(SIMULATOR_RULE_KEYS).map(([name, list]) => [name, list.filter((key) => provisional.has(key))]));
  return {
    ifu: {
      general: IFU_GENERAL,
      ae: {
        ...IFU_AE,
        rate: aeRate !== null && aeRate <= 1 ? aeRate : IFU_AE.rate,
        ceiling: aeCeiling ? round(aeCeiling * 100) : IFU_AE.ceiling,
      },
      calendar: IFU_CALENDAR,
    },
    payroll,
    casnos: CASNOS,
    provisoires,
  };
}

const ctx = { currency: 'DZD' };

/** IFU (F01, F02, F09, F16, F17). */
export function simulateIfu(input, rules) {
  const { regime, year, firstYear = false, latePaymentMonths = 0, lateFilingMonths = 0, g8Missing = false, registerMissing = false, g12bisUnpaidMonths = 0 } = input;
  const general = regime === 'general';
  const sales = general ? (input.salesTurnover ?? 0) : 0;
  const other = general ? (input.otherTurnover ?? 0) : 0;
  const turnover = general ? sales + other : input.turnover;
  const scale = general ? rules.ifu.general : rules.ifu.ae;

  let tax = null;
  let formula = general ? 'FS-F01' : 'FS-F02';
  let beforeMinimum = null;
  // 2026-12-20 (the client): the IFU is computed on the net turnover — the invoices collected less the refunds to the
  // customers and the credit notes, never the expenses; never below 0. A mixed activity shares the net in the
  // proportion of each part.
  const refunds = input.refunds ?? 0;
  const net = Math.max(0, turnover - refunds);
  // The ceiling too is read against the turnover collected less the refunds and credit notes (the client, 2026-12-20).
  const eligible = net <= scale.ceiling;
  const share = turnover > 0 ? net / turnover : 0;
  if (eligible) {
    beforeMinimum = general ? round(sales * share * scale.salesRate + other * share * scale.otherRate) : round(net * scale.rate);
    tax = Math.max(beforeMinimum, scale.minimum);
  }
  const inputs = general
    ? { salesTurnover: sales, otherTurnover: other, refunds, net, salesRate: scale.salesRate, otherRate: scale.otherRate, minimum: scale.minimum, ceiling: scale.ceiling }
    : { turnover, refunds, net, rate: scale.rate, minimum: scale.minimum, ceiling: scale.ceiling };
  const warnings = eligible ? [] : ['overCeiling'];

  const resultats = {
    impot: computed(formula, tax, { inputs: { ...inputs, beforeMinimum }, ...ctx }),
  };

  // F09: the instalments of the year, except the first year (G12 bis only).
  let echeancier = null;
  if (tax !== null && !firstYear) {
    // 2026-12-20 (référentiel 2026, F09: « 50 % à G12 puis 25 % … ; minimum non fractionnable »): an IFU at its minimum
    // is paid whole with the G12; it is never split into instalments.
    const atMinimum = beforeMinimum < scale.minimum;
    const [first, second] = rules.ifu.calendar.instalments.map((step) => round(tax * step.share));
    const amounts = [first, second, tax - first - second];
    echeancier = {
      integral: { amount: tax, due: iso(year, rules.ifu.calendar.g12) },
      fractionne: atMinimum ? null : rules.ifu.calendar.instalments.map((step, index) => ({ share: step.share, amount: amounts[index], from: iso(year, step.from), to: iso(year, step.to) })),
      minimumNonFractionnable: atMinimum,
    };
    resultats.premierVersement = computed('FS-F03', atMinimum ? tax : amounts[0], { inputs: { impot: tax, share: atMinimum ? 1 : rules.ifu.calendar.instalments[0].share, minimumNonFractionnable: atMinimum }, ...ctx });
  }
  if (tax !== null && latePaymentMonths > 0) {
    const rate = latePaymentRate(latePaymentMonths);
    resultats.majorationPaiement = computed('FS-F04', round(tax * rate), { inputs: { impot: tax, mois: latePaymentMonths, taux: rate }, ...ctx });
  }
  if (tax !== null && lateFilingMonths > 0) {
    const rate = lateFilingRate(lateFilingMonths);
    resultats.majorationDepot = computed('FS-F05', round(tax * rate), { inputs: { impot: tax, mois: lateFilingMonths, taux: rate }, ...ctx });
  }
  // Audit 26/12: fixed fines, which do not depend on the tax.
  if (g8Missing) resultats.amendeG8 = computed('FS-F17', FIXED_PENALTIES.g8Missing, { inputs: { g8Missing: true }, ...ctx });
  if (registerMissing) resultats.amendeRegistre = computed('FS-F18', FIXED_PENALTIES.registerMissing, { inputs: { registerMissing: true }, ...ctx });
  if (g12bisUnpaidMonths > 0) resultats.amendeG12bis = computed('FS-F19', g12bisUnpaidPenalty(g12bisUnpaidMonths), { inputs: { mois: g12bisUnpaidMonths }, ...ctx });

  return {
    simulateur: 'ifu',
    regime,
    eligible,
    minimumApplique: tax !== null && beforeMinimum < scale.minimum,
    tauxEffectif: tax !== null && turnover > 0 ? tax / turnover : null,
    resultats,
    echeancier,
    declarations: firstYear
      ? [{ form: 'G12bis', due: iso(year + 1, rules.ifu.calendar.g12bis) }]
      : [
          { form: 'G12', due: iso(year, rules.ifu.calendar.g12) },
          { form: 'G12bis', due: iso(year + 1, rules.ifu.calendar.g12bis) },
        ],
    avertissements: warnings,
    provisoires: rules.provisoires.ifu,
  };
}

/** CNAS (S03 to S08), with the payroll engine's own rates and IRG scale. */
export function simulateCnas(input, rules) {
  const { grossSalary, employees = 1, activityLateMonths = 0, unaffiliatedEmployees = 0, dasLateMonths = 0, dasErrorEmployees = 0 } = input;
  const r = rules.payroll;
  const slip = payslip({ baseSalary: grossSalary }, r);
  const irg = slip.irg;
  const total = slip.employeeContrib + slip.employerContrib + slip.socialWorks;
  const inputs = { grossSalary };
  const resultats = {
    salariale: computed('FS-F06', slip.employeeContrib, { inputs: { ...inputs, taux: r.employeeRate }, ...ctx }),
    patronale: computed('FS-F07', slip.employerContrib, { inputs: { ...inputs, taux: r.employerRate }, ...ctx }),
    oeuvresSociales: computed('FS-F08', slip.socialWorks, { inputs: { ...inputs, taux: r.socialWorksRate }, ...ctx }),
    totalCotisations: computed('FS-F09', total, { inputs: { salariale: slip.employeeContrib, patronale: slip.employerContrib, oeuvresSociales: slip.socialWorks }, ...ctx }),
    irg: computed('FS-F15', irg, { inputs: { imposable: slip.taxable }, ...ctx }),
    salaireNet: computed('FS-F11', slip.net, { inputs: { grossSalary, salariale: slip.employeeContrib, irg }, ...ctx }),
    coutEmployeur: computed('FS-F10', slip.employerCost, { inputs: { grossSalary, patronale: slip.employerContrib, oeuvresSocialesSuiviesAPart: slip.socialWorks }, ...ctx }),
  };
  // Audit 26/12 (S17 to S19): indicative penalties, computed only when a delay or a count is entered.
  const monthlyDue = total * employees;
  if (activityLateMonths > 0) {
    const p = CNAS_PENALTIES.activityDeclaration;
    resultats.penaliteActivite = computed('FS-F20', round(p.fixed + p.perMonthShare * activityLateMonths * monthlyDue), { inputs: { mois: activityLateMonths, cotisationsMensuelles: monthlyDue }, ...ctx });
  }
  if (unaffiliatedEmployees > 0) {
    resultats.penaliteAffiliation = computed('FS-F21', CNAS_PENALTIES.affiliationPerEmployee * unaffiliatedEmployees, { inputs: { salaries: unaffiliatedEmployees }, ...ctx });
  }
  if (dasLateMonths > 0) {
    const p = CNAS_PENALTIES.das;
    const rate = round((p.share + p.perMonthShare * dasLateMonths) * 10_000) / 10_000;
    resultats.majorationDas = computed('FS-F22', round(monthlyDue * 12 * rate), { inputs: { mois: dasLateMonths, cotisationsAnnuelles: monthlyDue * 12, taux: rate }, ...ctx });
  }
  if (dasErrorEmployees > 0) {
    resultats.penaliteDas = computed('FS-F23', CNAS_PENALTIES.dasErrorPerEmployee * dasErrorEmployees, { inputs: { salaries: dasErrorEmployees }, ...ctx });
  }
  const ordinary = r.employerRate === CNAS_TOTALS.employer && r.employeeRate === CNAS_TOTALS.employee && r.socialWorksRate === CNAS_TOTALS.socialWorks;
  const quarterly = employees < r.calendar.quarterlyBelow;
  return {
    simulateur: 'cnas',
    employes: employees,
    resultats,
    // The same figures for every employee of the same salary, by month and by year.
    totaux: {
      mensuel: { cotisations: total * employees, coutEmployeur: slip.employerCost * employees, irg: irg * employees },
      annuel: { cotisations: total * employees * 12, coutEmployeur: slip.employerCost * employees * 12, irg: irg * employees * 12 },
    },
    branches: ordinary
      ? CNAS_BRANCHES.map((branch) => ({
          key: branch.key,
          code: branch.code,
          employer: round(grossSalary * branch.employer),
          employee: round(grossSalary * branch.employee),
          socialWorks: round(grossSalary * branch.socialWorks),
          rates: { employer: branch.employer, employee: branch.employee, socialWorks: branch.socialWorks },
        }))
      : null,
    taux: { employer: r.employerRate, employee: r.employeeRate, socialWorks: r.socialWorksRate },
    declaration: { periodicite: quarterly ? 'trimestrielle' : 'mensuelle', jours: r.calendar.socialDays, irgJour: r.calendar.irgDay },
    avertissements: grossSalary < r.snmg ? ['belowMinimumWage'] : [],
    snmg: r.snmg,
    provisoires: rules.provisoires.cnas,
  };
}

/** CASNOS (S01, S02). */
export function simulateCasnos(input, rules) {
  const { regime, annualIncome, year, agriculture = false } = input;
  const c = rules.casnos;
  const floor = rules.payroll.snmg * 12;
  const ceiling = floor * c.ceilingMultiple;
  const base = Math.min(Math.max(annualIncome, floor), ceiling);
  const contribution = round(base * c.rate);
  const resultats = {
    assiette: computed('FS-F12', base, { inputs: { annualIncome, plancher: floor, plafond: ceiling }, ...ctx }),
    cotisation: computed('FS-F13', contribution, { inputs: { assiette: base, taux: c.rate }, ...ctx }),
  };
  if (regime === 'auto_entrepreneur') resultats.forfait = computed('FS-F14', c.aeFlat, { inputs: {}, ...ctx });
  return {
    simulateur: 'casnos',
    regime,
    resultats,
    repartition: { assurances: round(base * c.insuranceRate), retraite: contribution - round(base * c.insuranceRate) },
    bornes: { plancher: floor, plafond: ceiling, cotisationMin: round(floor * c.rate), cotisationMax: round(ceiling * c.rate) },
    ramene: annualIncome < floor ? 'plancher' : annualIncome > ceiling ? 'plafond' : null,
    // S02: the flat rate is an option, never imposed — both are shown, the cheaper one named.
    moinsCher: regime === 'auto_entrepreneur' ? (c.aeFlat <= contribution ? 'forfait' : 'ordinaire') : null,
    echeance: iso(year, agriculture ? c.dueAgriculture : c.due),
    provisoires: rules.provisoires.casnos,
  };
}

/** What the page needs before anything is typed: the rules in force and the formulas. */
export async function fiscalSocialOverview(at = new Date()) {
  const rules = await fiscalSocialRules(at);
  return {
    ifu: { general: rules.ifu.general, ae: rules.ifu.ae, calendar: rules.ifu.calendar },
    cnas: { taux: { employer: rules.payroll.employerRate, employee: rules.payroll.employeeRate, socialWorks: rules.payroll.socialWorksRate }, snmg: rules.payroll.snmg, branches: CNAS_BRANCHES },
    casnos: { ...rules.casnos, snmg: rules.payroll.snmg },
    formules: FISCAL_SOCIAL_FORMULAS.map((formula) => describeFormula(formula.id)),
    provisoires: rules.provisoires,
  };
}
