/**
 * test.txt E2 (2026-12-22) — the comparators of the annex « CMP » that had no trace.
 *
 *   compareOffers     one engine for the comparisons of OFFERS the person documents herself: payment / card solutions (CMP-013),
 *                     supplier or receivable financing (CMP-018), trainings (CMP-028), invoicing models (CMP-029), accounting
 *                     software and ERPs (CMP-032, CMP-045), approved crowdfunding advisers (CMP-036), brokers (CMP-037),
 *                     professional rates (CMP-047, CMP-064), subscription or unit price (CMP-066), acquisition channels
 *                     (CMP-065), logistic options of a trip (CMP-083).
 *   compareStockMethods  FIFO against the weighted average cost (CMUP) on the same movements (CMP-069).
 *
 * Nothing is invented: no price, rate or fee comes from the application. The cost over the horizon is the arithmetic of what
 * the person typed; an offer with no dated source is not ranked; nothing is stored; no advice, no ranking « best for you ».
 */
import { HttpError } from '../utils/httpError.js';

export const OFFER_KINDS = ['payment', 'financing', 'training', 'invoicing', 'software', 'erp', 'crowdfunding', 'brokers', 'rates', 'pricing', 'acquisition', 'logistics'];
const STALE_DAYS = 90;
const DAY = 86_400_000;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** What to check for each family of offers (keys of the texts) — hints, never values. */
const CHECKS = {
  payment: ['fees', 'settlementDelay', 'termination'],
  financing: ['recourse', 'guarantee', 'advanceRate'],
  training: ['accreditation', 'duration', 'certificate'],
  invoicing: ['compatibility', 'export', 'support'],
  software: ['localCompliance', 'export', 'support'],
  erp: ['modules', 'localCompliance', 'support'],
  crowdfunding: ['approval', 'fees', 'campaignDuration'],
  brokers: ['approval', 'fees', 'domain'],
  rates: ['scope', 'revision', 'expenses'],
  pricing: ['commitment', 'overage', 'termination'],
  acquisition: ['volume', 'conversion', 'attribution'],
  logistics: ['transitTime', 'insurance', 'customs'],
};

/**
 * MES-0605 (R60-59): the constraints the person sets for herself — the most she can pay a month, at set-up, and the longest
 * commitment she accepts. Each offer is checked against each one: met, not met, or « not checkable » when the offer does not
 * say the value (never assumed to fit). Compatible = every constraint set is met; no constraint set: nothing is said.
 */
export const CONSTRAINT_KEYS = ['maxPerMonth', 'maxSetup', 'maxCommitmentMonths'];
export function offerCompatibility(offer, constraints = {}) {
  const set = CONSTRAINT_KEYS.filter((key) => num(constraints[key]) !== null);
  if (set.length === 0) return null;
  const value = { maxPerMonth: offer.cout.parMois, maxSetup: offer.cout.setup, maxCommitmentMonths: offer.engagementMois };
  const checks = set.map((key) => {
    const v = value[key];
    return { cle: key, limite: constraints[key], valeur: v, etat: v === null || v === undefined ? 'nonVerifiable' : v <= constraints[key] ? 'respectee' : 'depassee' };
  });
  const etat = checks.some((c) => c.etat === 'depassee') ? 'incompatible' : checks.some((c) => c.etat === 'nonVerifiable') ? 'nonVerifiable' : 'compatible';
  return { etat, controles: checks };
}

