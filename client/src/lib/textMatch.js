// Accent- and case-insensitive "contains" over a few text fields (empty query = match).
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export const matches = (query, ...fields) => {
  const q = fold(query).trim();
  return !q || fields.some((f) => fold(f).includes(q));
};
