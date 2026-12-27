/**
 * test.txt V2-S (2026-12-23) — the change requests of a project.
 *
 * Request → analysis of the impacts (cost, delay, quality, compliance) → decision by someone with the right → a new
 * reference only when approved. The old reference stays; the actual dates stay; an official due date is never moved.
 */

export const CHANGE_STATUSES = ['submitted', 'approved', 'rejected'];
export const CHANGE_IMPACTS = ['cost', 'delay', 'quality', 'compliance'];

const filled = (v) => typeof v === 'string' && v.trim().length > 0;

/** What a request still needs: the reason and at least one impact analysed. */
export function changeProblem(c) {
  if (!filled(c.reason) || c.reason.trim().length < 3) return { reason: 'reasonRequired' };
  const stated = CHANGE_IMPACTS.some((k) => filled(c.impacts?.[k]));
  if (!stated) return { reason: 'impactRequired' };
  return null;
}

/** The activities of a proposal that name an official due date: the planning never moves one. */
export function officialDueTouched(proposal, frozenItems = []) {
  const official = new Set(frozenItems.filter((i) => i.officialDue).map((i) => i.id));
  return (proposal?.planning ?? []).filter((p) => official.has(p.id) && (p.from !== undefined || p.to !== undefined)).map((p) => p.id);
}

/** The activities a proposal moves that the reference does not know. */
export const unknownActivities = (proposal, frozenItems = []) => {
  const known = new Set(frozenItems.map((i) => i.id));
  return (proposal?.planning ?? []).filter((p) => !known.has(p.id)).map((p) => p.id);
};

/** The new reference, built from the old one without changing it. Returns { baseline, dossierWindows }. */
export function nextBaseline(baseline, proposal, { changeId, number, at }) {
  const history = [...(baseline.historique ?? []), { version: baseline.version ?? 1, budget: baseline.budget, planning: baseline.planning ?? null, figeLe: baseline.figeLe ?? null, changeId: baseline.changeId ?? null }];
  const next = { ...baseline, version: (baseline.version ?? 1) + 1, changeId, changeNumber: number, figeLe: at, historique: history };
  if (proposal?.budget !== undefined && proposal?.budget !== null) next.budget = proposal.budget;
  const windows = new Map((proposal?.planning ?? []).map((p) => [p.id, p]));
  if (baseline.planning && windows.size > 0) {
    next.planning = { ...baseline.planning, version: (baseline.planning.version ?? 1) + 1, items: baseline.planning.items.map((i) => (windows.has(i.id) ? { ...i, from: windows.get(i.id).from ?? i.from, to: windows.get(i.id).to ?? i.to } : i)) };
  }
  return { baseline: next, windows };
}

/** The comparison old / new the screen shows. */
export function compareBaselines(oldB, newB) {
  const budget = { avant: oldB.budget, apres: newB.budget, ecart: newB.budget - oldB.budget };
  const before = new Map((oldB.planning?.items ?? []).map((i) => [i.id, i]));
  const planning = (newB.planning?.items ?? []).filter((i) => before.has(i.id) && (before.get(i.id).from !== i.from || before.get(i.id).to !== i.to)).map((i) => ({ id: i.id, avant: [before.get(i.id).from, before.get(i.id).to], apres: [i.from, i.to] }));
  return { budget, planning, changed: budget.ecart !== 0 || planning.length > 0 };
}
