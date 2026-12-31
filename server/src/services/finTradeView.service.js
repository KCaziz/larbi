import { REQUIRED_PIECES } from '../constants/finTrade.js';
import { IFU_MICRO_IMPORT } from '../constants/finFiscalSocialRules.js';
import { computed } from './finance/contract.js';
import { creditNotesOf, isIssuedInvoice } from './finBusinessView.service.js';
import { stockLots } from './finBusinessPilot.service.js';

/**
 * Micro-import and international trade (P13-05, lot D, 2026-11-24), in PURE
 * functions: the landed cost, the margin of an operation, the completeness of
 * its file, an exchange-rate scenario.
 *
 * Two rules hold everywhere:
 * - no sum of currencies before conversion, and no conversion without a rate
 *   that is dated and sourced (DEC-015, CNV-10). A missing rate makes the
 *   total « not computable », never a guess;
 * - duties are what the customs notice says (DEC-014): declared as a cost,
 *   never computed from a tariff. Their absence is said, not filled with zero.
 */

// The minor units of a currency (DZD 2, JPY 0, KWD 3): amounts are stored in
// minor units of their own currency, so a conversion goes through units.
export function fractionDigits(currency) {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
  } catch {
    return 2;
  }
}

/**
 * Converts `amount` (minor units of `from`) into minor units of `to`, at
 * `rate` = how many `to` for one `from`. Same currency: unchanged. Another
 * currency without a rate: null.
 */
export function convert(amount, from, to, rate) {
  if (from === to) return amount;
  if (!rate || rate <= 0) return null;
  return Math.round((amount / 10 ** fractionDigits(from)) * rate * 10 ** fractionDigits(to));
}

/** The landed cost of an operation, line by line, in the organisation's currency. */
export function landedCost({ costs = [], base, netUnits = null }) {
  const lines = costs.map((cost) => ({ ...cost, converted: convert(cost.amount, cost.currency, base, cost.rate) }));
  const missingRates = lines.filter((line) => line.converted === null).length;
  const total = lines.length === 0 || missingRates > 0 ? null : lines.reduce((sum, line) => sum + line.converted, 0);
  const paid = lines.filter((line) => line.paidAt && line.converted !== null).reduce((sum, line) => sum + line.converted, 0);
  const byKind = {};
  for (const line of lines) if (line.converted !== null) byKind[line.kind] = (byKind[line.kind] ?? 0) + line.converted;
  return {
    lines,
    total,
    // CAL-0054: total / net units, strictly positive.
    unit: total !== null && netUnits !== null && netUnits > 0 ? Math.round(total / netUnits) : null,
    missingRates,
    dutiesDeclared: costs.some((cost) => cost.kind === 'duties'),
    // CNV-09: an engaged cost is not a payment.
    engaged: total,
    paid,
  };
}

/** The file: which expected documents are accepted, and whether it is ready. */
export function fileState(kind, pieces = []) {
  const required = REQUIRED_PIECES[kind] ?? [];
  const accepted = required.filter((key) => pieces.some((p) => p.kind === key && p.status === 'accepted'));
  return {
    required: required.length,
    accepted: accepted.length,
    ratio: required.length === 0 ? null : accepted.length / required.length,
    ready: required.length > 0 && accepted.length === required.length,
    missing: required.filter((key) => !accepted.includes(key)),
  };
}

/**
 * The view of one operation: landed cost, the lot it made, its sales, its
 * margin (CAL-0040: net sales − landed cost of the units sold), its file.
 */
