/**
 * R57-5 — ECR-0358 « Simuler le besoin de trésorerie import » (micro-importateur; auto-entrepreneur avec activité activée).
 * What the workbook says, and what this does with it:
 *   - « besoin calculé par échéancier, sans promettre financement ni mouvement de devise » : the schedule is the one the person
 *     gives — what is paid and when, what is expected and when; nothing is promised and no currency is moved;
 *   - « courbe des dépenses, pic de besoin, réserve nécessaire » : the cash position is followed week by week; the peak need is the
 *     deepest point it goes below zero before any reserve; the reserve needed is that peak, and the shortfall is what the
 *     reserve the person holds does not cover;
 *   - « absence de calendrier de vente : scénario incomplet » : with no expected sale, the result is `incomplet` and no margin is
 *     given — the peak is still shown, because the money goes out whatever happens next;
 *   - « scénario isolé des opérations réelles » : nothing is read from the organisation and nothing is stored.
 * The purchase price and the costs before the sale are paid on day 0 (the prudent reading: the money is out before any sale);
 * the storage duration only sets how far the curve runs when no sale comes later.
 */
const DAY = 86_400_000;
const WEEK = 7;
export const MAX_SALES = 24;
export const MAX_DAYS = 730;

const sum = (rows, f) => rows.reduce((total, r) => total + f(r), 0);

export function simulateImportCash({ purchase, costs = 0, storageDays = 0, sales = [], reserve = 0 }) {
  const paidOut = purchase + costs;
  const calendar = [...sales].sort((a, b) => a.days - b.days);
  const horizon = Math.min(MAX_DAYS, Math.max(storageDays, ...calendar.map((s) => s.days), 0));
  const weeks = Math.floor(horizon / WEEK) + 1;
  const curve = Array.from({ length: weeks + 1 }, (_, i) => {
    const day = i * WEEK;
    const received = sum(calendar.filter((s) => s.days <= day), (s) => s.amount);
    return { semaine: i, jour: day, depenses: paidOut, encaissements: received, solde: received - paidOut };
  });
  const lowest = Math.min(...curve.map((w) => w.solde));
  const peak = Math.max(0, -lowest);
  const total = sum(calendar, (s) => s.amount);
  const incomplete = calendar.length === 0;
  const breakEvenWeek = curve.find((w) => w.solde >= 0 && w.encaissements > 0)?.semaine ?? null;
  return {
    incomplet: incomplete,
    motifsIncomplet: incomplete ? ['noSaleCalendar'] : [],
    courbe: curve,
    depensesAvantVente: paidOut,
    picBesoin: peak,
    reserveNecessaire: peak,
    reserveDisponible: reserve,
    manque: Math.max(0, peak - reserve),
    couvert: peak <= reserve,
    encaissementsAttendus: incomplete ? null : total,
    // Indicative gain once every expected sale is collected; never given without a sale calendar.
    gainIndicatif: incomplete ? null : total - paidOut,
    semaineRetourPositif: incomplete ? null : breakEvenWeek,
    nombreVentes: calendar.length,
    horizonJours: horizon,
    promesseDeFinancement: false,
    mouvementDeDevise: false,
  };
}
