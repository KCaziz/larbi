import { runFormula } from './finFormulas.js';

/**
 * R61-1 (2026-12-22) — the sales measures of the client's tab « Calculs d'écran » (MES) on the invoicing screens:
 * net turnover (CAL-0080), open receivables (CAL-0086), confirmed collections (CAL-0099), overdue unpaid rate
 * (CAL-0100), recovery rate of the invoices that fell due (CAL-0103) and days late (CAL-0266).
 *
 * A PURE function: it receives the issued sale invoices with their settlement (as `documentSettlement` gives it),
 * the credit notes and the payments, and computes through `runFormula` — the formula is written once, in
 * finFormulas.js. Rules (the client's, column « Gestion absent/erreur »):
 *   - a quote, a draft or a pro forma never counts (the caller only passes issued invoices);
 *   - a missing input gives `resultat: null` and a `raison`, never 0;
 *   - the turnover and the collections follow the period; a balance and a rate « à ce jour » do not (a balance does
 *     not depend on the period looked at);
 *   - a rate is a ratio (0.25 = 25 %), as every rate of the engine; an amount is in minor units of `currency`.
 */

const active = (row) => !row.archivedAt && !row.deletedAt;
const dayOf = (date) => new Date(date).toISOString().slice(0, 10);
const inPeriod = (date, from, to) => (!from || new Date(date) >= new Date(from)) && (!to || new Date(date) <= new Date(to));
const total = (rows, pick) => rows.reduce((sum, row) => sum + pick(row), 0);

// One answer, in the shape the figure cards read: formula id, unit (the currency for an amount, « ratio » for a rate),
// result, and the reason when there is none.
function measure(code, entrees, raison, currency, shown = entrees) {
  const run = runFormula(code, entrees);
  const value = typeof run.resultat === 'number' ? run.resultat : null;
  const unite = run.unite === 'montant' ? currency : run.unite === '%' ? 'ratio' : run.unite;
  return {
    formule_id: run.formule_id,
    nom: run.nom,
    unite,
    resultat: value === null ? null : run.unite === '%' ? Math.round(value * 10) / 1000 : run.unite === 'montant' ? Math.round(value) : value,
    raison: value === null ? raison : null,
    entrees: shown,
  };
}

/**
 * `rows`: [{ document, settlement }] of issued invoices (any kind: only sales in `currency` are kept).
 * `creditNotes`: documents (credit notes are picked by `relatedId`). `payments`: all payments of the organisation.
 */
