/**
 * 2026-12-20 — a CSV cell opened by a spreadsheet must never start a formula (« =HYPERLINK(…) » typed as a label would
 * run in Excel). A text starting with = + @, a tab or a carriage return, or « - » followed by something other than a
 * number, gets a leading apostrophe. Amounts (« -1200.00 », « -1 200,00 ») are left as they are.
 */
export function neutralise(text) {
  const s = String(text);
  return /^[=+@\t\r]/.test(s) || /^-(?![\d\s.,]*$)/.test(s) ? `'${s}` : s;
}
