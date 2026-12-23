/**
 * QUESTIONS_AU_CLIENT point 6 (validated 2026-12-22) — the project's own 13-week cash plan. Same reading as the company's plan,
 * limited to the project: it starts from the owner's contribution (apport), then places the other sources of the financing plan
 * at their expected date and the expenses not yet paid at their date. A planned milestone is shown in its week; it carries no
 * amount, so it moves no money. Only the project's currency counts; a line in another currency is listed apart, never converted.
 * An alert is raised for each week below the minimum, only when the project set one.
 */
const DAY = 86_400_000;
const WEEKS = 13;
export const APPORT_KINDS = ['apport_devises', 'apport_dinars'];

export function projectCashPlan({ currency, fundings = [], expenses = [], milestones = [], cashMin = null, now = new Date() }) {
  const day0 = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weeks = Array.from({ length: WEEKS }, (_, w) => ({ week: w + 1, from: new Date(day0.getTime() + w * 7 * DAY).toISOString().slice(0, 10), receipts: 0, payments: 0, jalons: [], cash: 0 }));
  const indexOf = (date) => Math.floor((new Date(date).getTime() - day0.getTime()) / (7 * DAY));
  const otherCurrency = [];
  const undated = { receipts: 0 };
  const later = { receipts: 0, payments: 0 };
  const overdue = { receipts: 0, payments: 0 };
  let apport = 0;
  let alreadyIn = 0;
  let alreadyOut = 0;

  for (const f of fundings) {
    if (f.currency !== currency) {
      otherCurrency.push({ kind: 'funding', label: f.label, amount: f.amount, currency: f.currency });
      continue;
    }
    if (APPORT_KINDS.includes(f.kind)) {
      apport += f.amount;
      continue;
    }
    if (f.status === 'received') {
      alreadyIn += f.amount;
      continue;
    }
    if (!f.expectedAt) {
      undated.receipts += f.amount;
      continue;
    }
    const i = indexOf(f.expectedAt);
    if (i < 0) {
      overdue.receipts += f.amount;
      weeks[0].receipts += f.amount;
    } else if (i < WEEKS) weeks[i].receipts += f.amount;
    else later.receipts += f.amount;
  }

  for (const e of expenses) {
    if (e.status === 'rejected') continue;
    if (e.currency !== currency) {
      otherCurrency.push({ kind: 'expense', label: e.label, amount: e.amount, currency: e.currency });
      continue;
    }
    if (e.paidAt) {
      alreadyOut += e.amount;
      continue;
    }
    const i = indexOf(e.spentAt);
    if (i < 0) {
      overdue.payments += e.amount;
      weeks[0].payments += e.amount;
    } else if (i < WEEKS) weeks[i].payments += e.amount;
    else later.payments += e.amount;
  }

  for (const m of milestones) {
    if (!m.dueAt || m.status === 'accepted' || m.status === 'rejected') continue;
    const i = indexOf(m.dueAt);
    if (i >= 0 && i < WEEKS) weeks[i].jalons.push(m.label);
  }

  const r = (x) => Math.round(x * 100) / 100;
  const depart = r(apport + alreadyIn - alreadyOut);
  let cash = depart;
  const alertes = [];
  for (const w of weeks) {
    w.receipts = r(w.receipts);
    w.payments = r(w.payments);
    cash = r(cash + w.receipts - w.payments);
    w.cash = cash;
    if (cashMin !== null && cash < cashMin) alertes.push({ week: w.week, from: w.from, cash, minimum: cashMin });
  }
  return {
    devise: currency,
    apport: r(apport),
    dejaEncaisse: r(alreadyIn),
    dejaPaye: r(alreadyOut),
    depart,
    semaines: weeks,
    enRetard: { receipts: r(overdue.receipts), payments: r(overdue.payments) },
    auDela: { receipts: r(later.receipts), payments: r(later.payments) },
    sansDate: { receipts: r(undated.receipts) },
    autreDevise: otherCurrency,
    minimum: cashMin,
    alertes,
  };
}
