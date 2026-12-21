/**
 * test.txt D3 (2026-12-21) — CMP-062 « Apport vs crédit vs subvention » (« Référentiel unique Professionnels, Commerce,
 * Diaspora », tab 15_COMPARATEURS): inputs amount, access conditions, dilution, instalments; outputs cash, cost,
 * control, dossier. Rule of the sheet: the same horizon and currency for the three, fees and risks detailed; and
 * « ne constitue pas une offre ferme ».
 *
 * A comparison stores nothing. Pure functions: what is not given stays `null` (never 0), and nothing is ranked on a
 * number that cannot be computed. No option is ever « recommended »: the result lists what each one costs, asks and
 * requires, and says which is the lowest on each criterion.
 *
 * Amounts in centimes, rates as decimals (0.06 = 6 %), durations in months.
 */

const n = (value) => (value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value));
const round = (value) => (value === null ? null : Math.round(value));
const positive = (value) => value !== null && value > 0;

/** The constant monthly instalment of a loan (the client's case: 1 000 000 at 6 % over 60 months = 19 332.80). */
export function annuity(principal, annualRate, months) {
  if (!positive(principal) || !positive(months) || annualRate === null || annualRate < 0) return null;
  const r = annualRate / 12;
  return r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
}

// What each source usually asks for, and what usually goes wrong. Keys of the texts, translated on the screen.
export const FUNDING_DOCUMENTS = {
  own: ['originOfFunds', 'transferProof', 'ownerStatement'],
  partner: ['originOfFunds', 'transferProof', 'shareholderAgreement', 'capitalIncrease'],
  loan: ['businessPlan', 'financialStatements', 'guaranteeDeeds', 'identityAndStatus', 'quotations'],
  grant: ['eligibilityFile', 'quotations', 'businessPlan', 'proofOfOwnShare', 'useReport'],
};
export const FUNDING_RISKS = {
  own: ['liquidityDrain', 'noSharedRisk'],
  partner: ['controlLoss', 'valuationDispute', 'exitClauses'],
  loan: ['repaymentWhateverTheResult', 'guaranteeCalled', 'variableRate', 'earlyRepaymentFees'],
  grant: ['lateOrRefused', 'clawback', 'reportingBurden', 'needToPrefinance'],
};

const comparable = (value) => (value === null ? Infinity : value);

/**
 * @param {object} input
 *   amount (the sum needed), months (the horizon, shared), currency (display only, shared)
 *   own:   { opportunityRate?, dilution?, valuation? }            — own funds, or a partner when `dilution` is given
 *   loan:  { annualRate, feesRate?, insuranceRate?, guarantee? }
 *   grant: { grantShare, delayMonths?, reportingMonths? }
 */