export function operationView({ operation, costs = [], pieces = [], moves = [], documents = [], base, now = new Date() }) {
  // The lots this operation's reception made, with what was drawn from them.
  // Each movement once: a loss of the reception is both « of the operation »
  // and « drawn from its lot », and must not be counted twice.
  const unique = [...new Map(moves.map((m) => [m.id, m])).values()];
  const entries = unique.filter((m) => m.kind === 'in' && m.operationId === operation.id);
  const ids = new Set(entries.map((m) => m.id));
  const lots = stockLots([...entries, ...unique.filter((m) => m.kind !== 'in' && ids.has(m.lotId))]);
  const netUnits = lots.length > 0 ? lots.reduce((sum, lot) => sum + lot.net, 0) : null;
  const cost = landedCost({ costs, base, netUnits });
  // 31/12 (client, sheet Lots): the landed cost of a micro-import includes the customs duties. Without a duties line
  // they come from the official liquidation when typed, else from the legal 5 % (art. 143) — and the screen says which.
  const micro = operation.kind === 'micro_import' && base === 'DZD' ? microImportIfu(cost, now, operation) : null;
  if (micro && !cost.dutiesDeclared && micro.droits !== null && cost.total !== null) {
    cost.total += micro.droits;
    cost.engaged = cost.total;
    cost.unit = netUnits !== null && netUnits > 0 ? Math.round(cost.total / netUnits) : null;
  }

  const sales = documents.filter((d) => d.operationId === operation.id && d.kind === 'sale' && isIssuedInvoice(d) && d.currency === base);
  const revenue = sales.length === 0 ? null : sales.reduce((sum, d) => sum + d.amountExcl - creditNotesOf(d, documents).reduce((s, c) => s + c.amountExcl, 0), 0);
  const unitsSold = lots.reduce((sum, lot) => sum + lot.outs, 0);
  let costOfSold = null;
  if (lots.length > 0) costOfSold = cost.unit === null ? null : Math.round(unitsSold * cost.unit);
  else costOfSold = cost.total;
  const margin = revenue === null || costOfSold === null ? null : revenue - costOfSold;

  const file = fileState(operation.kind, pieces);
  const inputs = { devise: base, devise_operation: operation.currency, couts: costs.length, cours_manquants: cost.missingRates, droits_declares: cost.dutiesDeclared, ...(micro ? { source_droits: micro.sourceDroits } : {}) };
  return {
    // Without a duties line, the screen says « excluding duties » (DEC-014):
    // `droitsDeclares` below, never a zero slipped into the total.
    coutRendu: computed('E025', cost.total, { inputs, currency: base, now }),
    coutUnitaire: computed('E026', cost.unit, { inputs: { ...inputs, unites_nettes: netUnits }, currency: base, now }),
    marge: computed('E027', margin, { inputs: { ...inputs, ventes: sales.length, unites_vendues: unitsSold }, currency: base, now }),
    dossier: { ...file, completude: computed('E028', file.ratio, { inputs: { attendues: file.required, acceptees: file.accepted }, currency: base, now }) },
    lignes: cost.lines,
    engage: cost.engaged,
    paye: cost.paid,
    droitsDeclares: cost.dutiesDeclared,
    lots,
    ventes: revenue,
    ...(micro ? { ifuMicro: micro } : {}),
  };
}

/**
 * 2026-12-20: the IFU of a micro-import operation (FS-F16) — 0,5 % of (customs value + customs duties) × 1,30, paid at
 * clearance; never computed without the goods value converted. 31/12: the duties are those declared, else the official
 * liquidation, else the legal 5 % of the customs value — `sourceDroits` says which. The goods value of a
 * trip is compared with the 1,8 M DA allowed.
 */
export function microImportIfu(cost, now = new Date(), operation = null) {
  const by = {};
  for (const line of cost.lines) if (line.converted !== null) by[line.kind] = (by[line.kind] ?? 0) + line.converted;
  const goods = by.goods ?? null;
  const has = (v) => v !== null && v !== undefined;
  // 31/12: the official liquidation, when typed, wins over the estimate; the estimate uses the legal 5 % (art. 143).
  const estimatedValue = goods === null || cost.missingRates > 0 ? null : goods + (by.transport ?? 0) + (by.insurance ?? 0);
  const customsValue = has(operation?.customsValueOfficial) ? Math.round(operation.customsValueOfficial) : estimatedValue;
  let duties = null;
  let sourceDroits = null;
  if (cost.dutiesDeclared) [duties, sourceDroits] = [by.duties ?? 0, 'declares'];
  else if (has(operation?.dutiesOfficial)) [duties, sourceDroits] = [Math.round(operation.dutiesOfficial), 'liquidation'];
  else if (customsValue !== null) [duties, sourceDroits] = [Math.round(customsValue * IFU_MICRO_IMPORT.dutyRate), 'estimation'];
  const assiette = customsValue === null || duties === null ? null : Math.round((customsValue + duties) * (1 + IFU_MICRO_IMPORT.flatMargin));
  const warnings = [];
  if (goods !== null && goods > IFU_MICRO_IMPORT.goodsPerTrip) warnings.push('Marchandise au-delà de 1 800 000 DA par déplacement (micro-importation).');
  return {
    impot: computed('FS-F16', assiette === null ? null : Math.round(assiette * IFU_MICRO_IMPORT.rate), { inputs: { valeur_en_douane: customsValue, droits: duties, marge_forfaitaire: IFU_MICRO_IMPORT.flatMargin, assiette, taux: IFU_MICRO_IMPORT.rate }, currency: 'DZD', warnings, now }),
    droits: duties,
    sourceDroits,
    valeurEnDouane: customsValue,
    plafondDeplacement: IFU_MICRO_IMPORT.goodsPerTrip,
    depassePlafond: goods !== null && goods > IFU_MICRO_IMPORT.goodsPerTrip,
  };
}

