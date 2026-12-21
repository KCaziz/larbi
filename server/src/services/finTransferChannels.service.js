/**
 * test.txt D4 (2026-12-21) — CMP-089 « Canaux de transfert documentés » (diaspora; « Référentiel unique Professionnels,
 * Commerce, Diaspora », tab 15_COMPARATEURS) and RGL-0153 « Simulation transfert »: currencies, fees, DATED rates,
 * delays, published restrictions → the THEORETICAL net amount received and the fees. Rule of the sheet: the same
 * amount, date and recipient for every channel. « FINCLUDIA ne transfère pas de fonds » — nothing is sent, booked or
 * stored; and no fee, rate or ceiling is ever assumed: each channel is a quote the person documents (its source and
 * date), and a channel without a dated, sourced rate keeps its net amount « not computed » instead of a guess.
 *
 * Amounts: centimes of the sending currency (`amount`, fees, ceiling) and of the receiving currency (the net received).
 * A rate is units of the receiving currency for one unit of the sending one.
 */

export const MAX_RATE_AGE_DAYS = 7;
const DAY = 86400000;

const n = (value) => (value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value));
const positive = (value) => value !== null && value > 0;
const round = (value) => (value === null ? null : Math.round(value));
const day = (value) => (value ? new Date(`${String(value).slice(0, 10)}T00:00:00Z`) : null);

/**
 * @param {object} input  amount, sendCurrency, receiveCurrency, transferDate (the day), referenceRate? (mid-market, dated),
 *                        channels: [{ label, kind, feeFixed?, feeRate?, rate, rateDate, rateSource, delayDays?, maxAmount?,
 *                        restrictions?, source? }]
 */
export function compareTransfers(input) {
  const amount = n(input.amount);
  const transferDay = day(input.transferDate);
  if (!positive(amount) || !transferDay || !input.channels?.length) return { calculable: false, avertissements: ['amountDateAndChannelsRequired'], canaux: [] };
  const reference = n(input.referenceRate);

  const channels = input.channels.map((channel, index) => {
    const warnings = [];
    const feeFixed = n(channel.feeFixed) ?? 0;
    const feeRate = n(channel.feeRate) ?? 0;
    const fees = feeFixed + amount * feeRate;
    const rate = n(channel.rate);
    const rateDay = day(channel.rateDate);
    const source = (channel.rateSource ?? '').trim();
    const ceiling = n(channel.maxAmount);

    if (n(channel.feeFixed) === null && n(channel.feeRate) === null) warnings.push('feesNotGiven');
    // « taux datés »: the net amount rests on a dated and sourced rate only.
    let net = null;
    let age = null;
    if (!positive(rate)) warnings.push('rateMissing');
    else if (!rateDay) warnings.push('rateNotDated');
    else if (!source) warnings.push('rateNotSourced');
    else {
      age = Math.round((transferDay - rateDay) / DAY);
      if (age < 0) warnings.push('rateAfterTransfer');
      else {
        if (age > MAX_RATE_AGE_DAYS) warnings.push('rateStale');
        net = round((amount - fees) * rate);
      }
    }
    if (net !== null && amount - fees <= 0) {
      net = null;
      warnings.push('feesExceedAmount');
    }
    const aboveCeiling = ceiling !== null && amount > ceiling;
    if (aboveCeiling) warnings.push('aboveCeiling');
    if (!(channel.restrictions ?? '').trim() && ceiling === null) warnings.push('restrictionsNotGiven');

    // What the channel costs against the reference rate: fees plus the gap of the rate, as a share of the amount.
    const referenceValue = positive(reference) ? amount * reference : null;
    const costShare = net !== null && referenceValue !== null ? Math.round((1 - net / referenceValue) * 10000) / 10000 : null;
    return {
      indice: index,
      libelle: channel.label,
      nature: channel.kind,
      frais: { fixes: round(feeFixed), proportionnels: round(amount * feeRate), total: round(fees), part: Math.round((fees / amount) * 10000) / 10000 },
      taux: positive(rate) ? { valeur: rate, date: channel.rateDate ?? null, source: source || null, ageJours: age } : null,
      netRecuTheorique: net,
      coutTotalPart: costShare,
      delaiJours: n(channel.delayDays),
      plafond: ceiling === null ? null : round(ceiling),
      auDessusDuPlafond: aboveCeiling,
      restrictions: (channel.restrictions ?? '').trim() || null,
      source: (channel.source ?? '').trim() || null,
      avertissements: warnings,
    };
  });

  // The best of each criterion among the channels where it can be computed; a channel over its ceiling is not ranked.
  const usable = channels.filter((c) => !c.auDessusDuPlafond);
  const bestOf = (pick, direction) => {
    const rows = usable.filter((c) => pick(c) !== null);
    if (rows.length === 0) return null;
    const target = direction === 'max' ? Math.max(...rows.map(pick)) : Math.min(...rows.map(pick));
    return rows.filter((c) => pick(c) === target).map((c) => c.indice);
  };
  const warnings = [];
  if (positive(reference) && !input.referenceRateDate) warnings.push('referenceRateNotDated');
  return {
    calculable: true,
    montant: round(amount),
    devises: { envoi: input.sendCurrency, reception: input.receiveCurrency },
    date: input.transferDate,
    tauxReference: positive(reference) ? { valeur: reference, date: input.referenceRateDate ?? null } : null,
    canaux: channels,
    meilleurs: {
      netRecu: bestOf((c) => c.netRecuTheorique, 'max'),
      frais: bestOf((c) => c.frais.total, 'min'),
      delai: bestOf((c) => c.delaiJours, 'min'),
    },
    avertissements: warnings,
    // CMP-089 / RGL-0153: « FINCLUDIA ne transfère pas de fonds » — « aucun mouvement bancaire ou transfert effectué ».
    transfereDesFonds: false,
  };
}