export function compareFunding(input) {
  const amount = n(input.amount);
  const months = n(input.months);
  const warnings = [];
  if (!positive(amount) || !positive(months)) return { calculable: false, avertissements: ['amountAndHorizonRequired'], options: [] };
  const years = months / 12;

  // ---- own funds, or a partner's money ------------------------------------------------------------------------
  const own = input.own ?? {};
  const dilution = n(own.dilution);
  const partner = positive(dilution);
  const opportunityRate = n(own.opportunityRate);
  const valuation = n(own.valuation);
  const opportunityCost = !partner && opportunityRate !== null ? amount * opportunityRate * years : null;
  const sharedValue = partner && valuation !== null ? dilution * valuation : null;
  const apport = {
    option: 'apport',
    nature: partner ? 'partner' : 'own',
    cash: { decaisseAuDepart: partner ? 0 : round(amount), mensualite: 0, totalDecaisse: partner ? 0 : round(amount), fondsObtenus: round(amount), delaiMois: 0, aPrefinancer: 0 },
    cout: {
      total: partner ? round(sharedValue) : round(opportunityCost),
      detail: { opportunite: round(opportunityCost), valeurCedee: round(sharedValue), frais: 0, interets: 0, assurance: 0 },
      tauxAnnuelSimple: partner ? null : opportunityRate,
      incomplet: partner ? sharedValue === null : opportunityCost === null,
    },
    controle: { dilution: partner ? dilution : 0, garantie: 0, obligations: partner ? ['shareholderRights'] : [] },
    dossier: FUNDING_DOCUMENTS[partner ? 'partner' : 'own'],
    risques: FUNDING_RISKS[partner ? 'partner' : 'own'],
  };
  if (partner && valuation === null) warnings.push('valuationMissing');
  if (!partner && opportunityRate === null) warnings.push('opportunityRateMissing');
  if (partner && dilution > 1) warnings.push('dilutionAboveOne');

  // ---- loan ---------------------------------------------------------------------------------------------------
  const loan = input.loan ?? {};
  const annualRate = n(loan.annualRate);
  const feesRate = n(loan.feesRate) ?? 0;
  const insuranceRate = n(loan.insuranceRate) ?? 0;
  const guarantee = n(loan.guarantee) ?? 0;
  // A bank asks the instalment rounded to the centime, so the total paid is that instalment times the months.
  const instalment = round(annuity(amount, annualRate, months));
  const fees = amount * feesRate;
  const insurance = amount * insuranceRate * years;
  const interests = instalment === null ? null : instalment * months - amount;
  const credit = {
    option: 'credit',
    nature: 'loan',
    cash: {
      decaisseAuDepart: round(fees),
      mensualite: round(instalment),
      totalDecaisse: instalment === null ? null : round(instalment * months + fees + insurance),
      fondsObtenus: round(amount - fees),
      delaiMois: 0,
      aPrefinancer: 0,
    },
    cout: {
      total: interests === null ? null : round(interests + fees + insurance),
      detail: { opportunite: null, valeurCedee: null, frais: round(fees), interets: round(interests), assurance: round(insurance) },
      tauxAnnuelSimple: interests === null ? null : Math.round(((interests + fees + insurance) / amount / years) * 10000) / 10000,
      incomplet: interests === null,
    },
    controle: { dilution: 0, garantie: round(guarantee), obligations: ['repaymentSchedule', ...(guarantee > 0 ? ['guaranteeGiven'] : [])] },
    dossier: FUNDING_DOCUMENTS.loan,
    risques: FUNDING_RISKS.loan,
  };
  if (annualRate === null) warnings.push('loanRateMissing');

  // ---- grant --------------------------------------------------------------------------------------------------
  const grantInput = input.grant ?? {};
  const grantShare = n(grantInput.grantShare);
  const delay = n(grantInput.delayMonths) ?? 0;
  const reportingMonths = n(grantInput.reportingMonths);
  const granted = grantShare === null ? null : amount * Math.min(1, Math.max(0, grantShare));
  const grant = {
    option: 'subvention',
    nature: 'grant',
    cash: {
      decaisseAuDepart: granted === null ? null : round(amount - granted),
      mensualite: 0,
      totalDecaisse: granted === null ? null : round(amount - granted),
      fondsObtenus: round(granted),
      delaiMois: delay,
      // The grant is paid after the spending: until then the beneficiary advances it.
      aPrefinancer: delay > 0 ? round(granted) : 0,
    },
    cout: { total: granted === null ? null : 0, detail: { opportunite: null, valeurCedee: null, frais: 0, interets: 0, assurance: 0 }, tauxAnnuelSimple: granted === null ? null : 0, incomplet: granted === null },
    controle: { dilution: 0, garantie: 0, obligations: ['useOfFundsControl', ...(reportingMonths ? ['periodicReporting'] : [])] },
    dossier: FUNDING_DOCUMENTS.grant,
    risques: FUNDING_RISKS.grant,
    suiviMois: reportingMonths,
  };
  if (grantShare === null) warnings.push('grantShareMissing');
  if (grantShare !== null && (grantShare < 0 || grantShare > 1)) warnings.push('grantShareOutOfRange');

  const options = [apport, credit, grant];
  // The lowest on each criterion among the options where it can be computed — never a recommendation.
  const lowest = (pick) => {
    const rows = options.filter((o) => pick(o) !== null);
    if (rows.length === 0) return null;
    const best = Math.min(...rows.map((o) => pick(o)));
    return rows.filter((o) => pick(o) === best).map((o) => o.option);
  };
  return {
    calculable: true,
    montant: round(amount),
    horizonMois: months,
    options,
    meilleurs: {
      coutTotal: lowest((o) => (o.cout.incomplet ? null : o.cout.total)),
      decaisseAuDepart: lowest((o) => o.cash.decaisseAuDepart),
      totalDecaisse: lowest((o) => o.cash.totalDecaisse),
      controle: lowest((o) => o.controle.dilution * 1e12 + o.controle.garantie),
      delai: lowest((o) => o.cash.delaiMois),
    },
    avertissements: warnings,
    // CMP-062: « Ne constitue pas une offre ferme ».
    offreFerme: false,
  };
}

export { comparable };
