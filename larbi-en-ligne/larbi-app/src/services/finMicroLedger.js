// R63 (2026-12-27): the micro-importer's purchases, lots, sales and third parties
// (FINCLUDIA_PRO_Micro_importation_Correctifs, sheets Lots, Factures, Écritures and Bilan).
// Pure calculations, no database: the services feed them, the unit test replays the client's
// trip V01. Amounts are in the unit they are given in (centimes in the engine, DA in the test).

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * MI-15 « Répartir les frais communs documentés selon une clé enregistrée ; reliquat d'arrondi une fois ».
 * Shares an amount between lots in proportion to a key (by default the purchase value). Each share is
 * rounded to the unit given (1 by default: whole centimes) and the last lot absorbs the rounding remainder,
 * so the shares always add up to the amount. A key that adds up to zero cannot share anything.
 */
export function allocateByKey(amount, weights, { unit = 1 } = {}) {
  if (!Array.isArray(weights) || weights.length === 0) return { ok: false, reason: 'noLots', shares: [] };
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) return { ok: false, reason: 'invalidKey', shares: [] };
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return { ok: false, reason: 'keyIsZero', shares: [] };
  const shares = weights.map((w) => Math.round((amount * w) / total / unit) * unit);
  const given = shares.slice(0, -1).reduce((s, v) => s + v, 0);
  shares[shares.length - 1] = amount - given;
  return { ok: true, shares, poids: weights.map((w) => w / total) };
}

/**
 * MI-15: the landed cost of a lot = purchase + duties + its share of common costs + its own direct costs.
 * Period costs (indirect, IFU for the price simulation) never enter it.
 */
export function lotLandedCost({ units, purchase, duties = 0, common = 0, direct = 0 }) {
  const total = purchase + duties + common + direct;
  return { total, unitaire: units > 0 ? total / units : null };
}

/**
 * MI-16 « prix conseillé = coût complet ÷ (1 − taux de marque) ». The markup rate is a share of the selling
 * price, from 0 % to strictly less than 100 %. The margin of a given price is said in DA and as a rate on
 * the selling price, and a negative margin is flagged.
 */
export function suggestedPrice(fullCost, markupRate) {
  if (!Number.isFinite(fullCost) || fullCost < 0) return { ok: false, reason: 'costRequired' };
  if (!Number.isFinite(markupRate) || markupRate < 0 || markupRate >= 1) return { ok: false, reason: 'markupOutOfRange' };
  return { ok: true, prix: fullCost / (1 - markupRate) };
}
export function marginOf(price, unitCost) {
  const marge = price - unitCost;
  return { marge, tauxDeMarque: price > 0 ? marge / price : null, base: 'prix de vente', negative: marge < 0 };
}

/**
 * MI-20 « séparer état du règlement, date d'exigibilité et retard ». The settlement state, whether the invoice
 * is due at the control date, and how late it is are three separate readings. A zero balance wins over the
 * delay: a settled invoice is never late.
 */
export function invoiceTracking({ net, settled, dueAt, controlAt }) {
  const reste = net - settled;
  const reglement = net <= 0 ? 'sans_objet' : reste <= 0 ? (reste < 0 ? 'credit_tiers' : 'soldee') : settled > 0 ? 'partiel' : 'non_reglee';
  const due = dueAt ? new Date(dueAt) : null;
  const control = new Date(controlAt);
  const day = 86_400_000;
  const late = due && reste > 0 && control > due ? Math.floor((Date.UTC(control.getUTCFullYear(), control.getUTCMonth(), control.getUTCDate()) - Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate())) / day) : 0;
  const exigibilite = reste <= 0 ? 'sans_solde' : late > 0 ? 'echue_impayee' : due && control >= due ? 'exigible' : 'a_echoir';
  return {
    reglement,
    exigibilite,
    joursRetard: late,
    resteDu: Math.max(0, reste),
    creditTiers: Math.max(0, -reste),
    // « Solde divisé par montant net. Un avoir total rend le taux sans objet. »
    partRestante: net > 0 ? Math.max(0, reste) / net : null,
  };
}

/**
 * MI-26 (sheet Bilan): the trip's sales and result. Net sales are delivered sales less credit notes; the
 * cost of sales counts only the units sold; losses and period costs come off the margin once; the customs
 * IFU is kept apart and deducted once. Unsold purchases are never deducted from the turnover.
 */
export function tripResult({ lots, indirect = 0, ifu = 0 }) {
  const rows = lots.map((lot) => {
    const cost = lotLandedCost(lot);
    const soldNet = lot.delivered - (lot.returned ?? 0);
    const finalUnits = lot.units - soldNet - (lot.lost ?? 0);
    const sales = lot.grossSales - (lot.credited ?? 0);
    return {
      coutRendu: cost.total,
      coutUnitaire: cost.unitaire,
      venduesNettes: soldNet,
      stockFinalUnites: finalUnits,
      stockFinal: finalUnits * cost.unitaire,
      coutVendu: soldNet * cost.unitaire,
      perte: (lot.lost ?? 0) * cost.unitaire,
      ventesNettes: sales,
      marge: sales - soldNet * cost.unitaire,
      // « Ne pas exploiter le bilan si un lot est incohérent »: landed cost = sold + lost + left.
      coherent: Math.abs(cost.total - (soldNet + (lot.lost ?? 0) + finalUnits) * cost.unitaire) < 0.005 && finalUnits >= 0,
    };
  });
  const sum = (key) => round2(rows.reduce((s, r) => s + r[key], 0));
  const marge = sum('marge');
  const pertes = sum('perte');
  return {
    lots: rows,
    ventesNettes: sum('ventesNettes'),
    coutVendu: sum('coutVendu'),
    marge,
    pertes,
    fraisIndirects: indirect,
    ifu,
    resultat: round2(marge - pertes - indirect - ifu),
    stockFinal: sum('stockFinal'),
    coherent: rows.every((r) => r.coherent),
  };
}

/**
 * Sheet Bilan: the trip's cash flow, and the same flow rebuilt from the result. Their difference is the
 * reconciliation gap, zero when every piece is in.
 */
export function tripCash({ received, supplierPaid, customsPaid, otherPaid, result, finalStock, receivables, customerCredits = 0, payables = 0, supplierAdvances = 0, landedOfAll, costOfSold, losses }) {
  const flux = round2(received - supplierPaid - customsPaid - otherPaid);
  // The result counts the IFU and the period costs once; the cash paid them too. What differs is what is still
  // in stock, still owed by the customers, and the duties already inside the landed cost (paid, not yet sold).
  const reconstitue = round2(result - finalStock - receivables + customerCredits + payables - supplierAdvances);
  return {
    flux,
    reconstitue,
    ecartRapprochement: round2(flux - reconstitue),
    ecartValorisation: landedOfAll === undefined ? null : round2(landedOfAll - costOfSold - losses - finalStock),
  };
}
