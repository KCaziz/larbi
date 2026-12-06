import { useEffect } from 'react';

// « Quand je clique sur un bouton, la page défile jusqu'au résultat » (SUIVI_RECETTE R3-05, R18), once for
// the whole application instead of page by page.
//
// R33 (client, 2026-12-05): « chaque bouton doit être relié à la section qu'il déclenche : si je clique sur
// Enveloppe, je veux arriver directement au formulaire — et ce pour tous les boutons qui déclenchent un
// formulaire, un scénario ou n'importe quel nouvel élément ». What failed before:
//   - a form that loads its lists first shows a spinner (`role="status"`): the page scrolled to the
//     spinner and stopped watching before the form came — loaders are now ignored;
//   - a panel that is not a <form> (a proposal, a scenario, a result) was never aimed at — any new block
//     the button makes appear now counts;
//   - the first thing seen was taken at once — the page now waits for the new content to settle (a short
//     pause without change) and goes to the most meaningful part: a form first, then a panel, then a
//     message.
//   - the watch started after React had already shown the new content (see the capture phase below):
//     every button that opens something at once was missed — now every one is followed.
// Nothing moves when what appeared is already in sight; tabs, toggles and menus never move the page; the
// smooth scroll gives way to `prefers-reduced-motion`; the bar fixed at the top never covers what is shown.
const WATCH_MS = 2500;
const SETTLE_MS = 180;
const FORM = 'form, fieldset, [role="dialog"], [data-reveal]';
const PANEL = 'section, article, details[open], table, [class*="form"], [class*="proposal"], [class*="panel"], [class*="result"], [class*="scenario"], [class*="allocation"], [class*="card"]';
const MESSAGE = '[role="status"], [role="alert"], .form-status, .form-error';
const LOADER = '.loading-state, [aria-busy="true"]';
const FIELD = 'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])';
// Buttons that switch a view rather than create something: they never move the page.
const SWITCHES = '[role="tab"], [aria-pressed], [aria-selected], [aria-haspopup], [role="tablist"] *, nav *, [data-no-reveal], [data-no-reveal] *';

const topBar = () => document.querySelector('.app-topbar, .shared-topbar')?.getBoundingClientRect().height ?? 0;
const viewHeight = () => window.innerHeight || document.documentElement.clientHeight;

const fullyVisible = (element) => {
  const box = element.getBoundingClientRect();
  return box.top >= topBar() && box.bottom <= viewHeight();
};

// A popover, a tooltip, a toast: floating, never something to scroll to.
const floating = (element) => {
  if (element.closest('[role="tooltip"], [role="menu"], [role="listbox"], .toast')) return true;
  const position = window.getComputedStyle(element).position;
  return position === 'fixed' || position === 'absolute' || position === 'sticky';
};

function reveal(element, { focusField }) {
  if (!element.isConnected) return;
  if (!fullyVisible(element)) {
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const bar = topBar();
    const box = element.getBoundingClientRect();
    const room = viewHeight() - bar;
    // A block taller than the screen shows from its top; a smaller one, centred.
    const offset = box.height > room * 0.8 ? 16 : Math.max(16, (room - box.height) / 2);
    window.scrollTo({ top: Math.max(0, window.scrollY + box.top - bar - offset), behavior: calm ? 'auto' : 'smooth' });
  }
  if (focusField) element.querySelector?.(FIELD)?.focus({ preventScroll: true });
}

// What a new node brings, and how much it matters: 3 a form, 2 a panel, 1 a message, 0 nothing.
function candidateOf(node, { submit }) {
  if (!(node instanceof Element) || node.matches(LOADER) || node.closest(LOADER)) return null;
  if (floating(node)) return null;
  const pick = (selector) => (node.matches(selector) ? node : [...node.querySelectorAll(selector)].find((found) => !found.closest(LOADER)) ?? null);
  const message = pick(MESSAGE);
  if (submit) return message && !message.matches(LOADER) ? { element: message, rank: 1 } : null;
  const form = pick(FORM);
  if (form) return { element: form, rank: 3 };
  const panel = pick(PANEL);
  if (panel) return { element: panel, rank: 2 };
  // Any other new block of some size (a list of results, a chart).
  if (node.getBoundingClientRect().height >= 48) return { element: node, rank: 2 };
  if (message && !message.matches(LOADER)) return { element: message, rank: 1 };
  return null;
}

export function useRevealOnAction() {
  useEffect(() => {
    let observer = null;
    let stopTimer = null;
    let settleTimer = null;
    let best = null;
    const stop = () => {
      observer?.disconnect();
      observer = null;
      clearTimeout(stopTimer);
      clearTimeout(settleTimer);
      best = null;
    };
    const settle = () => {
      const chosen = best;
      stop();
      if (chosen) requestAnimationFrame(() => reveal(chosen.element, { focusField: chosen.rank === 3 }));
    };

    const onClick = (event) => {
      const button = event.target instanceof Element ? event.target.closest('button, [role="button"]') : null;
      const main = document.querySelector('main');
      if (!button || !main || !main.contains(button) || button.disabled || button.matches(SWITCHES)) return;
      const submit = button.type === 'submit';
      stop();
      const consider = (candidate) => {
        if (!candidate || candidate.element.contains(button)) return;
        if (!best || candidate.rank > best.rank) best = candidate;
        clearTimeout(settleTimer);
        // A form is what was asked for: no need to wait longer than the content takes to settle.
        settleTimer = setTimeout(settle, SETTLE_MS);
      };
      observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
          // A part shown by an attribute (`hidden` removed, <details open>).
          if (!submit && mutation.type === 'attributes' && mutation.target instanceof Element && !mutation.target.hidden && mutation.target.matches(`${FORM}, ${PANEL}`)) {
            consider({ element: mutation.target, rank: mutation.target.matches(FORM) ? 3 : 2 });
          }
          for (const node of mutation.addedNodes) consider(candidateOf(node, { submit }));
        }
      });
      observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
      stopTimer = setTimeout(() => (best ? settle() : stop()), WATCH_MS);
    };

    // Capture phase: the watch must start BEFORE React handles the click. React 18 commits a click's
    // update in a microtask that runs as soon as its own listener returns — a person's click (not a
    // script's) — so a form that opens at once was already in the page when a bubbling listener started
    // to watch: only the forms that load first (the envelope) were ever reached (R33, client 2026-12-06).
    document.addEventListener('click', onClick, true);
    return () => {
      document.removeEventListener('click', onClick, true);
      stop();
    };
  }, []);
}
