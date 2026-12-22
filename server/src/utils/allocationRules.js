/**
 * test.txt V2-T (2026-12-23) — the allocation of existing costs and payments to a project.
 *
 * An invoice or a payment already recorded is shared among projects and work packages; the allocations of one source
 * never add up to more than its amount. An import is idempotent (same key, same content: the same result). A correction
 * is a reversal that keeps the row; nothing here creates an accounting entry.
 */

export const SOURCE_KINDS = ['document', 'payment'];
const r2 = (v) => Math.round(v * 100) / 100;

/** The amount still free on a source, given its active allocations (all projects). */
export function remainingOn(sourceAmount, allocations) {
  const used = allocations.filter((a) => a.status === 'active').reduce((s, a) => s + a.amount, 0);
  return r2(sourceAmount - used);
}

/** Does this row repeat an earlier import with the same key? Same content = the same result, other content = a conflict. */
export function importOutcome(existing, row) {
  if (!existing) return 'new';
  const same = existing.sourceKind === row.sourceKind && existing.sourceId === row.sourceId && existing.amount === row.amount && (existing.workPackageId ?? null) === (row.workPackageId ?? null);
  return same ? 'same' : 'conflict';
}

/** Totals by work package and by currency; a currency is never converted into another here. */
export function allocationTotals(rows, projectCurrency) {
  const active = rows.filter((r) => r.status === 'active');
  const byLot = new Map();
  for (const r of active.filter((x) => x.currency === projectCurrency)) byLot.set(r.workPackageId ?? null, r2((byLot.get(r.workPackageId ?? null) ?? 0) + r.amount));
  const other = {};
  for (const r of active.filter((x) => x.currency !== projectCurrency)) other[r.currency] = r2((other[r.currency] ?? 0) + r.amount);
  return {
    total: r2(active.filter((r) => r.currency === projectCurrency).reduce((s, r) => s + r.amount, 0)),
    parLot: [...byLot.entries()].map(([lot, total]) => ({ lot, total })),
    autresDevises: other,
    lignes: active.length,
    corrigees: rows.length - active.length,
  };
}
