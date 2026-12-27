/**
 * DATA-49 (2026-12-23): what an update changed, field by field — the value before and the value after — for the journal.
 * Only the fields that really changed; a date is written as its ISO text.
 */
const plain = (v) => (v instanceof Date ? v.toISOString() : v === undefined ? null : v);

export function beforeAfter(before, data) {
  const out = {};
  for (const [key, value] of Object.entries(data ?? {})) {
    const a = plain(before?.[key]);
    const b = plain(value);
    if (JSON.stringify(a) !== JSON.stringify(b)) out[key] = { avant: a, apres: b };
  }
  return out;
}
