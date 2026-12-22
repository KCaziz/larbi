/**
 * test.txt V2-U, SOC-F045 (2026-12-23): consolidating projects.
 *  - a project in another currency enters only with a documented rate (value, source, date); without it, it stays out and says why;
 *  - a cost shared by several projects is added once, however many carry it;
 *  - a suspended project is shown with its commitments, never added to the total; neither is an abandoned one.
 * Amounts are integers in the target currency (centimes); a converted amount is rounded once.
 */

export const EXCLUDED_PHASES = ['suspended', 'abandoned'];

/** `projects`: { id, title, currency, budget, phase, commitments }; `rates`: [{ currency, rate, source, date }]; `commonCosts`: [{ key, label, amount, projectIds }]. */
export function consolidate(projects, { currency, rates = [], commonCosts = [] }) {
  const rateOf = new Map(rates.map((r) => [r.currency, r]));
  const included = [];
  const excluded = [];
  for (const p of projects) {
    if (EXCLUDED_PHASES.includes(p.phase)) {
      excluded.push({ id: p.id, title: p.title, currency: p.currency, phase: p.phase, budget: p.budget, commitments: p.commitments, reason: p.phase });
      continue;
    }
    let converted;
    let rate = null;
    if (p.currency === currency) converted = p.budget;
    else {
      rate = rateOf.get(p.currency) ?? null;
      if (!rate) {
        excluded.push({ id: p.id, title: p.title, currency: p.currency, phase: p.phase, budget: p.budget, commitments: p.commitments, reason: 'noRate' });
        continue;
      }
      converted = Math.round(p.budget * rate.rate);
    }
    included.push({ id: p.id, title: p.title, currency: p.currency, phase: p.phase, budget: p.budget, converted, rate });
  }
  const ids = new Set(included.map((p) => p.id));
  const gross = included.reduce((sum, p) => sum + p.converted, 0);
  const shared = commonCosts.map((c) => {
    const carriers = [...new Set(c.projectIds)].filter((id) => ids.has(id));
    const duplicates = Math.max(0, carriers.length - 1);
    return { key: c.key, label: c.label, amount: c.amount, carriers: carriers.length, deducted: c.amount * duplicates };
  });
  const deducted = shared.reduce((sum, c) => sum + c.deducted, 0);
  return { currency, gross, deducted, total: gross - deducted, included, excluded, shared };
}