/**
 * RGL-0134 (23/12): the cumulated limit of the micro-import, two trips a month. The trips of the organisation are its
 * micro-import operations that are not cancelled, counted by the month of their planned date. A trip with no planned
 * date is not counted and says so (« non daté »): its month is unknown, it is never assumed.
 */
export function microImportTrips(operations = []) {
  const trips = operations.filter((op) => op.kind === 'micro_import' && op.status !== 'cancelled');
  // MI-05 (26/12): a confirmed trip counts in the month chosen at its confirmation, with the rank it reserved; a trip
  // not confirmed yet counts in the month of its departure (or planned date) and says it is not confirmed.
  const monthOf = (op) => op.tripMonth ?? (op.tripDepartAt || op.plannedAt ? new Date(op.tripDepartAt ?? op.plannedAt).toISOString().slice(0, 7) : null);
  const byMonth = {};
  for (const op of trips) {
    const month = monthOf(op);
    if (month) (byMonth[month] ??= []).push(op);
  }
  const out = {};
  for (const op of trips) {
    const month = monthOf(op);
    const confirme = op.tripRank !== null && op.tripRank !== undefined;
    if (!month) {
      out[op.id] = { mois: null, rang: null, total: null, plafond: IFU_MICRO_IMPORT.tripsPerMonth, depasse: null, raison: 'nonDate', confirme };
      continue;
    }
    const at = (o) => new Date(o.tripDepartAt ?? o.plannedAt ?? o.createdAt);
    // The confirmed trips first, in their rank; then the others, by date.
    const list = byMonth[month].slice().sort((a, b) => (a.tripRank ?? 99) - (b.tripRank ?? 99) || at(a) - at(b) || new Date(a.createdAt) - new Date(b.createdAt));
    const rank = confirme ? op.tripRank : list.findIndex((o) => o.id === op.id) + 1;
    out[op.id] = { mois: month, rang: rank, total: list.length, plafond: IFU_MICRO_IMPORT.tripsPerMonth, depasse: list.length > IFU_MICRO_IMPORT.tripsPerMonth, raison: null, confirme };
  }
  return out;
}

/**
 * ECR-0365: the effect of a change of the rates on the landed cost, the unit
 * cost and the unit margin. Stressed rate = rate × (1 + variation). Nothing is
 * created or changed (CNV-12).
 */
export function fxScenario({ costs = [], base, variation, netUnits = null, unitPrice = null, unitSellingCost = 0, now = new Date() }) {
  const reference = landedCost({ costs, base, netUnits });
  const stressedCosts = costs.map((cost) => (cost.currency === base ? cost : { ...cost, rate: cost.rate ? cost.rate * (1 + variation) : null }));
  const stressed = landedCost({ costs: stressedCosts, base, netUnits });
  const delta = reference.total === null || stressed.total === null ? null : stressed.total - reference.total;
  const unitMargin = (unit) => (unit === null || unitPrice === null ? null : unitPrice - unit - (unitSellingCost ?? 0));
  const inputs = { devise: base, variation, cours_manquants: reference.missingRates };
  return {
    variation,
    reference: { total: reference.total, unitaire: reference.unit, margeUnitaire: unitMargin(reference.unit) },
    scenario: { total: stressed.total, unitaire: stressed.unit, margeUnitaire: unitMargin(stressed.unit) },
    effet: computed('E029', delta, { inputs, currency: base, now }),
  };
}
