// 2026-12-20 (the client): « dans tous les forms je veux une mention des champs manquants, pas seulement « Complétez
// les champs obligatoires » : une couleur qui change sur les champs ou un indicateur visuel ». Three ways a field is
// flagged, all through `aria-invalid="true"` (index.css colours the field and its label, and adds a « ! » mark):
// - a form that knows its missing fields marks them itself (markMissing, by element id — the identity steps);
// - the server refused the body (« Invalid input: a, b.c »): the controls of the form last sent whose name or id ends
//   with those fields are marked (markServerFields, called by api.js);
// - a form refused on the browser's side with a « fill in » message: its empty fields that are not optional are
//   marked (the submit listener below).
// A flag goes away as soon as the field is typed in.

const OPTIONAL = /facultati|optionnel|optional|اختياري/i;
// A refusal that asks to fill something in (fr, en, ar) — not « mot de passe trop court ».
const FILL_IN = /remplir|remplissez|obligatoire|renseign|compl[ée]t|indiquez|choisissez|saisissez|manqu|required|fill in|missing|enter |choose|complete|يرجى|إلزامي|املأ|أكمل|اختر|أدخل/i;

let lastForm = null;

const controlsOf = (root) => [...root.querySelectorAll('input, select, textarea')].filter((el) => !el.disabled && el.type !== 'hidden' && el.type !== 'submit' && el.type !== 'button' && el.offsetParent !== null);

function labelText(el) {
  const field = el.closest('.form-field, label');
  const own = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
  return `${own?.textContent ?? ''} ${field?.textContent ?? ''} ${el.getAttribute('aria-label') ?? ''}`;
}

const isEmpty = (el) => (el.type === 'checkbox' ? false : el.type === 'radio' ? false : String(el.value ?? '').trim() === '');

function flag(el) {
  if (!el) return;
  el.setAttribute('aria-invalid', 'true');
  el.dataset.missing = '1';
}

/** Marks these elements (or element ids) as missing; the first one is scrolled into view. */
export function markMissing(root, targets) {
  const scope = root ?? document;
  const elements = targets.map((target) => (typeof target === 'string' ? scope.querySelector(`#${CSS.escape(target)}`) ?? document.getElementById(target) : target)).filter(Boolean);
  elements.forEach(flag);
  elements[0]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  return elements.length;
}

/** Clears every flag of a form (before a new check). */
export function clearMissing(root) {
  (root ?? document).querySelectorAll('[data-missing]').forEach((el) => {
    el.removeAttribute('aria-invalid');
    delete el.dataset.missing;
  });
}

/** The server named the refused fields: mark the matching controls of the form last sent. */
export function markServerFields(fields) {
  const root = lastForm && document.body.contains(lastForm) ? lastForm : null;
  if (!root || fields.length === 0) return 0;
  const controls = controlsOf(root);
  const found = new Set();
  for (const path of fields) {
    const last = path.split('.').filter((part) => !/^\d+$/.test(part)).pop();
    if (!last) continue;
    for (const el of controls) {
      const name = el.getAttribute('name') ?? '';
      const id = el.id ?? '';
      if (name === last || name.endsWith(`.${last}`) || id === last || id.endsWith(`-${last}`) || id.endsWith(`-${last.toLowerCase()}`)) found.add(el);
    }
  }
  return markMissing(root, [...found]);
}

/** The fields of a server message « Invalid input: a, b.c ». */
export const fieldsOfMessage = (message) => (/^Invalid (input|query): /.test(message ?? '') ? message.replace(/^Invalid (input|query): /, '').split(', ').filter((f) => f && f !== 'body' && f !== 'query') : []);

function checkRefusedForm(form) {
  const alert = [...form.querySelectorAll('[role="alert"], .form-status-error')].find((el) => el.offsetParent !== null && FILL_IN.test(el.textContent ?? ''));
  if (!alert) return;
  const empty = controlsOf(form).filter((el) => isEmpty(el) && !OPTIONAL.test(labelText(el)));
  if (empty.length > 0) markMissing(form, empty);
}

let installed = false;
export function installMissingFieldMarks() {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      lastForm = form;
      // A form in steps checks its own fields (StepForm).
      if (form.dataset.ownCheck) return;
      clearMissing(form);
      // After React has shown its refusal.
      setTimeout(() => checkRefusedForm(form), 80);
    },
    true,
  );
  const unflag = (event) => {
    const el = event.target;
    if (!(el instanceof Element)) return;
    if (el.dataset?.missing) {
      el.removeAttribute('aria-invalid');
      delete el.dataset.missing;
    }
    // A radio group is flagged as a whole.
    const group = el.closest('[role="radiogroup"][data-missing]');
    if (group) {
      group.removeAttribute('aria-invalid');
      delete group.dataset.missing;
    }
  };
  document.addEventListener('input', unflag, true);
  document.addEventListener('change', unflag, true);
}
