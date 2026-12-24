// Thin fetch wrapper around the Express API.
// - `credentials: 'include'` sends the httpOnly session cookie the server sets.
// - Non-2xx responses and network failures both throw ApiError, so callers
//   handle one error shape. `status === 0` means "server unreachable".
// - `details` carries structured info the server chose to expose (e.g. the
//   list of missing items when publication is refused).
// The base URL is same-origin `/api` (Vite proxy in dev, reverse proxy in
// production) unless VITE_API_URL says otherwise.
import { fieldsOfMessage, markServerFields } from './missingFields.js';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// P13-05: the organisation of the business space (lib/organisation.js).
const ORGANISATION_KEY = 'fincludia.organisation';
// R22: and the space the page belongs to (`X-Espace`): the professional and
// the international spaces each have their own organisations.
// R24: an accounting firm keeps a client's books from its own space. While its
// page of a client's accounting is open, the organisation's routes are asked
// for that client, through the firm (the server checks the mandate each time).
let firmContext = null;
export function setFirmContext(context) {
  firmContext = context;
}
// Cleared only by the page that set it: the page of the next client may already have set its own.
export function clearFirmContext(context) {
  if (firmContext === context) firmContext = null;
}

// The reading language, so the server names the official categories in it (2026-12-03).
function languageHeader() {
  if (typeof document === 'undefined') return {};
  const lang = (document.documentElement.lang || 'fr').slice(0, 2);
  return lang === 'fr' ? {} : { 'X-Lang': lang };
}

function organisationHeader(path) {
  if (!path.startsWith('/fin/entreprise')) return {};
  // R28: the space switcher lists the organisations of EVERY space.
  if (path.startsWith('/fin/entreprise/organisations?toutes')) return {};
  if (firmContext) return { 'X-Cabinet': firmContext.spaceId, 'X-Organisation': firmContext.businessId };
  const where = typeof window !== 'undefined' ? window.location.pathname : '';
  const space = /^\/international(\/|$)/.test(where) ? 'international' : /^\/pro(\/|$)/.test(where) ? 'professionnel' : null;
  // R42 (2026-12-09): the project space works on the organisations of every space — no space, no public window.
  if (/^\/projets(\/|$)/.test(where)) {
    try {
      const id = window.localStorage.getItem(`${ORGANISATION_KEY}.projets`) || window.localStorage.getItem(ORGANISATION_KEY);
      return id ? { 'X-Organisation': id } : {};
    } catch {
      return {};
    }
  }
  const headers = space ? { 'X-Espace': space } : {};
  try {
    const id = window.localStorage.getItem(`${ORGANISATION_KEY}${space === 'international' ? '.international' : ''}`);
    if (id) headers['X-Organisation'] = id;
    // R29: the public window (lib/organisation.js).
    const publicKey = space ? window.localStorage.getItem(`fincludia.public${space === 'international' ? '.international' : ''}`) : null;
    if (publicKey) headers['X-Public'] = publicKey;
  } catch {
    /* private window: the server takes the person's own organisation */
  }
  return headers;
}

export class ApiError extends Error {
  constructor(status, message, details, reference = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
    // 2026-12-10: the reference the server gave its answer (X-Reference), to find it in its journal.
    this.reference = reference;
  }
}

// 2026-12-10 (the client: « une erreur est survenue », lenteurs et bugs en ligne): what the person met is told to
// the server's journal of incidents (administration), at most once a minute for one address and one status. Never
// the reports themselves, never a refusal that says what to do (4xx): only what nobody would otherwise see.
const reported = new Map();
function reportIncident(kind, method, path, status, durationMs, reference) {
  if (typeof window === 'undefined' || path.startsWith('/incidents')) return;
  const key = `${method} ${path.split('?')[0]} ${status}`;
  if (Date.now() - (reported.get(key) ?? 0) < 60_000) return;
  reported.set(key, Date.now());
  const body = { kind, method, route: path, status, durationMs: Math.round(durationMs), reference, page: window.location.pathname };
  fetch(`${BASE_URL}/incidents`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
}
// A host that restarts the application, or a network that drops for a moment, answers 502 / 503 / 504 or nothing:
// a reading is simply asked again once, a little later, before anything is shown.
const TRANSIENT = [0, 502, 503, 504];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Said after every successful write, for what only needs to know that
// something changed (the count beside « Aujourd'hui », 2026-11-17). Unlike
// `fin:data-changed`, nobody reloads on it straight away.
export const WRITE_DONE_EVENT = 'fincludia:write-done';

// `idempotencyKey` and `ifMatch` (P13-05, DEC-005): sent as the headers of the same names.
async function request(path, options = {}) {
  const method = options.method ?? 'GET';
  const started = typeof performance === 'undefined' ? Date.now() : performance.now();
  const elapsed = () => (typeof performance === 'undefined' ? Date.now() : performance.now()) - started;
  try {
    return await send(path, options);
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    if (method === 'GET' && TRANSIENT.includes(err.status) && !options.signal?.aborted && !options.retried) {
      await wait(800);
      if (!options.signal?.aborted) return request(path, { ...options, retried: true });
    }
    // 2026-12-20: the fields the server refused are flagged in the form that was sent (lib/missingFields.js).
    if (method !== 'GET' && (err.status === 400 || err.status === 422) && typeof document !== 'undefined') markServerFields(fieldsOfMessage(err.message));
    if (err.status === 0 || err.status >= 500) reportIncident(err.status === 0 ? 'network' : 'client', method, path, err.status, elapsed(), err.reference);
    throw err;
  }
}

async function send(path, { method = 'GET', body, signal, idempotencyKey, ifMatch } = {}) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      credentials: 'include',
      // R11-16: always the server's answer of now, never one kept by the
      // browser or by a cache on the way (the host's nginx did keep them).
      cache: 'no-store',
      // FormData sets its own multipart boundary header.
      headers: {
        ...(body === undefined || isForm ? {} : { 'Content-Type': 'application/json' }),
        ...(typeof window === 'undefined' ? {} : organisationHeader(path)),
        ...languageHeader(),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...(ifMatch !== undefined && ifMatch !== null ? { 'If-Match': String(ifMatch) } : {}),
      },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Network error');
  }

  if (method !== 'GET' && response.ok && typeof window !== 'undefined') window.dispatchEvent(new Event(WRITE_DONE_EVENT));
  if (response.status === 204) return null;

  let data = null;
  try {
    data = await response.json();
  } catch {
    // Non-JSON body (e.g. a proxy error page): fall through with data = null.
  }

  if (!response.ok) {
    throw new ApiError(response.status, data?.error?.message ?? response.statusText, data?.error?.details, data?.error?.reference ?? response.headers.get('X-Reference'));
  }
  return data;
}

