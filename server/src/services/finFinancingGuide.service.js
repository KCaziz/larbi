/**
 * test.txt D6 + D7 (2026-12-21).
 *
 * D6 — ECR-0018 « Orientation du besoin financier » : motif (nature économique du besoin), montant, durée, documents
 *      disponibles → les familles de solutions expliquées, ce qu'elles demandent, leur coût indicatif et le niveau de
 *      préparation du dossier. Règle de la feuille : « Offre commerciale absente : méthode sans partenaire » — aucune
 *      offre n'est inventée ; le coût n'est calculé que si la personne donne elle-même un taux. Sans besoin choisi,
 *      on renvoie le questionnaire « pourquoi ».
 * D7 — ECR-0184 / CMP-019 / CMP-020 « Comparateur de solutions et dispositifs » : trois dispositifs ou offres au plus,
 *      chacun documenté par la personne (conditions, plafond, apport, taux, garantie, délai, pièces, source datée).
 *      Règle de la feuille : « classement neutre selon critères explicites ; ne jamais afficher disponibilité ou
 *      éligibilité non confirmées ». Aucun montant de dispositif n'est supposé ici : les conditions des organismes
 *      changent, elles se relèvent à la source.
 *
 * Rien n'est enregistré. Montants en centimes, taux en décimaux (0,06 = 6 %), durées en mois. Une valeur absente reste
 * `null` (jamais 0) et ne classe rien.
 */

import { annuity } from './finFundingChoice.service.js';

const n = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
const round = (v) => (v === null ? null : Math.round(v));
const positive = (v) => v !== null && v > 0;
const DAY = 86_400_000;

// ───────────────────────── D6 : orientation ─────────────────────────

export const NEEDS = ['receivable', 'stock', 'capex', 'growth', 'cashGap'];

/** Every document a financing dossier may ask for; the screen offers them as a checklist. */
export const FINANCING_DOCUMENTS = [
  'identityAndStatus', 'financialStatements', 'businessPlan', 'quotations', 'invoicesIssued', 'stockInventory',
  'bankStatements', 'taxClearance', 'guaranteeDeeds', 'originOfFunds', 'eligibilityFile',
];

/**
 * The families of solutions, by the economic nature of the need (the sheet's rule tree: receivable, stock, capex,
 * growth, temporary cash gap). `rated` = a loan-like family whose instalment can be estimated from a rate the person
 * supplies; the others have no rate to apply here.
 */
export const FAMILIES = {
  receivableFinancing: { rated: true, documents: ['identityAndStatus', 'invoicesIssued', 'bankStatements', 'taxClearance'], conditions: ['customerQuality', 'invoiceNotDisputed'] },
  stockFinancing: { rated: true, documents: ['identityAndStatus', 'stockInventory', 'financialStatements', 'bankStatements', 'guaranteeDeeds'], conditions: ['stockAsGuarantee', 'seasonalCycle'] },
  investmentLoan: { rated: true, documents: ['identityAndStatus', 'businessPlan', 'quotations', 'financialStatements', 'taxClearance', 'guaranteeDeeds'], conditions: ['personalContribution', 'guaranteeRequested', 'financedAssetPledged'] },
  leasing: { rated: false, documents: ['identityAndStatus', 'quotations', 'financialStatements', 'taxClearance'], conditions: ['assetStaysWithLessor', 'rentsFixedByContract'] },
  islamicFinancing: { rated: false, documents: ['identityAndStatus', 'quotations', 'businessPlan', 'financialStatements'], conditions: ['assetBasedStructure', 'priceAgreedUpFront'] },
  publicScheme: { rated: false, documents: ['identityAndStatus', 'businessPlan', 'quotations', 'eligibilityFile', 'taxClearance'], conditions: ['eligibilityToConfirm', 'conditionsAtTheSource'] },
  treasuryCredit: { rated: true, documents: ['identityAndStatus', 'financialStatements', 'bankStatements', 'taxClearance'], conditions: ['shortTermOnly', 'repaymentFromCashFlow'] },
  ownFundsOrPartner: { rated: false, documents: ['identityAndStatus', 'originOfFunds', 'businessPlan'], conditions: ['noRepaymentSchedule', 'controlMayBeShared'] },
};

