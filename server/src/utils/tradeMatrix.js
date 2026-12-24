// CAL-0620 (2026-12-24) — « Matrice comparée selon risque et disponibilité : contrepartie × pays × délai × instrument ».
// Read only, from what the operations and the register of countries hold. The risk of a country is the worst of what the
// register says (FATF call to action, FATF grey list, EU list); an operation with no bank instrument issued is « sans
// instrument ». Nothing is rated by feeling: a country unknown to the register is « unknown », never « none ».
export const RISK_ORDER = ['none', 'eu_listed', 'grey', 'call_action'];
export const BANK_INSTRUMENTS = ['domiciliation', 'documentary_credit', 'documentary_collection', 'bank_guarantee', 'advance_payment'];

/** The risk of a country, from its register row; « unknown » when the register has no row. */
export function countryRisk(row) {
  if (!row) return 'unknown';
  if (row.fatf === 'call_action') return 'call_action';
  if (row.fatf === 'grey') return 'grey';
  if (row.euListed) return 'eu_listed';
  return 'none';
}

const worse = (a, b) => (RISK_ORDER.indexOf(b) > RISK_ORDER.indexOf(a) ? b : a);

/**
 * @param operations [{ id, label, country, currency, status, plannedAt, counterparty: {id,name}|null }]
 * @param bankItems  [{ operationId, kind, status }]
 * @param countries  { [iso]: { fatf, euListed } }
 */
export function tradeMatrix({ operations, bankItems = [], countries = {}, now = new Date() }) {
  const today = new Date(now.toISOString().slice(0, 10));
  const rows = (operations ?? []).map((op) => {
    const issued = bankItems.filter((b) => b.operationId === op.id && b.status === 'issued').map((b) => b.kind);
    const instrument = BANK_INSTRUMENTS.find((k) => issued.includes(k)) ?? 'none';
    const open = !['closed', 'cancelled'].includes(op.status);
    const late = open && op.plannedAt && new Date(op.plannedAt) < today ? Math.round((today - new Date(op.plannedAt)) / 86_400_000) : 0;
    return {
      id: op.id,
      label: op.label,
      counterparty: op.counterparty?.name ?? null,
      country: op.country,
      currency: op.currency,
      risk: countryRisk(countries[op.country]),
      instrument,
      delayDays: late,
      open,
    };
  });
  // The cells: one per country and instrument, the worst risk and the longest delay of what it holds.
  const cells = new Map();
  for (const r of rows.filter((x) => x.open)) {
    const key = `${r.country}|${r.instrument}`;
    const cell = cells.get(key) ?? { country: r.country, instrument: r.instrument, risk: r.risk, operations: 0, maxDelayDays: 0, counterparties: new Set() };
    cell.operations += 1;
    cell.risk = r.risk === 'unknown' || cell.risk === 'unknown' ? 'unknown' : worse(cell.risk, r.risk);
    cell.maxDelayDays = Math.max(cell.maxDelayDays, r.delayDays);
    if (r.counterparty) cell.counterparties.add(r.counterparty);
    cells.set(key, cell);
  }
  const matrix = [...cells.values()]
    .map((c) => ({ ...c, counterparties: [...c.counterparties].sort() }))
    .sort((a, b) => RISK_ORDER.indexOf(b.risk) - RISK_ORDER.indexOf(a.risk) || b.maxDelayDays - a.maxDelayDays || a.country.localeCompare(b.country));
  // What deserves a look: a country at risk with no instrument on an open operation, and any operation past its planned date.
  const watch = rows.filter((r) => r.open && ((['call_action', 'grey', 'eu_listed'].includes(r.risk) && r.instrument === 'none') || r.delayDays > 0)).map((r) => ({ id: r.id, label: r.label, country: r.country, risk: r.risk, instrument: r.instrument, delayDays: r.delayDays }));
  return { rows, matrix, watch };
}
