/**
 * test.txt V2-U, SOC-F045 (2026-12-23): consolidating projects.
 *  - a project in another currency enters only with a documented rate (value, source, date); without it, it stays out and says why;
 *  - a cost shared by several projects is added once, however many carry it;
 *  - a suspended project is shown with its commitments, never added to the total; neither is an abandoned one.
 * Amounts are integers in the target currency (centimes); a converted amount is rounded once.
 */

import { RISK_THRESHOLD_DEFAULT, riskScores } from './projectAlertRules.js';

export const EXCLUDED_PHASES = ['suspended', 'abandoned'];

/**
 * MOD09 (2026-12-23): the risks of the projects consolidated (public A, read only). Only the open risks (not the incidents)
 * count; a mandatory control is always shown first whatever its score; a residual score counts only with its evidence.
 * `projects`: { id, title, risks: [risk rows] }.
 */
export function consolidateRisks(projects, threshold = RISK_THRESHOLD_DEFAULT) {
  const rows = projects.flatMap((p) => (p.risks ?? []).filter((r) => r.status === 'open' && (r.kind ?? 'risk') === 'risk').map((r) => ({ projet: p.id, titreProjet: p.title, id: r.id, titre: r.title, categorie: r.category, responsable: r.ownerName ?? null, score: riskScores(r).effective, bloquant: r.blocker === true })));
  const sorted = [...rows].sort((a, b) => Number(b.bloquant) - Number(a.bloquant) || b.score - a.score);
  return {
    seuil: threshold,
    ouverts: rows.length,
    bloquants: rows.filter((r) => r.bloquant).length,
    auDessusDuSeuil: rows.filter((r) => r.score >= threshold).length,
    parProjet: projects.map((p) => {
      const mine = rows.filter((r) => r.projet === p.id);
      return { id: p.id, titre: p.title, ouverts: mine.length, bloquants: mine.filter((r) => r.bloquant).length, scoreMax: mine.length ? Math.max(...mine.map((r) => r.score)) : null };
    }),
    principaux: sorted.filter((r) => r.bloquant || r.score >= threshold).slice(0, 20),
  };
}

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
