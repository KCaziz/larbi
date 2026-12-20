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

/** A label's text, with what was in brackets as a tag (short) or a « ? » bubble (an explanation). */
export function fieldLabel(text) {
  const parts = splitLabel(text);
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
