/**
 * test.txt V2-Q (2026-12-23) — the reviews and decisions of a project.
 *
 * A review ends in one decision: continue, pivot, defer or stop. It always has its reason, its author and its date;
 * a pivot or a stop also needs its evidence and at least one stated impact. A review is never rewritten: a correction
 * is a new review. Recording « stop » does not abandon the project: only its sponsor does, through the lifecycle.
 */

export const REVIEW_DECISIONS = ['continue', 'pivot', 'defer', 'stop'];
export const REVIEW_KINDS = ['weekly', 'milestone', 'committee'];
export const IMPACT_KEYS = ['cost', 'delay', 'quality', 'compliance'];
// The decisions that change the course of the project: they ask for the right to manage.
export const GRAVE_DECISIONS = ['pivot', 'defer', 'stop'];
// Default rhythm by mode: a short project is looked at every week, a structured one at its milestones, an advanced one
// by a monthly committee. The number of days can be set for the project.
export const MODE_CADENCE = { essentiel: { kind: 'weekly', days: 7 }, structure: { kind: 'milestone', days: null }, avance: { kind: 'committee', days: 30 } };

const filled = (v) => typeof v === 'string' && v.trim().length > 0;

/** What a decision still needs, as the key of what is missing; null when it can be recorded. */
export function reviewProblem(r) {
  if (!filled(r.reason) || r.reason.trim().length < 3) return { reason: 'reasonRequired' };
  if (r.decision === 'pivot' || r.decision === 'stop') {
    if (!filled(r.evidence)) return { reason: 'evidenceRequired' };
    if (!IMPACT_KEYS.some((k) => filled(r.impacts?.[k]))) return { reason: 'impactRequired' };
  }
  return null;
}

const dayMs = 86_400_000;
const day = (d) => Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());

/**
 * The rhythm of the reviews of a project: the kind expected, when the next one is due and whether it is late.
 * `days` overrides the default for the weekly and the committee rhythm. Unknown stays unknown: without a mode, nothing is
 * expected; a structured project is due at the first milestone passed with no review since.
 */
export function cadenceOf({ mode, days = null, reviews = [], milestones = [], now = new Date() }) {
  const rule = MODE_CADENCE[mode];
  if (!rule) return { mode: mode ?? null, kind: null, prochaine: null, enRetard: false, inconnue: true };
  const last = reviews[0] ? new Date(reviews[0].decidedAt) : null;
  const today = day(now);
  if (rule.kind === 'milestone') {
    const since = last ? day(last) : -Infinity;
    const passed = milestones.filter((m) => m.dueAt && m.status !== 'rejected' && day(new Date(m.dueAt)) <= today && day(new Date(m.dueAt)) > since).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
    const next = milestones.filter((m) => m.dueAt && m.status !== 'accepted' && day(new Date(m.dueAt)) > today).sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))[0] ?? null;
    return passed.length > 0
      ? { mode, kind: rule.kind, jours: null, prochaine: new Date(passed[0].dueAt).toISOString().slice(0, 10), enRetard: true, motif: passed[0].label }
      : { mode, kind: rule.kind, jours: null, prochaine: next ? new Date(next.dueAt).toISOString().slice(0, 10) : null, enRetard: false, motif: next?.label ?? null };
  }
  const every = days ?? rule.days;
  if (!last) return { mode, kind: rule.kind, jours: every, prochaine: null, enRetard: true, motif: 'noReview' };
  const due = new Date(day(last) + every * dayMs);
  return { mode, kind: rule.kind, jours: every, prochaine: due.toISOString().slice(0, 10), enRetard: day(due) < today, motif: null };
}

/** The summary of the register: counts by decision and the last decision of each kind. */
export function reviewSummary(reviews, now = new Date()) {
  const by = Object.fromEntries(REVIEW_DECISIONS.map((d) => [d, reviews.filter((r) => r.decision === d).length]));
  const last = reviews[0] ?? null;
  // SOC-F038: the actions still to carry out, each with its place in its review and whether it is late.
  const today = now.toISOString().slice(0, 10);
  const openActions = reviews.flatMap((r) => (r.actions ?? []).map((a, index) => ({ a, index })).filter(({ a }) => !a.doneAt).map(({ a, index }) => ({ reviewId: r.id, index, label: a.label, owner: a.owner ?? null, dueAt: a.dueAt ?? null, enRetard: Boolean(a.dueAt) && a.dueAt < today })));
  return { total: reviews.length, parDecision: by, derniere: last ? { id: last.id, decision: last.decision, le: last.decidedAt } : null, actionsOuvertes: openActions };
}
