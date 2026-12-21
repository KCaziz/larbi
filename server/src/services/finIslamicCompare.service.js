/**
 * test.txt D8 (2026-12-22) — CMP-017 « Mourabaha / Ijara » and CMP-061 « Crédit conventionnel vs finance islamique »
 * (« Référentiel unique Professionnels, Commerce, Diaspora », tab 15_COMPARATEURS): inputs amount, contractual price,
 * margin, instalments, fees, ownership of the asset; outputs the total cost over the calendar, the conditions and the
 * risks. Rules of the sheet: « Financement islamique n'est pas taux standard » — an Islamic offer is a contractual price
 * or a rent, never shown as an interest rate; « même horizon, même devise, frais et risques détaillés »; « ne constitue
 * pas une offre ferme »; « sans préjuger du résultat du partenaire ».
 *
 * A comparison stores nothing. Pure functions; what is not given stays `null` (never 0) and ranks nothing. No option is
 * ever « recommended »: the result lists what each one costs, asks and requires, and names the lowest on each criterion.
 *
 * Amounts in centimes, rates as decimals (0.06 = 6 %), durations in months. The three options finance the same asset,
 * over the same number of months, with the same personal contribution paid up front.
 */

import { annuity } from './finFundingChoice.service.js';

const n = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const round = (v) => (v === null ? null : Math.round(v));
const positive = (v) => v !== null && v > 0;

export const ISLAMIC_RISKS = {
  conventional: ['variableOrFixedRate', 'lateInterest', 'collateralCalled', 'earlyRepaymentFees'],
  murabaha: ['priceFixedForGood', 'lateTermsInContract', 'assetRiskWithBuyer', 'compareLikeForLike'],
  ijara: ['assetStaysWithLessor', 'purchaseAtEndToConfirm', 'maintenanceClauses', 'rentRevisionClause'],
};
export const ISLAMIC_DOCUMENTS = {
  conventional: ['identityAndStatus', 'financialStatements', 'businessPlan', 'quotations', 'guaranteeDeeds'],
  murabaha: ['identityAndStatus', 'quotations', 'businessPlan', 'financialStatements', 'purchasePromise'],
  ijara: ['identityAndStatus', 'quotations', 'financialStatements', 'leaseContract', 'purchasePromise'],
};
/** Who owns the asset, and from when — the sheet asks for it explicitly. */
export const OWNERSHIP = { conventional: 'buyerFromStart', murabaha: 'buyerAfterSale', ijara: 'lessorUntilTransfer' };

const comparable = (value) => (value === null ? Infinity : value);

/** The calendar: what is paid in each year of the horizon, from the month-by-month schedule. */
function yearly(months, firstPayments, lastPayment = 0) {
  const years = Math.ceil(months / 12);
  return Array.from({ length: years }, (_, y) => {
    const count = Math.min(12, months - y * 12);
    return { annee: y + 1, paye: count * firstPayments + (y === years - 1 ? lastPayment : 0) };
  });
}

/**
 * @param {object} input
 *   amount (the price of the asset), months (the horizon, shared), contribution? (paid up front by the buyer, shared)
 *   conventional: { annualRate, feesRate?, insuranceRate? }
 *   murabaha:     { margin, feesRate? }                    — margin = the bank's profit, in centimes, fixed by contract
 *   ijara:        { monthlyRent, purchasePrice?, feesRate? } — purchasePrice = the price paid at the end to own the asset
 */