export function compareOffers(input, now = new Date()) {
  const horizon = input.horizonMonths;
  const offers = input.offers.map((o, index) => {
    const warnings = [];
    const setup = num(o.setupCost) ?? 0;
    const recurring = num(o.monthlyCost);
    const hasUnit = num(o.unitCost) !== null;
    const hasRate = num(o.commissionRate) !== null;
    if (hasUnit && num(input.units) === null) warnings.push('unitsMissing');
    if (hasRate && num(input.volumeAmount) === null) warnings.push('volumeMissing');
    const parts = {
      setup,
      recurring: recurring === null ? 0 : Math.round(recurring * horizon),
      units: hasUnit && num(input.units) !== null ? Math.round(o.unitCost * input.units) : 0,
      commission: hasRate && num(input.volumeAmount) !== null ? Math.round(o.commissionRate * input.volumeAmount) : 0,
    };
    const computable = !(hasUnit && num(input.units) === null) && !(hasRate && num(input.volumeAmount) === null);
    const total = computable ? parts.setup + parts.recurring + parts.units + parts.commission : null;
    let sourceAge = null;
    if (o.sourceDate) {
      sourceAge = Math.floor((now.getTime() - new Date(`${o.sourceDate}T00:00:00.000Z`).getTime()) / DAY);
      if (sourceAge < 0) warnings.push('sourceInFuture');
      else if (sourceAge > STALE_DAYS) warnings.push('sourceOld');
    }
    const sourced = Boolean(o.source) && Boolean(o.sourceDate) && sourceAge !== null && sourceAge >= 0;
    if (!sourced) warnings.push('unsourced');
    if (num(o.commitmentMonths) !== null && o.commitmentMonths > horizon) warnings.push('commitmentBeyondHorizon');
    if (total === null) warnings.push('notComputed');
    return {
      index,
      libelle: o.label,
      source: o.source ?? null,
      dateSource: o.sourceDate ?? null,
      ageSourceJours: sourceAge,
      engagementMois: num(o.commitmentMonths),
      cout: { ...parts, total, parMois: total === null ? null : Math.round(total / horizon) },
      classable: sourced && total !== null,
      avertissements: warnings,
    };
  });
  for (const o of offers) o.compatibilite = offerCompatibility(o, input.constraints ?? {});
  const rankable = offers.filter((o) => o.classable);
  const lowest = (pick) => {
    const values = rankable.map(pick).filter((v) => v !== null);
    if (values.length < 2) return [];
    const min = Math.min(...values);
    return rankable.filter((o) => pick(o) === min).map((o) => o.index);
  };
  return {
    famille: input.kind,
    devise: input.currency,
    horizonMois: horizon,
    offres: offers,
    // Neutral readings only: the lowest cost over the horizon, the lowest set-up, the shortest commitment.
    meilleurs: {
      total: lowest((o) => o.cout.total),
      setup: lowest((o) => o.cout.setup),
      engagement: lowest((o) => o.engagementMois),
    },
    aVerifier: CHECKS[input.kind],
    // MES-0605: the offers that meet every constraint set (none set: null).
    compatibles: offers.some((o) => o.compatibilite) ? offers.filter((o) => o.compatibilite?.etat === 'compatible').map((o) => o.index) : null,
    avertissement: 'notAnOffer',
  };
}

const fixed = (v) => Math.round(v * 1000) / 1000;

/** FIFO and the weighted average cost (CMUP, over the opening stock and every entry) on the same movements. */
export function compareStockMethods(input) {
  const opening = { qty: input.openingQty ?? 0, cost: input.openingUnitCost ?? 0 };
  const entries = input.movements.filter((m) => m.type === 'in');
  const exits = input.movements.filter((m) => m.type === 'out');
  const totalIn = opening.qty + entries.reduce((s, m) => s + m.quantity, 0);
  const totalOut = exits.reduce((s, m) => s + m.quantity, 0);
  if (totalOut > totalIn + 1e-9) throw new HttpError(422, 'More goods leave than the stock holds', { reason: 'insufficientStock' });

  // FIFO: the oldest layers leave first. The movements are taken in the order they are given.
  const layers = opening.qty > 0 ? [{ qty: opening.qty, cost: opening.cost }] : [];
  let fifoCogs = 0;
  for (const m of input.movements) {
    if (m.type === 'in') {
      layers.push({ qty: m.quantity, cost: m.unitCost });
      continue;
    }
    let need = m.quantity;
    while (need > 1e-9) {
      const layer = layers[0];
      if (!layer) throw new HttpError(422, 'More goods leave than the stock holds', { reason: 'insufficientStock' });
      const take = Math.min(layer.qty, need);
      fifoCogs += take * layer.cost;
      layer.qty -= take;
      need -= take;
      if (layer.qty <= 1e-9) layers.shift();
    }
  }
  const fifoClosingQty = layers.reduce((s, l) => s + l.qty, 0);
  const fifoClosing = layers.reduce((s, l) => s + l.qty * l.cost, 0);

  // CMUP: one average over the opening stock and all the entries, applied to every exit.
  const inValue = opening.qty * opening.cost + entries.reduce((s, m) => s + m.quantity * m.unitCost, 0);
  const average = totalIn > 0 ? inValue / totalIn : null;
  const cmupCogs = average === null ? null : totalOut * average;
  const cmupClosingQty = totalIn - totalOut;
  const cmupClosing = average === null ? null : cmupClosingQty * average;

  const fifo = { coutVentes: Math.round(fifoCogs), stockFinalQuantite: fixed(fifoClosingQty), stockFinalValeur: Math.round(fifoClosing) };
  const cmup = {
    coutUnitaireMoyen: average === null ? null : fixed(average),
    coutVentes: cmupCogs === null ? null : Math.round(cmupCogs),
    stockFinalQuantite: fixed(cmupClosingQty),
    stockFinalValeur: cmupClosing === null ? null : Math.round(cmupClosing),
  };
  return {
    devise: input.currency,
    quantiteEntree: fixed(totalIn),
    quantiteSortie: fixed(totalOut),
    fifo,
    cmup,
    // The two methods always give the same total (cost of sales + closing stock); only the split moves.
    ecart: cmup.coutVentes === null ? null : { coutVentes: cmup.coutVentes - fifo.coutVentes, stockFinal: cmup.stockFinalValeur - fifo.stockFinalValeur },
    avertissement: 'sameMethodEveryYear',
  };
}
