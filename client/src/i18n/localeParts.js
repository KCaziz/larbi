// 2026-12-12: which texts form the « extra » part of a language — the
// administration and the professional spaces, that a visitor of the public
// site never opens (~45 % of the texts). Used by vite.config.js to cut each
// locale file in two, and by i18n/index.js to know which missing text to fetch.
export const LOCALE_PART_PREFIX = 'locale-part:';

const EXTRA = /^(business|admin|partnerPortal|firm|investors|projectsSpace|startupModel)[A-Za-z]*$/;
// Inside an extra section, what a public page shows too: the home page's
// orbit of spaces names the professional publics.
const KEPT_IN_CORE = ['business.org.publics'];

const keptPath = (key) => KEPT_IN_CORE.find((path) => key === path || key.startsWith(`${path}.`));

/** Whether a text key (« admin.users.title ») belongs to the extra part. */
export const isExtraKey = (key) => EXTRA.test(String(key).split('.')[0]) && !keptPath(String(key));

const get = (object, path) => path.split('.').reduce((node, part) => node?.[part], object);
function put(object, path, value) {
  const parts = path.split('.');
  let node = object;
  for (const part of parts.slice(0, -1)) node = node[part] ??= {};
  node[parts.at(-1)] = value;
}

export function splitLocale(texts) {
  const core = {};
  const extra = {};
  for (const [key, value] of Object.entries(texts)) (EXTRA.test(key) ? extra : core)[key] = value;
  for (const path of KEPT_IN_CORE) {
    const value = get(texts, path);
    if (value !== undefined) put(core, path, value);
  }
  return { core, extra };
}
