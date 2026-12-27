import { HttpError } from '../utils/httpError.js';
import { journal } from './finOrganization.service.js';
import { ledgerOverview } from './finLedger.service.js';

/**
 * test.txt E4 (2026-12-22) — ECR-0092 « Ratios de performance » (PME, Performance / Ratios) and BOT-016 « Quels ratios se dégradent ? ».
 *   Entrées : période, famille. Résultat : ratio, formule, numérateur, dénominateur, historique.
 *   Règles du client : liquidité, solvabilité, couverture de la dette, marges, rentabilité, cycle cash ; références
 *   sectorielles seulement si connues ; dénominateur nul → « non calculable » ; bilan non validé → « provisoire » ; un ratio
 *   qui franchit une limite paramétrable → alerte.
 *
 * What this does with those words:
 *   - every ratio is computed from the VALIDATED entries of the organisation's books, to a date, by the same statements as the
 *     official ones; the numerator and the denominator are always given with it;
 *   - a denominator that is zero or negative gives « non calculable » (null), never 0 and never an invented value;
 *   - no sector reference is supplied: the client gave none, so `reference` stays null — the limits are the organisation's own;
 *   - the history is the same ratio at the end of the two previous calendar years, so the periods can be compared;
 *   - while entries are still drafts, or the books run on provisional rules, the whole result is flagged « provisoire »;
 *   - a ratio in alert is one past the lower or upper limit the organisation set for it, and only those: without a limit, no alert.
 */

export const FAMILIES = ['liquidity', 'solvency', 'debt', 'margins', 'profitability', 'cashCycle'];
// kind: how to show the value — a multiple, a share (0.25 = 25 %), a number of days or of years.
const DEFS = [
  { id: 'currentRatio', family: 'liquidity', kind: 'multiple', num: 'currentAssets', den: 'shortTermDebts' },
  { id: 'immediateLiquidity', family: 'liquidity', kind: 'multiple', num: 'cash', den: 'shortTermDebts' },
  { id: 'quickRatio', family: 'liquidity', kind: 'multiple', num: 'quickAssets', den: 'shortTermDebts' },
  { id: 'autonomy', family: 'solvency', kind: 'share', num: 'equity', den: 'totalLiabilities' },
  { id: 'gearing', family: 'solvency', kind: 'multiple', num: 'borrowings', den: 'equity' },
  { id: 'debtToEbitda', family: 'debt', kind: 'years', num: 'borrowings', den: 'ebitda' },
  // R61-21 (CAL-0578): net financial debt ÷ EBITDA — borrowings minus cash; EBITDA ≤ 0 gives « non calculable ».
  { id: 'netDebtToEbitda', family: 'debt', kind: 'multiple', num: 'netDebt', den: 'ebitda' },
  { id: 'grossMargin', family: 'margins', kind: 'share', num: 'margin', den: 'sales' },
  { id: 'ebitdaMargin', family: 'margins', kind: 'share', num: 'ebitda', den: 'sales' },
  { id: 'netMargin', family: 'margins', kind: 'share', num: 'result', den: 'sales' },
  { id: 'roe', family: 'profitability', kind: 'share', num: 'result', den: 'equity' },
  { id: 'roa', family: 'profitability', kind: 'share', num: 'result', den: 'totalAssets' },
  { id: 'dso', family: 'cashCycle', kind: 'days', num: 'receivables', den: 'sales', perDay: true },
  { id: 'dpo', family: 'cashCycle', kind: 'days', num: 'payables', den: 'consumption', perDay: true },
  { id: 'dio', family: 'cashCycle', kind: 'days', num: 'stocks', den: 'consumption', perDay: true },
];
export const RATIO_IDS = DEFS.map((d) => d.id);
const MAX_WINDOW_DAYS = 366;
const DAY = 86_400_000;
const round = (v, digits = 4) => Math.round(v * 10 ** digits) / 10 ** digits;
const iso = (d) => new Date(d).toISOString().slice(0, 10);

