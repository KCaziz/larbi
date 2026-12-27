import { currentRequest } from './techRequestContext.js';

// 2026-12-27 (/admin/incidents, « les requêtes de base les plus lentes »): every query the database answers is timed. Its
// time is added to the answer it belongs to (so a slow answer says how much of it was the database) and to the statistics
// of its text. The text is the one Prisma sends, with « ? » in place of every value: no personal data is ever kept. Held in
// memory since the server started (or since « Remettre à zéro »), at most MAX_KEYS different queries.

export const MAX_KEYS = 500;
const MAX_TEXT = 400;

let stats = new Map();
let since = Date.now();

/** One line, the lists of « ? » of any length folded into one, at most 400 characters. */
export function normalizeQuery(sql) {
  return String(sql ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\(\s*\?(\s*,\s*\?)*\s*\)/g, '(?…)')
    .replace(/\(\?…\)(\s*,\s*\(\?…\))+/g, '(?…), …')
    .trim()
    .slice(0, MAX_TEXT);
}

/** The Prisma « query » event: never throws, never slows the query it watches. */
export function onQuery(event) {
  try {
    const ms = Number(event?.duration);
    if (!Number.isFinite(ms) || ms < 0) return;
    const store = currentRequest();
    if (store) {
      store.dbQueries += 1;
      store.dbMs += ms;
    }
    const text = normalizeQuery(event.query);
    if (!text) return;
    let row = stats.get(text);
    if (!row) {
      if (stats.size >= MAX_KEYS) return;
      row = { count: 0, totalMs: 0, maxMs: 0 };
      stats.set(text, row);
    }
    row.count += 1;
    row.totalMs += ms;
    if (ms > row.maxMs) row.maxMs = ms;
  } catch {
    // A lost measure is a lost measure.
  }
}

const SORTS = {
  total: (a, b) => b.totalMs - a.totalMs,
  max: (a, b) => b.maxMs - a.maxMs,
  moyenne: (a, b) => b.totalMs / b.count - a.totalMs / a.count,
  appels: (a, b) => b.count - a.count,
};

/** The queries that cost the most, sorted by total time (or max, average, calls). */
export function slowQueries({ sort = 'total', limit = 30 } = {}) {
  const key = Object.hasOwn(SORTS, sort) ? sort : 'total';
  const rows = [...stats.entries()].map(([texte, r]) => ({ texte, ...r }));
  const totalMs = rows.reduce((s, r) => s + r.totalMs, 0);
  const round = (v) => Math.round(v * 10) / 10;
  return {
    depuis: new Date(since),
    tri: key,
    suivies: stats.size,
    plein: stats.size >= MAX_KEYS,
    appels: rows.reduce((s, r) => s + r.count, 0),
    totalMs: round(totalMs),
    requetes: rows
      .sort(SORTS[key])
      .slice(0, Math.min(Math.max(Number(limit) || 30, 1), 100))
      .map((r) => ({
        texte: r.texte,
        appels: r.count,
        totalMs: round(r.totalMs),
        moyenneMs: round(r.totalMs / r.count),
        maxMs: round(r.maxMs),
        part: totalMs > 0 ? Math.round((r.totalMs / totalMs) * 1000) / 1000 : null,
      })),
  };
}

export function resetQueryStats() {
  stats = new Map();
  since = Date.now();
}
