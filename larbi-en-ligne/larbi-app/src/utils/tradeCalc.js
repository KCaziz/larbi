/**
 * plan.txt, lot L0 (2026-12-24): the computations of the international-trade file, sheet « Calculs tests » (CAL-001 to
 * CAL-061) of the cahier « Paiements, Garanties et Commerce International ». Pure functions: no rate is read here — the
 * caller passes the rule in force (or a simulation, plan D3) and its date. A ratio with nothing to divide by is null
 * (« n.a. »), never a plausible figure; a state is a word, never a decision of the bank.
 */
const round2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
const round6 = (x) => Math.round(x * 1e6) / 1e6;
const sum = (values) => round2(values.reduce((acc, v) => acc + (Number(v) || 0), 0));
/** CAL-059 to CAL-061, CAL-014, CAL-026: a share, or null when the base is nil (« n.a. »). */
export const ratio = (part, base) => (Number(base) > 0 ? round6(part / base) : null);
/** CAL-031, CAL-043, CAL-044, CAL-048: the days past a limit (0 when within). */
export const lateDays = (elapsed, allowed) => Math.max(0, elapsed - allowed);

// ── TDB: the bank domiciliation tax ────────────────────────────────────────────────────────────────────────────────────
/** CAL-001: an amount in a currency, at the dated fiscal rate (DA per unit). */
export const toDa = (amount, fiscalRate) => round2(amount * fiscalRate);
/** CAL-002 to CAL-007: the tax on its base, at the rule's rate, with its floor if any; nil on a documented exemption. */
export function domiciliationTax(baseDa, rate, { floorDa = 0, exempt = false } = {}) {
  if (exempt) return 0;
  return round2(Math.max(baseDa * rate, floorDa || 0));
}
/** CAL-008, CAL-009: what is left to pay (positive) or what was paid over (negative) — a difference, never a refund. */
export const taxGap = (computed, paid) => round2(computed - paid);

// ── RIS: the financial standing ────────────────────────────────────────────────────────────────────────────────────────
/** CAL-010: net assets against the capital (negative: a shortfall to review). */
export const netAssetsGap = (netAssets, capital) => round2(netAssets - capital);
/** CAL-011: what the own funds leave once the outstanding of all banks is taken. */
export const residualCapacity = (ownFunds, outstanding) => round2(ownFunds - outstanding);
/** CAL-012: the outstanding once the request is added. */
export const outstandingAfter = (outstanding, request) => round2(outstanding + request);
/** CAL-013: how far the request goes past the own funds (0 within). */
export const overCeiling = (ownFunds, outstanding, request) => round2(Math.max(0, outstanding + request - ownFunds));
/** CAL-014, CAL-015: the use of the own funds; null when they are nil. */
export const ownFundsUsage = (outstandingAfterRequest, ownFunds) => ratio(outstandingAfterRequest, ownFunds);

// ── TLI / TLS: the free transfers of an import ─────────────────────────────────────────────────────────────────────────
/** CAL-016: the confirmed transfers. */
export const totalTransferred = (...confirmed) => sum(confirmed);
/** CAL-017: what is still due on an invoice once the confirmed payments are taken (never the order pending). */
export const remainingDue = (invoice, ...paid) => round2(invoice - sum(paid));
/** CAL-018: what was paid over the invoice — an incident, never hidden by a capped balance. */
export const overpayment = (invoice, confirmed) => round2(Math.max(0, confirmed - invoice));
/** CAL-019: what is due once a transfer came back (the return belongs to its original transfer). */
export const dueAfterReturn = (invoice, debited, returned) => round2(invoice - (debited - returned));
/** CAL-020: the landed cost — net purchase and the direct costs not already in the Incoterm, recoverable VAT excluded. */
export const landedCost = (netPurchase, transport, insurance, duties, nonRecoverableTaxes) => sum([netPurchase, transport, insurance, duties, nonRecoverableTaxes]);
/** CAL-021: the landed cost per unit received; null when nothing was received. */
export const unitCost = (cost, quantity) => (Number(quantity) > 0 ? round2(cost / quantity) : null);
/** CAL-022, CAL-036: the exchange difference between the booked and the settled rates (import: positive is a loss; export: positive is a gain). */
export const fxDifference = (amount, bookedRate, settledRate) => round2(amount * (settledRate - bookedRate));
/** CAL-023: a bank commission, variable plus fixed (its taxes apart). */
export const bankCommission = (amountDa, rate, fixed = 0) => round2(amountDa * rate + fixed);
/** CAL-024: the net to transfer on a service, once a justified withholding and deduction are taken. */
export const netTransferable = (gross, withholding, other = 0) => round2(gross - withholding - other);
/** CAL-025: what is left on a service invoice after the justified withholding and the supplier's debit. */
export const serviceBalance = (gross, withholding, paid) => round2(gross - withholding - paid);
/** CAL-026: the part of the service accepted. */
export const serviceDone = (accepted, total) => ratio(accepted, total);