/** The figures a ratio is made of, taken from the statements of the ledger (amounts in minor units). */
export function figuresOf(states) {
  const { actif, passif } = states.bilan;
  const r = states.resultat;
  const equity = passif.capital + passif.primesReserves + passif.reportNouveau + passif.resultatExercice + passif.autresCapitaux;
  return {
    currentAssets: actif.stocks + actif.clients + actif.autresDebiteurs + actif.impotsActif + actif.tresorerie,
    quickAssets: actif.clients + actif.autresDebiteurs + actif.tresorerie,
    cash: actif.tresorerie,
    receivables: actif.clients,
    stocks: actif.stocks,
    payables: passif.fournisseurs,
    shortTermDebts: passif.fournisseurs + passif.impotsPassif + passif.autresDettes + passif.tresoreriePassif,
    equity,
    totalLiabilities: passif.total,
    totalAssets: actif.total,
    borrowings: passif.emprunts,
    netDebt: passif.emprunts - actif.tresorerie,
    sales: r.ventes,
    margin: states.gestion.marge,
    ebitda: r.ebe,
    result: r.resultat,
    consumption: r.consommation,
  };
}

/**
 * The ratios of one date. `windowDays` is the length of the books covered (the figures of the income statement are the
 * sum since the first validated entry): the ratios in days are only given when that is at most one year, because a
 * number of days over several years of sales would be false.
 */
export function ratiosFrom(figures, windowDays) {
  return DEFS.map((def) => {
    const numerator = figures[def.num];
    const denominator = figures[def.den];
    let value = null;
    let reason = null;
    if (!(denominator > 0)) reason = 'denominatorNotPositive';
    else if (def.perDay && !(windowDays >= 1 && windowDays <= MAX_WINDOW_DAYS)) reason = 'windowTooLong';
    else value = round(def.perDay ? (numerator / denominator) * windowDays : numerator / denominator, def.kind === 'days' ? 1 : 4);
    return { id: def.id, family: def.family, kind: def.kind, numerator, denominator, jours: def.perDay ? windowDays : null, value, reason };
  });
}

async function figuresAt(prisma, ctx, at, firstEntry) {
  const ledger = await ledgerOverview(prisma, ctx, { to: at });
  const days = firstEntry ? Math.floor((new Date(at) - new Date(firstEntry)) / DAY) + 1 : 0;
  return { ledger, ratios: ratiosFrom(figuresOf(ledger.etats), days), at };
}

/** The ratios of the organisation, their history, their limits and what is past one. */
export async function ratiosOf(prisma, ctx, { at } = {}) {
  const business = ctx.business;
  const today = new Date().toISOString().slice(0, 10);
  const to = at && /^\d{4}-\d{2}-\d{2}$/.test(at) && at <= today ? at : today;
  const year = Number(to.slice(0, 4));
  const [first, limits] = await Promise.all([
    prisma.finLedgerEntry.findFirst({ where: { businessId: business.id, status: 'validated' }, orderBy: { date: 'asc' }, select: { date: true } }),
    prisma.finRatioLimit.findMany({ where: { businessId: business.id } }),
  ]);
  const firstEntry = first ? iso(first.date) : null;
  const limitOf = new Map(limits.map((l) => [l.ratio, l]));
  const dates = [to, `${year - 1}-12-31`, `${year - 2}-12-31`].filter((d, i) => i === 0 || d < to);
  const points = [];
  for (const d of dates) points.push(await figuresAt(prisma, ctx, d, firstEntry));
  const now = points[0];
  const kept = now.ledger.compteurs.validees > 0;
  const reasons = [];
  if (now.ledger.provisoire) reasons.push('provisionalRules');
  if (now.ledger.compteurs.brouillons > 0) reasons.push('draftEntries');
  return {
    devise: business.currency,
    au: to,
    saisies: kept,
    provisoire: kept && reasons.length > 0,
    motifsProvisoire: reasons,
    referenceSectorielle: null,
    familles: FAMILIES,
    ratios: now.ratios.map((ratio) => {
      const limit = limitOf.get(ratio.id) ?? null;
      const history = points.slice(1).map((p) => ({ au: p.at, valeur: p.ratios.find((x) => x.id === ratio.id).value }));
      const previous = history.find((h) => h.valeur !== null)?.valeur ?? null;
      const alert = ratio.value === null || !limit ? null : limit.min !== null && ratio.value < limit.min ? 'below' : limit.max !== null && ratio.value > limit.max ? 'above' : null;
      return {
        ...ratio,
        valeur: kept ? ratio.value : null,
        historique: history,
        variation: kept && ratio.value !== null && previous !== null ? round(ratio.value - previous) : null,
        limite: limit ? { min: limit.min, max: limit.max } : null,
        alerte: kept ? alert : null,
      };
    }),
  };
}

