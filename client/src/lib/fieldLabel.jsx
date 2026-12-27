// R30 (2026-12-03): « je veux que dans chaque formulaire il n'y ait plus de
// parenthèses : mets le texte entre parenthèses dans un survol ». The label of
// a field says what to type; its explanation waits behind a « ? » (hover, or
// focus with the keyboard / a tap on a phone). A short qualifier — a unit, «
// facultatif » — stays visible, without the brackets, as a discreet tag: a
// unit hidden in a bubble would be typed wrong.
const TRAILING = /^([\s\S]*?\S)\s*[(（]([^()（）]+)[)）]\s*$/;
const SHORT = (text) => text.length <= 18 && text.trim().split(/\s+/).length <= 2;

export function splitLabel(text) {
  if (typeof text !== 'string') return null;
  const match = TRAILING.exec(text);
  if (!match) return null;
  return { label: match[1], extra: match[2].trim() };
}

export function LabelHint({ text }) {
  return (
    <span className="label-hint" tabIndex={0} role="note" aria-label={text} data-hint={text}>
      ?
    </span>
  );
}

// 27/12 (règle 4 du client) : « jamais un libellé de champ ne doit dépasser les 35 caractères ; sinon, un « ? »
// pour plus d'informations ». A longer label keeps its first words — up to « : », « — » or the first comma when
// they come soon enough, else up to a word — and its whole text goes behind the « ? ».
export const LABEL_MAX = 35;
const cap = (s) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
export function shortenLabel(text) {
  if (typeof text !== 'string') return null;
  // A unit at the end — « (DZD) », « (%) » — stays with the label and is not counted.
  const unitAt = /\s*\(([^()]{1,6})\)$/.exec(text.trim());
  const unit = unitAt ? ` (${unitAt[1]})` : '';
  const clean = (unitAt ? text.trim().slice(0, unitAt.index) : text).trim();
  if (clean.length <= LABEL_MAX) return null;
  for (const sep of [' : ', ' — ', ' – ', ', ', ' : ', '؛ ', '، ']) {
    const at = clean.indexOf(sep);
    if (at >= 8 && at <= LABEL_MAX) return { label: `${clean.slice(0, at).trim()}${unit}`, extra: cap(clean.slice(at + sep.length).trim()) };
  }
  const words = clean.split(/\s+/);
  let head = '';
  for (const w of words) {
    if ((head ? `${head} ${w}` : w).length > LABEL_MAX - 1) break;
    head = head ? `${head} ${w}` : w;
  }
  if (!head) head = clean.slice(0, LABEL_MAX - 1);
  return { label: `${head.replace(/[\s,;:—–-]+$/, '')}…${unit}`, extra: clean };
}

/** A label's text, with what was in brackets as a tag (short) or a « ? » bubble (an explanation). */
export function fieldLabel(text) {
  const parts = splitLabel(text);
  const long = shortenLabel(parts ? parts.label : text);
  if (long) {
    const extra = parts && !SHORT(parts.extra) ? `${long.extra} (${parts.extra})` : long.extra;
    return (
      <span className="label-text">
        {long.label} <LabelHint text={extra} />
        {parts && SHORT(parts.extra) ? (
          <>
            {' '}
            <span className="label-tag">{parts.extra}</span>
          </>
        ) : null}
      </span>
    );
  }
  if (!parts) return text;
  // 2026-12-20 (the client): « facultatif » stays on the right of the label, never under it — one span, so a label
  // laid out in a column (the text, then its field) keeps its text and its tag on the same line.
  return (
    <span className="label-text">
      {parts.label}{' '}
      {SHORT(parts.extra) ? <span className="label-tag">{parts.extra}</span> : <LabelHint text={parts.extra} />}
    </span>
  );
}
