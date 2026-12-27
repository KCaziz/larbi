import { BMC_BLOCKS } from '../constants/finProjectDossier.js';

/**
 * test.txt V2-L (2026-12-23) — the Canvas and its hypotheses. The approval freezes the nine blocks as they stand; what
 * moves afterwards is the test of each hypothesis (its decision, its result, its proof). A short project (the « essentiel »
 * mode) keeps a light sheet of four blocks. A hypothesis is never confirmed or invalidated without its proof.
 */

export const HYPOTHESIS_DECISIONS = ['a_tester', 'en_test', 'confirmee', 'invalidee', 'inconclusive'];
export const HYPOTHESIS_LEVELS = ['faible', 'moyenne', 'elevee'];
// The sheet of a short operation: who it is for, what it offers, what it earns, what it costs.
export const BMC_LIGHT_BLOCKS = ['segments', 'valeur', 'revenus', 'couts'];
const DONE = ['confirmee', 'invalidee', 'inconclusive'];

const known = (v) => v !== null && v !== undefined && String(v).trim() !== '';

/** The nine blocks as the approval froze them. */
export const frozenBmc = (bmc) => (bmc ? Object.fromEntries(BMC_BLOCKS.map((b) => [b, bmc[b] ?? ''])) : null);

/** The blocks a save would change once the Canvas is frozen. Nothing is frozen before the approval (or for an older baseline). */
export function bmcViolations(frozen, bmc) {
  if (!frozen || typeof frozen !== 'object') return [];
  return BMC_BLOCKS.filter((b) => (frozen[b] ?? '') !== (bmc?.[b] ?? ''));
}

/** A hypothesis id used twice would make a test ambiguous. */
export const duplicateHypotheses = (hypotheses = []) => {
  const seen = new Set();
  return hypotheses.filter((h) => (seen.has(h.id) ? true : (seen.add(h.id), false))).map((h) => h.id);
};

/**
 * What each hypothesis needs before its status can move: a test needs its method, its threshold, an owner and, BMC-108
 * (2026-12-24), its due date and its cost (0 is a cost: a free test says so).
 */
export function hypothesisProblem(h) {
  if (h.decision === 'en_test') {
    const missing = ['method', 'threshold', 'owner', 'dueAt', 'cost'].filter((f) => !known(h[f]));
    if (missing.length > 0) return { reason: 'testIncomplete', missing };
  }
  if (DONE.includes(h.decision)) {
    const missing = ['evidence', 'result'].filter((f) => !known(h[f]));
    if (missing.length > 0) return { reason: 'proofRequired', missing };
  }
  return null;
}

/** The state of the Canvas and of its hypotheses: counted by decision, what is critical and untested, what is late. */
export function hypothesisSummary({ bmc, hypotheses = [], mode = null, now = new Date() }) {
  const light = mode === 'essentiel';
  const required = light ? BMC_LIGHT_BLOCKS : BMC_BLOCKS;
  const byDecision = Object.fromEntries(HYPOTHESIS_DECISIONS.map((d) => [d, 0]));
  for (const h of hypotheses) byDecision[h.decision ?? 'a_tester'] += 1;
  const decision = (h) => h.decision ?? 'a_tester';
  const open = hypotheses.filter((h) => !DONE.includes(decision(h)));
  return {
    allege: light,
    blocsRequis: required,
    blocsVides: required.filter((b) => !known(bmc?.[b])),
    blocsSansHypothese: required.filter((b) => !hypotheses.some((h) => h.block === b)),
    total: hypotheses.length,
    parDecision: byDecision,
    critiquesATester: hypotheses.filter((h) => h.criticality === 'elevee' && decision(h) === 'a_tester').map((h) => h.id),
    // A critical hypothesis that failed or settled nothing asks for a decision: keep, pivot or stop.
    aArbitrer: hypotheses.filter((h) => h.criticality === 'elevee' && ['invalidee', 'inconclusive'].includes(decision(h))).map((h) => h.id),
    enRetard: open.filter((h) => known(h.dueAt) && new Date(h.dueAt) < now).map((h) => h.id),
    // Sum of the tests' costs; unknown costs are not counted as 0 — they are listed.
    coutTests: hypotheses.reduce((s, h) => s + (Number.isInteger(h.cost) ? h.cost : 0), 0),
    coutsInconnus: hypotheses.filter((h) => !Number.isInteger(h.cost)).map((h) => h.id),
  };
}

/**
 * GP-F14 (2026-12-23): the hypotheses of an approved Canvas, taken into another project. Each gets the next free id of the
 * project and goes back to « à tester »: its owner, due date, cost, proof and result belong to the source's test and are
 * not copied — only quoted (`origine`). One already in the project (same block, same text) is not taken twice.
 */
export function reusedHypotheses(own = [], source = [], sourceId) {
  const key = (h) => `${h.block}|${String(h.text ?? '').trim().toLowerCase()}`;
  const have = new Set(own.map(key));
  let n = own.reduce((max, h) => Math.max(max, Number(String(h.id).replace(/\D/g, '')) || 0), 0);
  const out = [];
  for (const h of source) {
    if (!known(h.text) || have.has(key(h))) continue;
    have.add(key(h));
    n += 1;
    out.push({
      id: `H${n}`,
      block: h.block,
      text: h.text,
      ...(h.criticality ? { criticality: h.criticality } : {}),
      ...(h.confidence ? { confidence: h.confidence } : {}),
      ...(known(h.threshold) ? { threshold: h.threshold } : {}),
      ...(known(h.method) ? { method: h.method } : {}),
      decision: 'a_tester',
      origine: { projectId: sourceId, id: h.id, decision: h.decision ?? 'a_tester', ...(known(h.result) ? { resultat: h.result } : {}) },
    });
  }
  return out;
}