/** The lower and upper limits the organisation sets for a ratio; both null takes the limits away. */
export async function saveRatioLimit(prisma, ctx, ratio, { min, max }) {
  if (!RATIO_IDS.includes(ratio)) throw new HttpError(404, 'Ratio not found', { reason: 'ratioNotFound' });
  if (min !== null && max !== null && min > max) throw new HttpError(422, 'The lower limit is above the upper limit', { reason: 'limitsInverted' });
  await prisma.$transaction(async (tx) => {
    if (min === null && max === null) await tx.finRatioLimit.deleteMany({ where: { businessId: ctx.business.id, ratio } });
    else await tx.finRatioLimit.upsert({ where: { businessId_ratio: { businessId: ctx.business.id, ratio } }, create: { businessId: ctx.business.id, ratio, min, max, updatedById: ctx.member.userId }, update: { min, max, updatedById: ctx.member.userId } });
    await journal(tx, { businessId: ctx.business.id, actorId: ctx.member.userId, action: 'ratios.limit', objectType: 'ratio', objectId: ratio, details: { min, max } });
  });
}

/**
 * MES-0174 / CAL-0157 (24/12): the financial objectives of an organisation are the limits it sets itself on its ratios
 * (the client gave no list of objectives per profile, so none is imposed). An objective is due when a limit is set on a
 * ratio that can be computed from validated entries; it is reached when the ratio is inside that limit.
 * Without a limit, or without validated entries, nothing is due: the figure says so and is never 0.
 */
export async function financeObjectives(prisma, ctx) {
  const limits = await prisma.finRatioLimit.findMany({ where: { businessId: ctx.business.id } });
  if (limits.length === 0) return { objectifsAtteints: 0, objectifsExigibles: 0 };
  const first = await prisma.finLedgerEntry.findFirst({ where: { businessId: ctx.business.id, status: 'validated' }, orderBy: { date: 'asc' }, select: { date: true } });
  if (!first) return { objectifsAtteints: 0, objectifsExigibles: 0 };
  const today = new Date().toISOString().slice(0, 10);
  const { ratios } = await figuresAt(prisma, ctx, today, iso(first.date));
  const limitOf = new Map(limits.map((l) => [l.ratio, l]));
  let due = 0;
  let reached = 0;
  for (const ratio of ratios) {
    const limit = limitOf.get(ratio.id);
    if (!limit || ratio.value === null || (limit.min === null && limit.max === null)) continue;
    due += 1;
    if ((limit.min === null || ratio.value >= limit.min) && (limit.max === null || ratio.value <= limit.max)) reached += 1;
  }
  return { objectifsAtteints: reached, objectifsExigibles: due };
}

/** BOT-016: the ratios past the limits the organisation set. `limitsSet` false = « règle absente : à vérifier ». */
export async function ratiosInAlert(prisma, ctx) {
  const data = await ratiosOf(prisma, ctx);
  return { provisoire: data.provisoire, saisies: data.saisies, limitsSet: data.ratios.some((r) => r.limite), enAlerte: data.ratios.filter((r) => r.alerte).map((r) => ({ id: r.id, alerte: r.alerte, valeur: r.valeur, limite: r.limite })) };
}