// ── RBE / RSE: the repatriation of an export ───────────────────────────────────────────────────────────────────────────
/**
 * CAL-027 to CAL-030 (REG-12): the contractual term against the threshold — « within » up to it, « insured » past it up to
 * the ceiling with a prior insurance, « review » otherwise. The bank decides.
 */
export function repatriationTerm(days, threshold, ceiling, insured) {
  if (days <= threshold) return 'within';
  if (days <= ceiling && insured) return 'insured';
  return 'review';
}
/** CAL-032: the repatriation gap — due, less the credit in Algeria, the fees admitted and the credit note. */
export const repatriationGap = (due, credited, fees = 0, creditNote = 0) => round2(due - credited - fees - creditNote);
/** CAL-033: only the credit in Algeria counts; a payment received abroad is not repatriated. */
export const repatriated = (_receivedAbroad, creditedInAlgeria) => round2(creditedInAlgeria);
/** CAL-034: the net of a platform. */
export const platformNet = (gross, commission, fees) => round2(gross - commission - fees);
/** CAL-035: the gap no proof explains. */
export const unexplainedGap = (gross, netCredited, justifiedFees) => round2(gross - netCredited - justifiedFees);

// ── CDI / CDE: the documentary credit ─────────────────────────────────────────────────────────────────────────────────
/** CAL-037: the ceiling of a credit with its tolerance (none by default). */
export const lcCeiling = (amount, tolerance = 0) => round2(amount * (1 + tolerance));
/** CAL-038: what is left to draw. */
export const lcAvailable = (ceiling, drawn) => round2(ceiling - drawn);
/** CAL-039: the drawings past the ceiling (to block). */
export const lcOverrun = (ceiling, drawn) => round2(Math.max(0, drawn - ceiling));
/** CAL-040: the cover held in DA — neither a fee nor a payment to the supplier. */
export const coverMargin = (baseDa, rate) => round2(baseDa * rate);
/** CAL-041: the funds free once the cover and the other holds are taken. */
export const fundsAfterCover = (balance, margin, otherHolds = 0) => round2(balance - margin - otherHolds);
/** CAL-042: the last day of presentation, counted from the shipment, never past the expiry. */
export const presentationLimit = (shipmentDay, allowedDays, expiryDay) => Math.min(shipmentDay + allowedDays, expiryDay);

// ── RDI / RDE: the documentary collection ─────────────────────────────────────────────────────────────────────────────
/** CAL-045: what is left on an accepted bill — an acceptance is not a payment. */
export const billBalance = (accepted, paid) => round2(accepted - paid);
/** CAL-046: the documents under D/P are released on full payment; a part payment only when the instruction allows it. */
export function dpRelease(due, paid, partialAllowed) {
  if (paid >= due) return 'release';
  return partialAllowed ? 'partial' : 'blocked';
}
/** CAL-047: what is still owed on an accepted bill once the credit in Algeria and a credit note are taken. */
export const receivableLeft = (accepted, credited, creditNote = 0) => round2(accepted - credited - creditNote);

// ── GSE / GRE / GAP: the guarantees ───────────────────────────────────────────────────────────────────────────────────
/** CAL-049: the amount of a guarantee from the percentage in the contract. */
export const guaranteeAmount = (contractAmount, pct) => round2(contractAmount * pct);
/** CAL-050: what an advance-payment guarantee still covers. */
export const guaranteeResidual = (initial, reductions, paidCalls) => round2(initial - reductions - paidCalls);
/** CAL-051: a commission pro rata of the days, on the day base of the bank's contract. */
export const proRataCommission = (amount, annualRate, days, dayBase = 360) => round2((amount * annualRate * days) / dayBase);
/** CAL-052: the part of the local guarantee its counter-guarantee does not cover (the two are never added as exposure). */
export const coverageGap = (localAct, counterAct) => round2(localAct - counterAct);
/** CAL-053: the days the counter-guarantee runs past the local one (negative: to review with the bank). */
export const expiryMargin = (counterEnd, localEnd) => counterEnd - localEnd;
/** CAL-054: what may still be called. */
export const callable = (initial, reductions, paidCalls, reservedCalls) => round2(initial - reductions - paidCalls - reservedCalls);
/** CAL-055: how far a demand goes past what is callable (examined by the bank). */
export const callExcess = (demand, available) => round2(Math.max(0, demand - available));
/** CAL-056: a cover is released on the proof of extinction and the bank's confirmation, with no demand pending; the expiry alone never suffices. */
export function coverRelease(extinctionProof, pendingDemand, bankConfirmation) {
  if (pendingDemand) return 'keep';
  return extinctionProof && bankConfirmation ? 'release' : 'keep';
}

// ── APE: the clearance ────────────────────────────────────────────────────────────────────────────────────────────────
export const CLOSING_CONDITIONS = ['balanceJustified', 'piecesComplete', 'commitmentsFollowed', 'bankDecision', 'auditDone'];
/** CAL-057, CAL-058: a file is closable only when the five conditions hold; a full payment alone does not suffice. */
export function closingState(conditions) {
  const missing = CLOSING_CONDITIONS.filter((c) => !conditions[c]);
  return { state: missing.length === 0 ? 'closable' : 'to_regularise', missing };
}