// 2026-12-05 (client: « en cliquant plusieurs fois ça m'a généré plusieurs
// flux »): the SAME write (method, address, body) while it is still on its way
// is never sent a second time — the second click gets the first answer. A
// different write, or the same one once answered, goes through as usual.
const inFlight = new Map();
function once(method, path, body, options) {
  readsInFlight.clear();
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (isForm) return request(path, { ...options, method, body });
  const key = `${method} ${path} ${body === undefined ? '' : JSON.stringify(body)}`;
  if (inFlight.has(key)) return inFlight.get(key);
  const pending = request(path, { ...options, method, body })
    .catch((err) => {
      // TST-00050 (2026-12-22): network down or server unavailable → the write is kept as a local draft, replayed on request.
      if (err instanceof ApiError && (err.status === 0 || err.status === 503)) keepDraft(method, path, body, options);
      throw err;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

const DRAFTS_KEY = 'fincludia.drafts';
export const DRAFTS_EVENT = 'fincludia:drafts';
function readDrafts() {
  try {
    return JSON.parse(window.localStorage.getItem(DRAFTS_KEY) || '[]');
  } catch {
    return [];
  }
}
function writeDrafts(list) {
  try {
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(DRAFTS_EVENT));
  } catch {
    // Storage full or blocked: the draft is simply not kept.
  }
}
function keepDraft(method, path, body, options) {
  if (typeof window === 'undefined' || !path.startsWith('/fin/')) return;
  const key = options?.idempotencyKey ?? (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : String(Date.now()));
  const list = readDrafts();
  const same = JSON.stringify([method, path, body]);
  if (list.some((d) => JSON.stringify([d.method, d.path, d.body]) === same)) return;
  writeDrafts([...list, { method, path, body, key, at: new Date().toISOString() }].slice(-20));
}
export const pendingDrafts = () => (typeof window === 'undefined' ? [] : readDrafts());
export const discardDrafts = () => writeDrafts([]);
// Replays each draft with its original idempotency key: a write the server already took is not applied twice.
export async function replayDrafts() {
  const left = [];
  let done = 0;
  for (const draft of readDrafts()) {
    try {
      await send(draft.path, { method: draft.method, body: draft.body, idempotencyKey: draft.key });
      done += 1;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 0 || err.status === 503)) left.push(draft);
    }
  }
  writeDrafts(left);
  return { done, left: left.length };
}