const BY_NEED = {
  receivable: ['receivableFinancing', 'treasuryCredit'],
  stock: ['stockFinancing', 'treasuryCredit', 'ownFundsOrPartner'],
  capex: ['investmentLoan', 'leasing', 'islamicFinancing', 'publicScheme', 'ownFundsOrPartner'],
  growth: ['investmentLoan', 'publicScheme', 'ownFundsOrPartner', 'islamicFinancing'],
  cashGap: ['treasuryCredit', 'receivableFinancing', 'ownFundsOrPartner'],
};

/** The questions asked when no need was chosen (« Sans besoin : questionnaire pourquoi »). */
export const QUESTIONS = ['why', 'amount', 'duration', 'documents'];

export function orientNeed(input) {
  const need = NEEDS.includes(input?.need) ? input.need : null;
  const amount = n(input?.amount);
  const months = n(input?.months);
  const annualRate = n(input?.annualRate);
  const available = new Set((Array.isArray(input?.available) ? input.available : []).filter((d) => FINANCING_DOCUMENTS.includes(d)));

  if (!need) {
    return { calculable: false, besoin: null, questions: QUESTIONS, offreFerme: false, methodeSansPartenaire: true };
  }

  const familles = BY_NEED[need].map((key) => {
    const def = FAMILIES[key];
    const pieces = def.documents.map((cle) => ({ cle, disponible: available.has(cle) }));
    const avertissements = [];
    let cout = null;
    if (def.rated) {
      if (!positive(amount)) avertissements.push('amountMissing');
      else if (!positive(months)) avertissements.push('durationMissing');
      else if (annualRate === null) avertissements.push('rateNotGiven');
      else {
        const instalment = round(annuity(amount, annualRate, months));
        const total = annualRate === 0 ? amount : instalment * months;
        cout = { mensualite: instalment, interets: total - amount, total, tauxFourniParLaPersonne: annualRate };
      }
    } else {
      avertissements.push('noRateToApply');
    }
    if (pieces.some((p) => !p.disponible)) avertissements.push('documentsMissing');
    return { cle: key, conditions: def.conditions, pieces, cout, avertissements };
  });

  // Readiness: the share of the documents the proposed families ask for that the person already has.
  const asked = [...new Set(familles.flatMap((f) => f.pieces.map((p) => p.cle)))];
  const have = asked.filter((d) => available.has(d));
  return {
    calculable: true,
    besoin: need,
    montant: amount,
    dureeMois: months,
    familles,
    preparation: { part: asked.length ? Math.round((have.length / asked.length) * 100) / 100 : null, disponibles: have, manquantes: asked.filter((d) => !available.has(d)) },
    offreFerme: false,
    methodeSansPartenaire: true,
  };
}

// ───────────────────────── D7 : dispositifs ─────────────────────────

export const ORGANISMS = ['anade', 'angem', 'cnac', 'aapi', 'bank', 'other'];
export const MAX_SOURCE_AGE_DAYS = 90;
const dayMs = (text) => (text ? Date.parse(`${text}T00:00:00Z`) : null);

