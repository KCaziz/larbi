/**
 * test.txt CMP-055 (2026-12-22) — « Stocks centralisés » (tab 15_COMPARATEURS, ERP03; inputs: niveau de stock, délai,
 * fournisseurs; outputs: coût, rupture, approvisionnement; rules « même horizon / devise », « frais et risques
 * détaillés », « ne constitue pas une offre ferme »).
 *
 * Each scenario is one way of holding the same stock — one central warehouse, one stock per site, a supplier-held
 * stock… — described by what the person knows: the stock held, the yearly demand, the lead time, the number of
 * suppliers and the costs. Nothing is invented: a missing figure stays `null` and a scenario is only ranked on the
 * criteria it can be computed on. A comparison stores nothing and advises nothing.
 *
 * Amounts in centimes. Quantities are units; the lead time is in days.
 *   valeurStock         = niveauStock × coût unitaire
 *   coutPossession      = valeurStock × taux de possession annuel (a fraction: 0.2 = 20 %)
 *   commandes par an    = demande annuelle ÷ quantité par commande
 *   coutReappro         = commandes par an × (coût d'une commande + transport par commande)
 *   couverture (jours)  = niveauStock ÷ (demande annuelle ÷ 365)
 *   besoin du délai     = demande annuelle ÷ 365 × délai ; stock de sécurité = niveauStock − besoin du délai
 *   rupture probable    = stock de sécurité < 0 (the stock does not last the lead time) ; manque = −stock de sécurité
 *   coût total annuel   = possession + réapprovisionnement + coûts fixes annuels du lieu
 * Per site: the same figures are multiplied by the number of sites, each holding its own level.
 */

const n = (value) => (value === null || value === undefined || value === '' || Number.isNaN(Number(value)) ? null : Number(value));
const positive = (value) => value !== null && value > 0;
const round = (value) => (value === null ? null : Math.round(value));
const round1 = (value) => (value === null ? null : Math.round(value * 10) / 10);

export const LAYOUT_RISKS = {
  central: ['oneSiteDownStopsAll', 'longerDeliveryToSites', 'poolingLowersTotalStock'],
  perSite: ['stockTiedUpInEachSite', 'imbalanceBetweenSites', 'moreCountsAndWriteOffs'],
  supplierHeld: ['dependenceOnTheSupplier', 'availabilityRestsOnTheContract', 'priceFollowsTheSupplier'],
  other: ['followUpToDefine'],
};

/**
 * @param {object} input  currency, annualDemand (units), scenarios: [{ label, layout, sites?, stockLevel, unitCost, holdingRate?,
 *   leadTimeDays, suppliers?, orderQuantity?, orderCost?, transportPerOrder?, fixedAnnualCost?, source?, sourceDate? }]
 *   `stockLevel` is the level held IN EACH site; `sites` is 1 for a central warehouse.
 */
export function compareStockLayouts(input) {
  const demand = n(input.annualDemand);
  if (!input.scenarios?.length || !positive(demand)) return { calculable: false, avertissements: ['demandAndScenariosRequired'], scenarios: [] };
  const daily = demand / 365;

  const scenarios = input.scenarios.map((s, index) => {
    const warnings = [];
    const sites = n(s.sites) ?? 1;
    const level = n(s.stockLevel);
    const unit = n(s.unitCost);
    const holding = n(s.holdingRate);
    const lead = n(s.leadTimeDays);
    const orderQty = n(s.orderQuantity);
    const orderCost = n(s.orderCost);
    const transport = n(s.transportPerOrder) ?? 0;
    const fixed = n(s.fixedAnnualCost) ?? 0;
    const suppliers = n(s.suppliers);

    const totalUnits = level === null ? null : level * sites;
    const valeurStock = totalUnits === null || !positive(unit) ? null : round(totalUnits * unit);
    const coutPossession = valeurStock === null || holding === null ? null : round(valeurStock * holding);
    if (valeurStock === null) warnings.push(level === null ? 'stockLevelMissing' : 'unitCostMissing');
    if (valeurStock !== null && holding === null) warnings.push('holdingRateMissing');

    const commandes = positive(orderQty) ? demand / orderQty : null;
    const coutReappro = commandes === null || orderCost === null ? null : round(commandes * (orderCost + transport));
    if (commandes === null) warnings.push('orderQuantityMissing');
    else if (orderCost === null) warnings.push('orderCostMissing');

    // What one site holds against its own share of the demand during the lead time.
    const siteDaily = daily / sites;
    const couvertureJours = level === null ? null : round1(level / siteDaily);
    let rupture = null;
    let manque = null;
    if (level !== null && lead !== null) {
      const needed = siteDaily * lead;
      manque = needed > level ? Math.ceil((needed - level) * sites) : 0;
      rupture = manque > 0;
    } else if (lead === null) warnings.push('leadTimeMissing');

    const coutTotal = coutPossession === null || coutReappro === null ? null : coutPossession + coutReappro + round(fixed);
    if (!(s.source ?? '').trim() || !s.sourceDate) warnings.push('sourceMissing');
    if (suppliers === null) warnings.push('suppliersMissing');
    const risks = [...(LAYOUT_RISKS[s.layout] ?? LAYOUT_RISKS.other)];
    if (suppliers === 1) risks.push('singleSupplier');

    return {
      index,
      label: s.label,
      layout: s.layout,
      sites,
      valeurStock,
      coutPossession,
      coutReappro,
      coutFixe: round(fixed),
      coutTotal,
      couvertureJours,
      delaiJours: lead,
      rupture,
      manque,
      fournisseurs: suppliers,
      source: s.source ?? null,
      sourceDate: s.sourceDate ?? null,
      risques: risks,
      avertissements: warnings,
    };
  });

  const best = (key, lowest = true) => {
    const rows = scenarios.filter((r) => r[key] !== null && r[key] !== undefined);
    if (rows.length < 2) return null;
    const values = rows.map((r) => r[key]);
    // Equal on this criterion: nothing to name.
    if (Math.min(...values) === Math.max(...values)) return null;
    const value = lowest ? Math.min(...values) : Math.max(...values);
    return rows.find((r) => r[key] === value).index;
  };
  return {
    calculable: true,
    horizon: 'annuel',
    demandeAnnuelle: demand,
    scenarios,
    // Named, never recommended: the lowest total cost, the longest cover, the fewest shortages.
    meilleurs: { coutTotal: best('coutTotal'), couverture: best('couvertureJours', false), manque: best('manque') },
    avertissements: ['noFirmOffer'],
  };
}
