import { windowDates } from './planningRules.js';

/**
 * test.txt V2-G (2026-12-23) — the pure rules of the SMART objectives: what the approval freezes, and the verdict of
 * an objective against its measure. A missing measure is « non mesurable », never 0.
 */

// What the approval freezes, objective by objective.
export const FROZEN_FIELDS = ['label', 'indicator', 'base', 'baseDate', 'baseUnit', 'target', 'targetMax', 'operator', 'unit', 'dueAt', 'dueRelative'];

const same = (a, b) => (a ?? null) === (b ?? null);

/** The target of each objective as the approval froze it. */
export function frozenTargets(smart = []) {
  return smart.map((o) => Object.fromEntries([['id', o.id], ...FROZEN_FIELDS.map((f) => [f, o[f] ?? null])]));
}

/** The ids of the frozen objectives a save would change or remove. Nothing is frozen before the approval. */
export function frozenViolations(frozen, smart = []) {
  if (!Array.isArray(frozen)) return [];
  const byId = new Map(smart.map((o) => [o.id, o]));
  return frozen.filter((f) => {
    const now = byId.get(f.id);
    return !now || FROZEN_FIELDS.some((field) => !same(f[field], now[field]));
  }).map((f) => f.id);
}

/** The verdict of one objective against its measure: no measure = not measurable, a date passed and not reached = late. */
export function evaluate(objective, now = new Date(), startAt = null) {
  // V2-K: a due date relative to T0 (S4, M2) becomes a date once T0 is known; without T0 it stays relative.
  const relative = objective.dueRelative?.match(/^([SM])(\d+)$/);
  const o = !objective.dueAt && relative && startAt ? { ...objective, dueAt: windowDates(startAt, relative[1] === 'M' ? 'mois' : 'semaine', Number(relative[2]), Number(relative[2])).fin } : objective;
  const { measure, target, targetMax, operator } = o;
  const base = { id: o.id, libelle: o.label, unite: o.unit ?? null, mesure: measure ?? null, mesureLe: o.measuredAt ?? null, source: o.measureSource ?? null, preuve: o.proofRef ?? null, cible: target ?? null, cibleMax: targetMax ?? null, operateur: operator, echeance: o.dueAt ?? null, echeanceRelative: o.dueRelative ?? null, statut: o.status };
  if (measure === null || measure === undefined || target === null || target === undefined) return { ...base, resultat: 'non_mesurable', ecart: null, enRetard: false, mesureSansSource: false };
  const reached = operator === '<=' ? measure <= target : operator === '<' ? measure < target : operator === '>' ? measure > target : operator === '=' ? measure === target : operator === 'between' ? measure >= target && measure <= (targetMax ?? target) : measure >= target;
  // The gap is how far the measure is from the target, always positive.
  const gap = reached ? 0 : operator === 'between' ? (measure > (targetMax ?? target) ? measure - targetMax : target - measure) : Math.abs(measure - target);
  const late = !reached && Boolean(o.dueAt) && new Date(`${o.dueAt}T23:59:59Z`) < now;
  return { ...base, resultat: reached ? 'atteint' : 'non_atteint', ecart: Math.round(gap * 1e6) / 1e6, enRetard: late, mesureSansSource: !o.measuredAt || !o.measureSource };
}