export function compareIslamic(input) {
  const amount = n(input?.amount);
  const months = n(input?.months);
  const contribution = n(input?.contribution) ?? 0;
  if (!positive(amount) || !positive(months)) return { calculable: false, options: {}, meilleurs: {}, avertissements: [], offreFerme: false };
  const financed = amount - contribution;
  const avertissements = [];
  if (financed <= 0) return { calculable: false, options: {}, meilleurs: {}, avertissements: ['contributionCoversAll'], offreFerme: false };

  const options = {};

  // Conventional credit — the instalment is rounded to the centime like a bank does before multiplying.
  const c = input.conventional;
  if (c) {
    const rate = n(c.annualRate);
    const feesRate = n(c.feesRate);
    const insuranceRate = n(c.insuranceRate);
    const warn = [];
    let monthly = null;
    let total = null;
    let cost = null;
    if (rate === null) warn.push('rateNotGiven');
    else {
      monthly = round(annuity(financed, rate, months));
      const interest = rate === 0 ? 0 : monthly * months - financed;
      const fees = feesRate === null ? 0 : round(financed * feesRate);
      const insurance = insuranceRate === null ? 0 : round(financed * insuranceRate * (months / 12));
      total = financed + interest + fees + insurance;
      cost = interest + fees + insurance;
      options.conventional = { interets: interest, frais: fees, assurance: insurance };
    }
    if (feesRate === null) warn.push('feesNotGiven');
    options.conventional = { ...(options.conventional ?? {}), mensualite: monthly, coutTotal: total, coutDuFinancement: cost, cashInitial: contribution + (feesRate === null ? 0 : round(financed * feesRate)), avertissements: warn };
  }

  // Murabaha — the bank buys the asset and resells it at a contractual price (cost + margin), paid in equal instalments.
  const m = input.murabaha;
  if (m) {
    const margin = n(m.margin);
    const feesRate = n(m.feesRate);
    const warn = ['noStandardRate'];
    let monthly = null;
    let total = null;
    let cost = null;
    let price = null;
    if (margin === null) warn.push('marginNotGiven');
    else {
      price = financed + margin;
      monthly = round(price / months);
      const fees = feesRate === null ? 0 : round(financed * feesRate);
      total = price + fees; // the contractual price is exact; the instalment is rounded to the centime
      cost = total - financed;
    }
    if (feesRate === null) warn.push('feesNotGiven');
    options.murabaha = { prixContractuel: price, marge: margin, mensualite: monthly, coutTotal: total, coutDuFinancement: cost, cashInitial: contribution + (feesRate === null ? 0 : round(financed * feesRate)), avertissements: warn };
  }

  // Ijara — the lessor keeps the asset and rents it; ownership passes only at the end, against a purchase price.
  const j = input.ijara;
  if (j) {
    const rent = n(j.monthlyRent);
    const purchase = n(j.purchasePrice);
    const feesRate = n(j.feesRate);
    const warn = ['noStandardRate'];
    let total = null;
    let cost = null;
    if (!positive(rent)) warn.push('rentNotGiven');
    else {
      const fees = feesRate === null ? 0 : round(financed * feesRate);
      total = rent * months + (purchase ?? 0) + fees;
      cost = total - financed;
    }
    if (purchase === null) warn.push('purchasePriceNotGiven');
    if (feesRate === null) warn.push('feesNotGiven');
    options.ijara = { loyer: rent, prixAchatFinal: purchase, mensualite: rent, coutTotal: total, coutDuFinancement: cost, cashInitial: contribution + (feesRate === null ? 0 : round(financed * feesRate)), avertissements: warn };
  }

  for (const [key, option] of Object.entries(options)) {
    const monthly = option.mensualite;
    const last = key === 'ijara' ? option.prixAchatFinal ?? 0 : 0;
    option.calendrier = positive(monthly) ? yearly(months, monthly, last) : null;
    option.propriete = OWNERSHIP[key];
    option.documents = ISLAMIC_DOCUMENTS[key];
    option.risques = ISLAMIC_RISKS[key];
  }

  // The lowest on each criterion, among the options that could be computed; a tie names them all.
  const keys = Object.keys(options);
  const lowest = (pick) => {
    const values = keys.map((k) => pick(options[k]));
    if (values.every((v) => v === null)) return [];
    const best = Math.min(...values.map(comparable));
    return keys.filter((k) => comparable(pick(options[k])) === best);
  };
  return {
    calculable: true,
    montant: amount,
    financement: financed,
    apport: contribution,
    dureeMois: months,
    options,
    meilleurs: { coutTotal: lowest((o) => o.coutTotal), cashInitial: lowest((o) => o.cashInitial), mensualite: lowest((o) => o.mensualite) },
    avertissements,
    offreFerme: false,
  };
}