export function comparePublicSchemes(input) {
  const amount = n(input?.amount);
  const months = n(input?.months);
  const today = dayMs(input?.today);
  const schemes = Array.isArray(input?.schemes) ? input.schemes : [];
  if (!positive(amount) || !schemes.length) return { calculable: false, dispositifs: [], meilleurs: {}, avertissements: [], offreFerme: false };

  const dispositifs = schemes.map((raw, indice) => {
    const ceiling = n(raw.ceiling);
    const personalShare = n(raw.personalShareRate);
    const annualRate = n(raw.annualRate);
    const feesRate = n(raw.feesRate);
    const sourceDay = dayMs(raw.sourceDate);
    const avertissements = [];

    if (!raw.source) avertissements.push('sourceMissing');
    if (!raw.sourceDate) avertissements.push('sourceNotDated');
    else if (today !== null && sourceDay > today) avertissements.push('sourceInFuture');
    const ageDays = sourceDay !== null && today !== null && sourceDay <= today ? Math.floor((today - sourceDay) / DAY) : null;
    if (ageDays !== null && ageDays > MAX_SOURCE_AGE_DAYS) avertissements.push('sourceStale');
    // A scheme is only ranked when its source is given, dated and not in the future.
    const classable = Boolean(raw.source) && sourceDay !== null && !avertissements.includes('sourceInFuture');

    const eligibilityConfirmed = raw.eligibilityConfirmed === true;
    if (!eligibilityConfirmed) avertissements.push('eligibilityNotConfirmed');
    if (!raw.conditions) avertissements.push('conditionsNotGiven');
    if (!raw.documents) avertissements.push('documentsNotGiven');

    const financed = positive(ceiling) ? Math.min(amount, ceiling) : null;
    const couverture = financed === null ? null : Math.round((financed / amount) * 10_000) / 10_000;
    if (positive(ceiling) && ceiling < amount) avertissements.push('ceilingBelowNeed');
    const apport = personalShare === null ? null : round(amount * personalShare);
    // R60-54 (MES-0138, MES-0139 on ECR-0184): the relative contribution (apport ÷ cost of the project, CAL-0138) and
    // what is left to finance after the contribution and the scheme's ceiling (CAL-0139: need − contribution − what the
    // scheme covers); unknown when the personal share or the ceiling is not given — never 0.
    const apportRelatif = apport === null ? null : Math.round((apport / amount) * 10_000) / 10_000;
    const resteAFinancer = apport === null || !positive(ceiling) ? null : Math.max(0, amount - apport - ceiling);

    let cout = null;
    if (financed !== null && annualRate !== null && positive(months)) {
      const instalment = round(annuity(financed, annualRate, months));
      const frais = feesRate === null ? 0 : round(financed * feesRate);
      const total = annualRate === 0 ? financed : instalment * months;
      cout = { financement: financed, mensualite: instalment, interets: total - financed, frais, total: total - financed + frais };
    } else if (financed !== null && annualRate === null) {
      avertissements.push('rateNotGiven');
    }

    return {
      indice,
      libelle: raw.label,
      organisme: raw.organism,
      source: { texte: raw.source ?? null, date: raw.sourceDate ?? null, ageJours: ageDays, classable },
      eligibilite: eligibilityConfirmed ? 'confirmee' : 'non_confirmee',
      plafond: ceiling,
      couverture,
      apportPersonnel: apport,
      apportRelatif,
      resteAFinancer,
      cout,
      garantie: raw.guarantee ?? null,
      delaiJours: n(raw.delayDays),
      conditions: raw.conditions ?? null,
      pieces: raw.documents ?? null,
      avertissements,
    };
  });

  const lowest = (pick) => {
    const rows = dispositifs.filter((d) => d.source.classable && pick(d) !== null);
    if (!rows.length) return [];
    const best = Math.min(...rows.map((d) => pick(d)));
    return rows.filter((d) => pick(d) === best).map((d) => d.indice);
  };
  const highest = (pick) => {
    const rows = dispositifs.filter((d) => d.source.classable && pick(d) !== null);
    if (!rows.length) return [];
    const best = Math.max(...rows.map((d) => pick(d)));
    return rows.filter((d) => pick(d) === best).map((d) => d.indice);
  };
  return {
    calculable: true,
    montant: amount,
    dureeMois: months,
    dispositifs,
    meilleurs: {
      couverture: highest((d) => d.couverture),
      apport: lowest((d) => d.apportPersonnel),
      coutTotal: lowest((d) => d.cout?.total ?? null),
      delai: lowest((d) => d.delaiJours),
    },
    offreFerme: false,
    avertissements: [],
  };
}
