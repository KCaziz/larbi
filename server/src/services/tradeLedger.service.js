import { IMPORT_CIRCUITS, SERVICE_CIRCUITS } from '../constants/tradePro.js';

/**
 * Mise en service (2026-12-24): the entries the international-trade file calls for (cahier, sheet « Comptabilité SCF »,
 * §23). Indicative schemes of the company, never of the bank: every proposal is a draft, validated by a professional
 * before it counts. One event, one entry (sourceKey `trade:…`), so a proposal is never made twice.
 *   - a bank flow allocated to an invoice: the supplier (401) or the customer (411) at the invoice's booked rate, the bank
 *     (512) at the flow's rate, the gap as an exchange loss (666) or gain (766) — never in the cost;
 *   - a fee or commission allocated, or a fee advice: bank services (627);
 *   - a returned transfer: the reverse of the payment, at its own rate;
 *   - the domiciliation tax paid: the cost of acquisition of goods (380), a charge (645) on services;
 *   - a cash margin or deposit blocked then released: a deposit (275), never a fee nor a payment;
 *   - a justified withholding on services: the supplier (401) settled by the payment to the tax office.
 * Not proposed, on purpose: the invoices themselves (already proposed from the invoicing, `doc:`); an invoice already settled
 * by a payment of the invoicing (`pay:`, it would count twice); the allocations to « tax » or « deposit », whose entry comes
 * from the tax receipt and the cover; the guarantees (off balance sheet); a flow without a rate (no plausible DA amount).
 * Amounts: minor units of the currency × rate = DA centimes.
 */
const label = (text) => text.slice(0, 200);
const lineOf = (account, text, debit, credit) => ({ account, label: label(text), debit: Math.max(0, debit), credit: Math.max(0, credit) });
const keep = (lines) => lines.filter((l) => l.debit + l.credit > 0);
const rateOf = (flow) => (flow.currency === 'DZD' ? 1 : flow.rate || null);

// The gap between what the bank moved and what was booked: a loss (666) or a gain (766).
function gapLines(text, gain) {
  if (gain > 0) return [lineOf('766', text, 0, gain)];
  if (gain < 0) return [lineOf('666', text, -gain, 0)];
  return [];
}

