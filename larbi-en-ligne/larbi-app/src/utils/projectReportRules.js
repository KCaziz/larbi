/**
 * test.txt V2-X, SOC-F046 (2026-12-23): the report of a project is made for its public and its mode. It never holds a third
 * party's file and never imposes the accounting statements of the SCF; and the figures it gives must agree with the cost
 * lines it lists (a gap is shown, never hidden).
 */

const BASE = ['cadrage', 'objectifs', 'jalons', 'budget'];
const BY_MODE = {
  essentiel: ['risques', 'revues'],
  structure: ['risques', 'revues', 'planning', 'alertes'],
  avance: ['risques', 'revues', 'planning', 'alertes', 'changements', 'analytique', 'capacite'],
};
// What a public never sees in its report, with the reason the screen gives.
const NEVER = { 'PUB-02': { capacite: 'noTeam' } };

export function reportPlan(publicKey, mode) {
  const wanted = [...BASE, ...(BY_MODE[mode] ?? [])];
  const never = NEVER[publicKey] ?? {};
  return {
    sections: wanted.filter((s) => !never[s]),
    excluded: [
      ...wanted.filter((s) => never[s]).map((s) => ({ section: s, reason: never[s] })),
      { section: 'etatsScf', reason: 'notImposed' },
      { section: 'dossierTiers', reason: 'neverShared' },
    ],
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * `budget`: { reference, plan (total or null), paid }, `costs`: the expense lines { amount, currency, paidAt, status, stage }.
 * Each check says ok / not ok with its gap; « notComputed » when a figure is missing.
 */
export function reconcile({ budget, costs, currency }) {
  const checks = [];
  checks.push(
    budget.plan === null || budget.plan === undefined
      ? { key: 'planVsReference', state: 'notComputed' }
      : { key: 'planVsReference', state: round2(budget.plan - budget.reference) === 0 ? 'ok' : 'gap', gap: round2(budget.plan - budget.reference) },
  );
  const sameCurrency = costs.filter((c) => c.currency === currency);
  const other = costs.length - sameCurrency.length;
  if (budget.paid === null || budget.paid === undefined) checks.push({ key: 'paidVsCosts', state: 'notComputed' });
  else {
    const listed = round2(sameCurrency.filter((c) => c.paidAt && c.status === 'validated' && (c.stage ?? 'invoiced') === 'invoiced').reduce((s, c) => s + c.amount, 0));
    const gap = round2(budget.paid - listed);
    // A line in another currency is not converted here: it is counted apart, never folded into the comparison.
    checks.push({ key: 'paidVsCosts', state: gap === 0 ? 'ok' : 'gap', gap, listed, otherCurrency: other });
  }
  return { ok: checks.every((c) => c.state === 'ok' || c.state === 'notComputed'), checks };
}
