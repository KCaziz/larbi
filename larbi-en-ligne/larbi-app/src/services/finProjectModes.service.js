/**
 * test.txt D5 (2026-12-21) — CMP-088 « Projet Algérie : modes de réalisation » (diaspora; « Référentiel unique
 * Professionnels, Commerce, Diaspora », tab 15_COMPARATEURS): quotes, providers, budgets, guarantees, delays →
 * total cost, gap and expected progress; rules « hypothèses et devis vérifiables », « aucun conseil d'investissement
 * personnalisé ».
 *
 * Each scenario is one way of carrying out the same project — the person names it (works lot by lot, turnkey,
 * delegated to a local provider…) and documents its quote. Nothing is assumed: a quote in another currency needs its
 * dated and sourced rate, a quote without a reference and a date is flagged unverifiable, and what is missing stays
 * `null`. A comparison stores nothing and advises nothing.
 *
 * Amounts in centimes of the project currency (the quote's own currency for `quoteAmount`).
 * Expected progress is the straight line over the announced duration — the hypothesis is shown, never hidden.
 */

const n = (value) => (value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value));
const round = (value) => (value === null ? null : Math.round(value));
const positive = (value) => value !== null && value > 0;
const day = (value) => (value ? new Date(`${String(value).slice(0, 10)}T00:00:00Z`) : null);

export const MODE_RISKS = {
  direct: ['coordinationOnYou', 'qualityControlOnYou', 'delaysAcrossLots'],
  turnkey: ['singleProviderDependence', 'lessVisibilityOnCosts', 'changeOrdersPricedByProvider'],
  delegated: ['trustInTheDelegate', 'remoteFollowUp', 'proofOfSpending'],
  other: ['followUpToDefine'],
};

const addMonths = (date, months) => {
  const d = new Date(date.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

/**
 * @param {object} input  currency, budget? (the reference budget), startDate, checkMonth? (progress asked at that month),
 *   scenarios: [{ label, mode, provider?, quoteAmount, quoteCurrency?, rate?, rateDate?, rateSource?, quoteRef?, quoteDate?,
 *   quoteValidUntil?, supervisionRate?, contingencyRate?, otherCosts?, durationMonths, advanceRate?, retentionRate?, guaranteeRate? }]
 */
export function compareProjectModes(input) {
  const start = day(input.startDate);
  const budget = n(input.budget);
  const checkMonth = n(input.checkMonth);
  if (!start || !input.scenarios?.length) return { calculable: false, avertissements: ['startAndScenariosRequired'], scenarios: [] };

  const scenarios = input.scenarios.map((s, index) => {
    const warnings = [];
    const quote = n(s.quoteAmount);
    const foreign = s.quoteCurrency && s.quoteCurrency !== input.currency;
    const rate = n(s.rate);
    // The quote in the currency of the project: a foreign quote rests on its dated and sourced rate, or it is not converted.
    let devis = null;
    if (!positive(quote)) warnings.push('quoteMissing');
    else if (!foreign) devis = quote;
    else if (!positive(rate)) warnings.push('rateMissing');
    else if (!s.rateDate) warnings.push('rateNotDated');
    else if (!(s.rateSource ?? '').trim()) warnings.push('rateNotSourced');
    else devis = quote * rate;

    // « Hypothèses et devis vérifiables »: a quote is checkable by its reference and its date.
    if (positive(quote) && (!(s.quoteRef ?? '').trim() || !s.quoteDate)) warnings.push('quoteUnverifiable');
    if (s.quoteValidUntil && day(s.quoteValidUntil) < start) warnings.push('quoteExpiredAtStart');
    if (!(s.provider ?? '').trim()) warnings.push('providerNotNamed');

    const supervision = devis === null ? null : devis * (n(s.supervisionRate) ?? 0);
    const contingency = devis === null ? null : devis * (n(s.contingencyRate) ?? 0);
    const other = n(s.otherCosts) ?? 0;
    const total = devis === null ? null : devis + supervision + contingency + other;

    const months = n(s.durationMonths);
    if (!positive(months)) warnings.push('durationMissing');
    const advanceRate = n(s.advanceRate) ?? 0;
    const retentionRate = n(s.retentionRate) ?? 0;
    const guaranteeRate = n(s.guaranteeRate) ?? 0;
    const advance = total === null ? null : total * advanceRate;
    const retentionTotal = total === null ? null : (total - advance) * retentionRate;
    const unguaranteed = advance === null ? null : advance * (1 - Math.min(1, guaranteeRate));
    if (advance > 0 && guaranteeRate < 1) warnings.push('advanceNotFullyGuaranteed');

    // Expected progress at the checkpoint: straight line over the announced duration.
    let progress = null;
    if (checkMonth !== null && positive(months)) {
      const share = Math.min(1, Math.max(0, checkMonth / months));
      const works = total === null ? null : (total - advance) * share;
      progress = {
        mois: checkMonth,
        part: Math.round(share * 10000) / 10000,
        paye: works === null ? null : round(advance + works * (1 - retentionRate)),
        retenue: works === null ? null : round(works * retentionRate),
        resteAPayer: works === null ? null : round(total - advance - works),
      };
    }
    return {
      indice: index,
      libelle: s.label,
      mode: s.mode,
      prestataire: (s.provider ?? '').trim() || null,
      cout: { devis: round(devis), supervision: round(supervision), aleas: round(contingency), autres: round(other), total: round(total) },
      ecartBudget: total !== null && budget !== null ? round(total - budget) : null,
      delai: { mois: months, finPrevue: positive(months) ? addMonths(start, months) : null },
      garanties: { avance: round(advance), retenueTotale: round(retentionTotal), avanceNonGarantie: round(unguaranteed), tauxGarantieAvance: guaranteeRate },
      avancement: progress,
      devisReference: { reference: (s.quoteRef ?? '').trim() || null, date: s.quoteDate ?? null, valable: s.quoteValidUntil ?? null },
      risques: MODE_RISKS[s.mode] ?? MODE_RISKS.other,
      avertissements: warnings,
    };
  });

  const lowest = (pick) => {
    const rows = scenarios.filter((x) => pick(x) !== null);
    if (rows.length === 0) return null;
    const best = Math.min(...rows.map(pick));
    return rows.filter((x) => pick(x) === best).map((x) => x.indice);
  };
  const cheapest = Math.min(...scenarios.map((x) => x.cout.total ?? Infinity));
  const withGap = scenarios.map((x) => ({ ...x, ecartMoinsCher: x.cout.total === null || !Number.isFinite(cheapest) ? null : x.cout.total - cheapest }));
  return {
    calculable: true,
    devise: input.currency,
    budget: budget === null ? null : round(budget),
    debut: input.startDate,
    scenarios: withGap,
    meilleurs: {
      coutTotal: lowest((x) => x.cout.total),
      delai: lowest((x) => x.delai.mois),
      exposition: lowest((x) => x.garanties.avanceNonGarantie),
    },
    avertissements: [],
    // CMP-088: « Aucun conseil d'investissement personnalisé ».
    conseil: false,
  };
}