export function salesMeasures({ rows = [], creditNotes = [], payments = [], currency, now = new Date(), from = null, to = null }) {
  const sales = rows.filter((row) => row.document.kind === 'sale' && row.document.currency === currency && active(row.document));
  const ids = new Set(sales.map((row) => row.document.id));
  const credits = creditNotes.filter((c) => c.docType === 'credit_note' && active(c) && ids.has(c.relatedId) && c.currency === currency);
  const creditIds = new Set(credits.map((c) => c.id));
  const today = dayOf(now);

  // CAL-0080 — invoices issued in the period, minus the credit notes issued in the period (each at its own date).
  const periodSales = sales.filter((row) => inPeriod(row.document.issuedAt, from, to));
  const periodCredits = credits.filter((c) => inPeriod(c.issuedAt, from, to));
  const activity = periodSales.length + periodCredits.length > 0;
  const caNet = measure(
    'CAL-0080',
    activity ? { facturesHt: total(periodSales, (row) => row.document.amountExcl), avoirsHt: total(periodCredits, (c) => c.amountExcl) } : { facturesHt: null, avoirsHt: null },
    'noInvoice',
    currency,
    { factures: periodSales.length, avoirs: periodCredits.length },
  );

  // CAL-0086 — what remains due on each invoice, never negative per invoice. « paiements » is what the settlement
  // says was paid net of refunds, so that total − paiements − avoirs is exactly the invoice's balance.
  const factures = sales.map((row) => ({
    total: row.settlement.total,
    avoirs: row.settlement.credited,
    paiements: row.settlement.total - row.settlement.credited - row.settlement.outstanding,
  }));
  const creancesOuvertes = measure('CAL-0086', { factures }, 'noInvoice', currency, {
    factures: sales.length,
    facturesOuvertes: sales.filter((row) => row.settlement.outstanding > 0).length,
  });

  // CAL-0099 — payments received in the period on these invoices, minus the refunds paid on their credit notes.
  const live = payments.filter((p) => active(p) && p.currency === currency && inPeriod(p.receivedAt, from, to));
  const received = live.filter((p) => ids.has(p.documentId));
  const refunds = live.filter((p) => creditIds.has(p.documentId));
  const encaissements = measure(
    'CAL-0099',
    received.length + refunds.length > 0
      ? { paiementsConfirmes: total(received, (p) => p.value), remboursementsConfirmes: total(refunds, (p) => p.value) }
      : { paiementsConfirmes: null, remboursementsConfirmes: null },
    'noPayment',
    currency,
    { reglements: received.length, remboursements: refunds.length },
  );

  // CAL-0100 and CAL-0103 — the invoices that reached their due date (an invoice without one never does), net of
  // their credit notes. What was paid counts up to the invoice's amount: an overpayment does not raise the rate.
  const due = sales
    .filter((row) => row.document.dueAt && dayOf(row.document.dueAt) <= today)
    .map((row) => {
      const net = row.settlement.total - row.settlement.credited;
      return { net, owed: Math.max(0, row.settlement.outstanding), paid: Math.min(net, Math.max(0, net - row.settlement.outstanding)) };
    })
    .filter((row) => row.net > 0);
  const totalEchu = due.length ? total(due, (row) => row.net) : null;
  const tauxImpayeEchu = measure('CAL-0100', { encoursEchu: due.length ? total(due, (row) => row.owed) : null, totalEchu }, 'noDueInvoice', currency, { facturesEchues: due.length });
  const tauxRecouvrement = measure('CAL-0103', { montantRegle: due.length ? total(due, (row) => row.paid) : null, montantTotal: totalEchu }, 'noDueInvoice', currency, {
    facturesEchues: due.length,
  });

  // CAL-0266 — days late of each invoice that still owes something, at today's date.
  const retards = sales
    .filter((row) => row.settlement.outstanding > 0)
    .map((row) => {
      const run = runFormula('CAL-0266', { dateArrete: today, echeance: row.document.dueAt ? dayOf(row.document.dueAt) : null, soldeOuvert: row.settlement.outstanding });
      return { id: row.document.id, numero: row.document.number, echeance: row.document.dueAt ? dayOf(row.document.dueAt) : null, resteDu: row.settlement.outstanding, jours: run.resultat };
    })
    .sort((a, b) => (b.jours ?? -1) - (a.jours ?? -1));
  const known = retards.filter((r) => typeof r.jours === 'number');
  const retardMax = {
    formule_id: 'CAL-0266',
    nom: 'Retard',
    unite: 'jours',
    resultat: known.length ? Math.max(...known.map((r) => r.jours)) : null,
    raison: known.length ? null : retards.length ? 'noDueDate' : 'noOpenInvoice',
    entrees: { facturesOuvertes: retards.length, sansEcheance: retards.length - known.length },
  };

  return {
    devise: currency,
    arrete: today,
    periode: from || to ? { debut: from ? dayOf(from) : null, fin: to ? dayOf(to) : null } : null,
    caNet,
    creancesOuvertes,
    encaissements,
    tauxImpayeEchu,
    tauxRecouvrement,
    retardMax,
    retards: retards.slice(0, 20),
  };
}

/** The measures of ONE issued sale invoice (its sheet): days late, collected, unpaid and recovered once due. */
export function invoiceMeasures(document, settlement, { creditNotes = [], payments = [], now = new Date() } = {}) {
  const m = salesMeasures({ rows: [{ document, settlement }], creditNotes, payments, currency: document.currency, now });
  // A settled invoice is 0 day late (the formula: max(0, …) on an open balance only); an open one without a due
  // date is not computed.
  const echeance = document.dueAt ? dayOf(document.dueAt) : null;
  const retard = measure('CAL-0266', { dateArrete: dayOf(now), echeance, soldeOuvert: settlement.outstanding }, 'noDueDate', document.currency, { echeance });
  return {
    retard,
    encaissements: m.encaissements,
    tauxImpayeEchu: m.tauxImpayeEchu,
    tauxRecouvrement: m.tauxRecouvrement,
  };
}
