/**
 * test.txt GP11-F004, GP12-F002, F004, F007 and F008 (2026-12-23) — the steps of an import or export project the trade file
 * did not hold yet. Each reads only what was entered: an unknown stays unknown, a draft contract is never a sale, a service
 * gets no transport checklist, a cost is counted once, and closing the contract never clears a receivable or a repatriation.
 */
const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const r2 = (x) => Math.round(x * 100) / 100;

/** GP11-F004: transport and customs for goods; for a service, the proof the service was rendered, never a fictitious transport. */
export function transportState(file) {
  const t = file?.transport ?? {};
  if (file?.qualification?.tradeType === 'services') return { mode: 'service', statut: known(t.serviceProof) ? 'preuve' : 'a_prouver' };
  const manquants = ['carrier', 'documents', 'declarationRef'].filter((k) => !known(t[k]));
  const recu = known(t.receivedAt) && known(t.receptionProof);
  return { mode: 'biens', statut: recu ? 'recu' : 'en_cours', manquants, droits: num(t.duties), anomalies: known(t.anomalies) ? t.anomalies : null };
}

/** GP12-F002: the offer in a foreign currency. Not signed, it is a draft: no real export revenue, no receivable. */
export function contractState(file) {
  const c = file?.contract ?? {};
  const services = file?.qualification?.tradeType === 'services';
  const required = ['client', 'quantity', 'unitPrice', 'currency', 'dueDate', 'paymentTerms', ...(services ? [] : ['incoterm'])];
  const manquants = required.filter((k) => !known(c[k]));
  const signe = known(c.signedAt) && known(c.contractRef);
  const q = num(c.quantity);
  const p = num(c.unitPrice);
  return { statut: signe ? 'signe' : 'brouillon', manquants, montantPrevu: q !== null && p !== null ? q * p : null, devise: known(c.currency) ? c.currency : null, venteReelle: signe };
}

/** GP12-F004: the delivery, distinct from the payment. The rate is delivered over planned; the target is 100 %. */
export function deliveryState(file) {
  const d = file?.delivery ?? {};
  const planned = num(d.plannedQty);
  const delivered = num(d.deliveredQty);
  const taux = planned && planned > 0 && delivered !== null ? delivered / planned : null;
  return { prevu: planned, livre: delivered, taux: taux === null ? null : Math.round(taux * 10000) / 10000, objectifAtteint: taux === null ? null : taux >= 1, preuve: known(d.receptionProof) ? d.receptionProof : null };
}

/** GP12-F007: the export margin. Each cost line is counted once; the exchange gap is shown apart, never mixed into the costs. */
export function exportMargin(file) {
  const p = file?.performance ?? {};
  const revenue = num(p.netRevenue);
  const lines = ['transport', 'insurance', 'fees', 'otherCosts'].map((k) => num(p[k]));
  if (revenue === null || lines.every((x) => x === null)) return { marge: null, taux: null, couts: null, ecartPrevu: null, ecartChange: num(p.fxGap) };
  const costs = lines.reduce((s, x) => s + (x ?? 0), 0);
  const margin = revenue - costs;
  const planned = num(p.plannedMargin);
  return { couts: costs, marge: margin, taux: revenue === 0 ? null : Math.round((margin / revenue) * 10000) / 10000, ecartPrevu: planned === null ? null : margin - planned, ecartChange: num(p.fxGap) };
}

/**
 * GP12-F008: the closing review. A receivable still open, a repatriation not done or a delivery not complete stay followed
 * after the contract is closed: they are listed, never cleared by the closing.
 */
export function closingState({ contract, delivery, receivable, repatriation }) {
  const suivis = [];
  if (receivable && receivable.open > 0) suivis.push({ cle: 'creanceOuverte', reste: receivable.open, part: receivable.invoiced > 0 ? Math.round((receivable.open / receivable.invoiced) * 10000) / 10000 : null });
  if (repatriation && !['rapatrie', 'non_ouvert'].includes(repatriation.statut)) suivis.push({ cle: 'rapatriementOuvert', statut: repatriation.statut });
  if (delivery && delivery.objectifAtteint === false) suivis.push({ cle: 'livraisonIncomplete', taux: delivery.taux });
  if (contract && contract.statut !== 'signe') suivis.push({ cle: 'contratNonSigne' });
  return { bilan: { contrat: contract?.statut ?? null, livraison: delivery?.taux ?? null, creance: receivable ?? null, rapatriement: repatriation?.statut ?? null }, suivis, soldeSuivi: suivis.length > 0 };
}
