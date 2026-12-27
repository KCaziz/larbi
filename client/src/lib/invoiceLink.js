/**
 * R63-04 (MI-17): the address of the invoice editor opened from a client, a lot or a trip of this space, with the
 * place to come back to (the current page and its filters). Only the references given are carried.
 */
export function invoiceFrom(refs) {
  const here = `${window.location.pathname}${window.location.search}`;
  const base = window.location.pathname.replace(/^(\/[^/]+).*$/, '$1');
  const q = new URLSearchParams({ nouveau: 'invoice', ...Object.fromEntries(Object.entries(refs).filter(([, v]) => v)), retour: here });
  return `${base}/ventes?${q.toString()}`;
}
