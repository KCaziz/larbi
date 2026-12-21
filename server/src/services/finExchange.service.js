import { FOREIGN_CURRENCIES, OFFICIAL_CURRENCY } from '../constants/finCurrencies.js';
import { HttpError } from '../utils/httpError.js';

// P10-05 — counter-values at the OFFICIAL rate (Banque d'Algérie), never the
// parallel market, and always with the reference date of the rate used. The
// cahier: « conversion uniquement avec taux daté ».

// F3d (2026-12-22): « un cours périmé est signalé, jamais utilisé en silence ». A rate older than this many days is flagged `stale`.
export const STALE_DAYS = 5;
const DAY = 86_400_000;
export function freshness(referenceDate, at = new Date()) {
  if (!referenceDate) return { ageDays: null, stale: false };
  const ageDays = Math.max(0, Math.floor((new Date(at) - new Date(referenceDate)) / DAY));
  return { ageDays, stale: ageDays > STALE_DAYS };
}

// The latest official rate of each foreign currency on or before `at`.
export async function latestRates(prisma, at = new Date()) {
  const rows = await prisma.finExchangeRate.findMany({
    where: { currency: { in: FOREIGN_CURRENCIES }, referenceDate: { lte: at } },
    orderBy: { referenceDate: 'desc' },
    select: { currency: true, rate: true, referenceDate: true, source: true, licence: true },
  });
  const rates = new Map();
  for (const row of rows) if (!rates.has(row.currency)) rates.set(row.currency, row);
  return rates;
}

// An amount (minor units) in `currency`, in dinars (minor units), with the rate
// and its date; null when no official rate is known for it.
export function counterValue(amount, currency, rates) {
  if (amount === null || amount === undefined) return null;
  if (currency === OFFICIAL_CURRENCY) return { value: amount, rate: 1, referenceDate: null, currency: OFFICIAL_CURRENCY };
  const rate = rates.get(currency);
  if (!rate) return null;
  return { value: Math.round(amount * rate.rate), rate: rate.rate, referenceDate: rate.referenceDate, currency: OFFICIAL_CURRENCY, from: currency, source: rate.source, ...freshness(rate.referenceDate) };
}

export async function listRates(prisma) {
  const latest = await latestRates(prisma);
  return FOREIGN_CURRENCIES.map((currency) => {
    const row = latest.get(currency);
    return { currency, rate: row?.rate ?? null, referenceDate: row?.referenceDate ?? null, source: row?.source ?? null, licence: row?.licence ?? null, ...freshness(row?.referenceDate) };
  });
}

// An administrator records the official rate of a reference date (one per
// currency and date: recording it again corrects it).
export async function recordRate(prisma, { currency, rate, referenceDate, source, licence = null }) {
  if (!FOREIGN_CURRENCIES.includes(currency)) throw new HttpError(422, 'Unknown currency', { reason: 'unknownCurrency' });
  const day = new Date(Date.UTC(referenceDate.getUTCFullYear(), referenceDate.getUTCMonth(), referenceDate.getUTCDate()));
  return prisma.finExchangeRate.upsert({
    where: { currency_referenceDate: { currency, referenceDate: day } },
    create: { currency, rate, referenceDate: day, source, licence },
    update: { rate, source, licence },
    select: { currency: true, rate: true, referenceDate: true, source: true, licence: true },
  });
}

/**
 * F3d (PRT-021): the administered import of market rates. The source and the licence are named once for the whole file; a rate
 * without them is not imported. All or nothing: one unknown currency refuses the whole import.
 */
export async function importRates(prisma, { source, licence, rates }) {
  const known = new Set(FOREIGN_CURRENCIES);
  const unknown = rates.filter((r) => !known.has(r.currency)).map((r) => r.currency);
  if (unknown.length) throw new HttpError(422, 'Unknown currency in the import', { reason: 'unknownCurrency', currencies: [...new Set(unknown)] });
  const done = await prisma.$transaction(async (tx) => {
    const out = [];
    for (const r of rates) out.push(await recordRate(tx, { ...r, source, licence }));
    return out;
  });
  return { imported: done.length, cours: done };
}

// P13-05 (2026-11-25): the official rate to propose by default in the
// import-export and diaspora screens, from `from` to `to`, on or before `at`.
// Through the dinar when neither is the dinar; null when a rate is missing.
export async function officialRate(prisma, from, to, at = new Date()) {
  if (from === to) return null;
  const rates = await latestRates(prisma, at);
  const toDinar = (currency) => (currency === OFFICIAL_CURRENCY ? { rate: 1, referenceDate: null, source: null } : (rates.get(currency) ?? null));
  const a = toDinar(from);
  const b = toDinar(to);
  if (!a || !b) return null;
  const dates = [a.referenceDate, b.referenceDate].filter(Boolean).map((d) => new Date(d));
  const oldest = dates.length ? new Date(Math.min(...dates)) : null;
  // The pair is as old as its oldest leg, and carries the licence of the leg that has one.
  return { rate: Math.round((a.rate / b.rate) * 1e6) / 1e6, referenceDate: oldest, source: a.source ?? b.source, licence: a.licence ?? b.licence ?? null, ...freshness(oldest, at) };
}