/** The proposals of the files of a company, and how many events were left aside (and why). */
export async function tradeProposals(prisma, businessId) {
  const ops = await prisma.finBusinessOperation.findMany({
    where: { businessId, circuit: { not: null } },
    select: {
      id: true, reference: true, circuit: true,
      tradeFlows: { include: { allocations: true } },
      tradeTax: true,
      tradeSecurities: true,
      tradeWithholdings: { where: { status: 'justified' } },
    },
  });
  const docIds = [...new Set(ops.flatMap((op) => [...op.tradeFlows.flatMap((f) => f.allocations.map((a) => a.documentId)), ...op.tradeWithholdings.map((w) => w.documentId)]).filter(Boolean))];
  const [docs, settled] = await Promise.all([
    docIds.length ? prisma.finBusinessDocument.findMany({ where: { businessId, id: { in: docIds } }, select: { id: true, number: true, bookingRate: true, foreignCurrency: true } }) : [],
    docIds.length ? prisma.finBusinessPayment.findMany({ where: { businessId, documentId: { in: docIds }, archivedAt: null, deletedAt: null, status: 'active' }, select: { documentId: true } }) : [],
  ]);
  const docOf = new Map(docs.map((d) => [d.id, d]));
  const paidByInvoicing = new Set(settled.map((p) => p.documentId));
  const proposals = [];
  const aside = { sansCours: 0, dejaRegle: 0 };
  // The booked DA value of an amount of the invoice: its own rate when it is in the same currency, else the one given.
  const booked = (doc, amount, currency, fallback) => (doc?.bookingRate && doc.foreignCurrency === currency ? Math.round(amount * doc.bookingRate) : fallback);

  for (const op of ops) {
    const imp = IMPORT_CIRCUITS.includes(op.circuit);
    const third = imp ? '401' : '411';
    for (const f of op.tradeFlows) {
      const rate = rateOf(f);
      if (!rate) {
        aside.sansCours += 1;
        continue;
      }
      const date = f.valueDate;
      if (f.direction === 'fee') {
        const da = Math.round(f.amount * rate);
        const text = `Frais bancaires ${op.reference} ${f.bankRef}`;
        proposals.push({ sourceKey: `trade:fee:${f.id}`, journal: 'BQ', date, label: label(text), lines: keep([lineOf('627', text, da, 0), lineOf('512', text, 0, da)]) });
        continue;
      }
      if (f.direction === 'return') {
        const da = Math.round(f.amount * rate);
        const text = `Retour de fonds ${op.reference} ${f.bankRef}`;
        const lines = imp ? [lineOf('512', text, da, 0), lineOf('401', text, 0, da)] : [lineOf('411', text, da, 0), lineOf('512', text, 0, da)];
        proposals.push({ sourceKey: `trade:return:${f.id}`, journal: 'BQ', date, label: label(text), lines: keep(lines) });
        continue;
      }
      for (const a of f.allocations) {
        const cash = Math.round(a.amount * rate);
        if (a.documentId) {
          if (paidByInvoicing.has(a.documentId)) {
            aside.dejaRegle += 1;
            continue;
          }
          const doc = docOf.get(a.documentId);
          const value = booked(doc, a.amount, f.currency, cash);
          const text = `${f.direction === 'debit' ? 'Paiement fournisseur' : 'Encaissement export'} ${op.reference} ${doc?.number ?? ''} ${f.bankRef}`.replace(/\s+/g, ' ').trim();
          const lines =
            f.direction === 'debit'
              ? [lineOf('401', text, value, 0), lineOf('512', text, 0, cash), ...gapLines(text, value - cash)]
              : [lineOf('512', text, cash, 0), lineOf('411', text, 0, value), ...gapLines(text, cash - value)];
          proposals.push({ sourceKey: `trade:alloc:${a.id}`, journal: 'BQ', date, label: label(text), lines: keep(lines) });
        } else if (['fee', 'commission'].includes(a.chargeKind) && f.direction === 'debit') {
          const text = `${a.chargeKind === 'fee' ? 'Frais bancaires' : 'Commission bancaire'} ${op.reference} ${f.bankRef}`;
          proposals.push({ sourceKey: `trade:alloc:${a.id}`, journal: 'BQ', date, label: label(text), lines: keep([lineOf('627', text, cash, 0), lineOf('512', text, 0, cash)]) });
        }
      }
    }
    const tax = op.tradeTax;
    if (tax?.paidAt && tax.paidDa > 0) {
      const text = `Taxe de domiciliation ${op.reference} ${tax.receiptRef ?? ''}`.trim();
      const account = SERVICE_CIRCUITS.includes(op.circuit) ? '645' : '380';
      proposals.push({ sourceKey: `trade:tax:${tax.id}`, journal: 'BQ', date: tax.paidAt, label: label(text), lines: keep([lineOf(account, text, tax.paidDa, 0), lineOf('512', text, 0, tax.paidDa)]) });
    }
    for (const c of op.tradeSecurities.filter((x) => x.kind !== 'pledge' && x.amountDa > 0)) {
      const text = `${c.kind === 'deposit' ? 'Dépôt de garantie' : 'Provision'} ${op.reference} ${c.externalRef}`;
      proposals.push({ sourceKey: `trade:cover:${c.id}`, journal: 'BQ', date: c.blockedAt, label: label(text), lines: keep([lineOf('275', text, c.amountDa, 0), lineOf('512', text, 0, c.amountDa)]) });
      if (c.releasedAt) {
        const back = `Libération ${text}`;
        proposals.push({ sourceKey: `trade:release:${c.id}`, journal: 'BQ', date: c.releasedAt, label: label(back), lines: keep([lineOf('512', back, c.amountDa, 0), lineOf('275', back, 0, c.amountDa)]) });
      }
    }
    for (const wh of op.tradeWithholdings.filter((x) => x.paidDa > 0 && x.paidAt)) {
      const doc = wh.documentId ? docOf.get(wh.documentId) : null;
      const value = booked(doc, wh.amount, wh.currency, wh.paidDa);
      const text = `Retenue à la source ${op.reference} ${wh.receiptRef ?? ''}`.trim();
      const lines = [lineOf('401', text, value, 0), lineOf('512', text, 0, wh.paidDa), ...gapLines(text, value - wh.paidDa)];
      proposals.push({ sourceKey: `trade:wht:${wh.id}`, journal: 'BQ', date: wh.paidAt, label: label(text), lines: keep(lines) });
    }
  }
  return { proposals, aside };
}
