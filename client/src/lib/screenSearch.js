// Screen search (2026-12-08): one matcher for every window — the budget
// application (with its registry config/searchScreens.js), the professional
// and international spaces, Gestion commune, the Académie and the
// administration (their own menus). Local and instant: nothing is sent.
//
// What it forgives: case, accents (« tresorerie » finds « Trésorerie »), Arabic
// short vowels, the order of the words (« facture vente » finds « Ventes et
// factures »), a word started but not finished (« compta »), and one wrong
// letter in a word of four letters or more (« inventiare »). Every word typed
// must be found; the best matches come first.

export function normalize(text = '') {
  return String(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ًͯ-ْٰ]/g, '')
    .replace(/[’'`´\-_/().,;:!?«»"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const words = (text) => normalize(text).split(' ').filter(Boolean);

// At most one edit (substitution, insertion, deletion, or two swapped letters)?
function withinOneEdit(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

// How well one typed word matches one word of a screen (0: not at all).
function wordScore(token, word) {
  if (word === token) return 4;
  if (word.startsWith(token)) return 3;
  if (token.length >= 3 && word.includes(token)) return 2;
  if (token.length >= 4) {
    // A typo in a whole word, or in the beginning of a longer word.
    if (withinOneEdit(token, word) || withinOneEdit(token, word.slice(0, token.length))) return 1;
  }
  return 0;
}

// Small words that say nothing about the screen sought (« bulletin de paie »).
const STOP_WORDS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'un', 'une', 'et', 'a', 'au', 'aux', 'en', 'pour', 'mon', 'ma', 'mes', 'ou', 'the', 'of', 'to', 'my', 'and', 'for', 'a', 'an', 'in', 'ال', 'في', 'من']);

const bestIn = (token, list) => list.reduce((best, word) => Math.max(best, wordScore(token, word)), 0);

/**
 * screens: [{ to, label, section?, keywords?: string[], alt?: string[] }]
 * (`alt`: the same label in other languages, so the French word finds the
 * screen whatever language the interface speaks). Returns the matching
 * screens, best first, at most `limit`.
 */
export function matchScreens(query, screens, limit = 8) {
  const q = normalize(query);
  const all = q.split(' ').filter(Boolean);
  const meaningful = all.filter((token) => !STOP_WORDS.has(token));
  const tokens = meaningful.length > 0 ? meaningful : all;
  if (q.length < 2 || tokens.length === 0) return [];
  const seen = new Set();
  const scored = [];
  for (const screen of screens) {
    if (!screen?.to || seen.has(screen.to)) continue;
    const label = normalize(screen.label);
    const labelWords = label.split(' ');
    const otherWords = [...(screen.alt ?? []).flatMap(words), ...(screen.keywords ?? []).flatMap(words), ...words(screen.section ?? '')];
    let total = 0;
    let found = true;
    for (const token of tokens) {
      const inLabel = bestIn(token, labelWords);
      const elsewhere = bestIn(token, otherWords);
      const score = Math.max(inLabel * 3, elsewhere * 2);
      if (score === 0) {
        found = false;
        break;
      }
      total += score;
    }
    if (!found) continue;
    if (label.startsWith(q)) total += 30;
    else if (label.includes(q)) total += 15;
    seen.add(screen.to);
    scored.push({ screen, total });
  }
  return scored
    .sort((a, b) => b.total - a.total || a.screen.label.length - b.screen.label.length)
    .slice(0, limit)
    .map((entry) => entry.screen);
}

// The screens of a window, from the sections its sidebar shows (and its foot
// links), with optional keywords by entry key.
export function screensFromSections(sections, { foot = [], keywords = {}, alt = () => [] } = {}) {
  const list = sections.flatMap((section) =>
    section.entries.filter((entry) => entry.to).map((entry) => ({ to: entry.to, label: entry.label, section: section.title, keywords: keywords[entry.key] ?? [], alt: alt(entry) })),
  );
  for (const entry of foot) if (entry.to) list.push({ to: entry.to, label: entry.label, section: '', keywords: keywords[entry.key] ?? [], alt: alt(entry) });
  return list;
}

// Arrow keys inside a results panel: from the field, ↓ goes to the first
// result; between results ↑/↓ move; ↑ from the first goes back to the field.
export function moveInPanel(event, panel, input) {
  if (!panel || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
  const items = [...panel.querySelectorAll('a[href], button.global-search-item')];
  if (items.length === 0) return;
  event.preventDefault();
  const index = items.indexOf(document.activeElement);
  if (event.key === 'ArrowDown') items[index < 0 ? 0 : Math.min(index + 1, items.length - 1)].focus();
  else if (index <= 0) input?.focus();
  else items[index - 1].focus();
}