// 2026-12-08 (« Aujourd'hui » read twice at once: by the sidebar for its count
// and by the page): the SAME reading asked again while the first is still on
// its way shares that first answer instead of making the server compute it
// twice. Each caller keeps its own cancellation. Any write forgets what is on
// its way, so a reading asked after a change is always a fresh one.
const readsInFlight = new Map();
const abortError = () => new DOMException('Aborted', 'AbortError');
function sharedGet(path, options = {}) {
  const { signal, ...rest } = options;
  if (Object.keys(rest).length > 0) return request(path, options);
  const headers = typeof window === 'undefined' ? {} : organisationHeader(path);
  const key = `${path} ${JSON.stringify(headers)} ${JSON.stringify(languageHeader())}`;
  let pending = readsInFlight.get(key);
  if (!pending) {
    pending = request(path).finally(() => {
      if (readsInFlight.get(key) === pending) readsInFlight.delete(key);
    });
    readsInFlight.set(key, pending);
  }
  if (!signal) return pending;
  if (signal.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError());
    signal.addEventListener('abort', onAbort, { once: true });
    pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

export const api = {
  get: (path, options) => sharedGet(path, options),
  post: (path, body, options) => once('POST', path, body, options),
  put: (path, body, options) => once('PUT', path, body, options),
  patch: (path, body, options) => once('PATCH', path, body, options),
  delete: (path, options) => once('DELETE', path, options?.body, options),
  // Sends one file in the multipart field "file".
  upload: (path, file, options) => {
    const form = new FormData();
    // Text fields go BEFORE the file (multipart readers see them first).
    Object.entries(options?.fields ?? {}).forEach(([key, value]) => form.append(key, value));
    form.append('file', file);
    readsInFlight.clear();
    return request(path, { ...options, method: 'POST', body: form });
  },
  // GETs a stored file (a receipt, the scan of an invoice) with the headers of the page — the
  // organisation above all, which a bare link would not send — and opens it in a new tab.
  async openFile(path) {
    const response = await fetch(`${BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', headers: { ...organisationHeader(path), ...languageHeader() } });
    if (!response.ok) throw new ApiError(response.status, response.statusText);
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  // POSTs JSON and returns the answer as a file (Blob), e.g. a generated Excel
  // workbook. Errors throw ApiError, like every other call.
  async download(path, body) {
    let response;
    try {
      response = await fetch(`${BASE_URL}${path}`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      throw new ApiError(0, 'Network error');
    }
    if (!response.ok) {
      let data = null;
      try {
        data = await response.json();
      } catch {
        /* not JSON */
      }
      throw new ApiError(response.status, data?.error?.message ?? response.statusText, data?.error?.details);
    }
    return response.blob();
  },
  // R24: GETs a file (a CSV export) with the same headers as every other call.
  async getFile(path) {
    let response;
    try {
      response = await fetch(`${BASE_URL}${path}`, { credentials: 'include', cache: 'no-store', headers: typeof window === 'undefined' ? {} : { ...organisationHeader(path), ...languageHeader() } });
    } catch {
      throw new ApiError(0, 'Network error');
    }
    if (!response.ok) throw new ApiError(response.status, response.statusText);
    return response.blob();
  },
};

// Maps an ApiError to an i18n key, so no server (English) message is ever
// shown to the user. Callers can pass status-specific overrides.
export function errorKey(err, overrides = {}) {
  const status = err instanceof ApiError ? err.status : -1;
  // P10-06: two refusals that say what to do, wherever they happen.
  const reason = err instanceof ApiError ? err.details?.reason : null;
  if (reason === 'oneScreen') return 'errors.oneScreen';
  // complement 3: a firm that requires two-factor sign-in.
  if (reason === 'mfaRequiredByFirm') return 'errors.mfaRequiredByFirm';
  if (reason === 'mfaOwnFirst') return 'firm.mfa.ownFirst';
  // complement 3: the fees in the firm's own books.
  if (reason === 'noFirmBooks' || reason === 'nothingToInvoice' || reason === 'feesUnknown') return `firm.books.errors.${reason}`;
  // R25-01: a module that is not part of the organisation's public.
  if (reason === 'moduleNotForPublic') return 'errors.moduleNotForPublic';
  // SRV-0165: a module the platform switched off for now.
  if (reason === 'moduleSwitchedOff') return 'errors.moduleSwitchedOff';
  // R27: an account type of a space that is not open; a closed international solution.
  if (reason === 'typeOtherSpace') return 'errors.typeOtherSpace';
  if (reason === 'solutionClosed') return 'errors.solutionClosed';
  // R29: two budgets over the same days never share a name.
  if (reason === 'budgetNameTaken') return 'errors.budgetNameTaken';
  // P12-03: a second account of one's own needs a subscription too.
  if (reason === 'subscriptionRequired') return err.details?.feature === 'accounts' ? 'errors.subscriptionAccounts' : 'errors.subscriptionRequired';
  if (overrides[status]) return overrides[status];
  if (status === 0) return 'errors.network';
  if (status === 400) return 'errors.invalid';
  if (status === 403) return 'errors.forbidden';
  if (status === 404) return 'errors.notFound';
  if (status === 409) return 'errors.conflict';
  if (status === 422) return 'errors.refused';
  if (status === 413) return 'errors.fileTooLarge';
  if (status === 415) return 'errors.fileUnsupported';
  if (status === 429) return 'errors.tooMany';
  // Falling all the way through to "errors.generic" hides which status and
  // server message actually caused it — logged in dev only (never to the
  // person, and never a 401, which is the routine "please log in" case) so
  // the next report of "generic error" can be traced to a real cause.
  if (import.meta.env.DEV && status !== 401) {
    // eslint-disable-next-line no-console
    console.error(`[api] Unmapped error status ${status}: ${err?.message}`, err?.details);
  }
  return 'errors.generic';
}
