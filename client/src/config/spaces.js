import { BookOpenCheck, Briefcase, Building2, Factory, FolderKanban, Globe2, Lightbulb, Package, Plane, Rocket, Scale, Ship, Store, UserRound, Wrench } from 'lucide-react';

// R22 (2026-11-29): the three spaces of FINCLUDIA, closed to one another
// (test.txt). Each has its own window and its own menu; the server refuses the
// routes of a space the account has not opened (middleware/spaces.js).
export const SPACES = [
  { key: 'particulier', home: '/app', icon: UserRound },
  { key: 'professionnel', home: '/pro', icon: Briefcase },
  { key: 'international', home: '/international', icon: Globe2 },
  // R42 (2026-12-09, the client: « un espace dédié spécialement » to the project management): open with a
  // business space, on the organisations of every space; each public has its own types and functions there.
  { key: 'projets', home: '/projets', icon: FolderKanban },
  // 2026-12-12 (the client): the accounting firms' space, « un espace à part », opened at registration.
  { key: 'cabinet', home: '/cabinet', icon: BookOpenCheck },
];
export const BUSINESS_SPACES = ['professionnel', 'international'];
export const spaceByKey = (key) => SPACES.find((space) => space.key === key) ?? SPACES[0];

// R27 (2026-12-02): inside the international space, each solution is its own
// access (PUB-08 micro-importation, PUB-09 import-export, PUB-10 diaspora).
export const INTERNATIONAL_SOLUTIONS = ['PUB-08', 'PUB-09', 'PUB-10'];
/** The international solutions an account has opened (the server always says). */
export const userSolutions = (user) => (Array.isArray(user?.solutions) ? user.solutions : []);

/** The spaces an account has opened (the server always says; « particulier » by default). */
export const userSpaces = (user) => (Array.isArray(user?.spaces) && user.spaces.length > 0 ? user.spaces : ['particulier']);
/** The spaces a person can work in: those opened, and the project space once a business space is. */
export const openedSpaces = (user) => {
  const spaces = userSpaces(user);
  return spaces.some((key) => BUSINESS_SPACES.includes(key)) ? [...spaces, 'projets'] : spaces;
};

// The pages of /app every space shares: learning, notifications, the account
// itself. Everything else under /app is the personal budget management.
const COMMON_APP_PAGES = [
  /^\/app\/(formation|apprendre)(\/|$)/,
  /^\/app\/(progression|certificats|notifications|mes-cohortes|partenaire)\/?$/,
  /^\/app\/parametres\/?$/,
  /^\/app\/parametres\/(profil|fincludia|confiance|formations|paiements|premium)\/?$/,
  // 2026-12-15 (the client: « schéma comptable » opened from the auto-entrepreneur space landed in the budget
  // management): the references every space links to keep the menu of the space they were opened from.
  /^\/app\/outils\/(ifu|cnas|casnos|activites|formes|publics|international|pays|scf|scf-officiel|schemas-comptables)\/?$/,
];
export const isCommonAppPage = (pathname) => COMMON_APP_PAGES.some((pattern) => pattern.test(pathname));
// 2026-12-16 (test.txt A2): those references go back to the space they were opened from, not to the budget tools.
export const isSharedReference = (pathname) => COMMON_APP_PAGES.at(-1).test(pathname);

/** The space a page belongs to, or null for a page every space shares. */
export function spaceOfPath(pathname) {
  if (/^\/pro(\/|$)/.test(pathname)) return 'professionnel';
  if (/^\/international(\/|$)/.test(pathname)) return 'international';
  if (/^\/projets(\/|$)/.test(pathname)) return 'projets';
  if (/^\/cabinet(\/|$)/.test(pathname)) return 'cabinet';
  if (isCommonAppPage(pathname)) return null;
  if (/^\/(app|partage)(\/|$)/.test(pathname)) return 'particulier';
  return null;
}

// The last space the person worked in, on this browser: a shared page
// (learning, notifications...) keeps that space's menu around it.
const KEY = 'fincludia.space';
export function rememberedSpace(user) {
  const spaces = openedSpaces(user);
  try {
    const kept = window.localStorage.getItem(KEY);
    if (spaces.includes(kept)) return kept;
  } catch {
    /* private window */
  }
  return spaces[0];
}
export function rememberSpace(key) {
  try {
    window.localStorage.setItem(KEY, key);
  } catch {
    /* private window: the choice lasts as long as the page */
  }
}

/** Where an account goes after signing in: its space, or the choice when it has several. */
export function homeAfterSignIn(user) {
  const spaces = userSpaces(user);
  return spaces.length > 1 ? '/mes-espaces' : spaceByKey(spaces[0]).home;
}

// R25-01 (2026-12-02): each public is its own solution — the account type a
// person registered with names it (same list as the server's
// constants/finPublicModules.js), and the space it lives in is named after it:
// « Diaspora », « Micro-importation », « Profession libérale »...
export const PUBLIC_OF_ACCOUNT_TYPE = {
  'profession-liberale': 'PUB-01',
  'auto-entrepreneur': 'PUB-02',
  // R27: the startup being created, then the operating startup.
  'startup-creation': 'PUB-03',
  startup: 'PUB-04',
  'micro-entreprise': 'PUB-05',
  pme: 'PUB-06',
  pmi: 'PUB-07',
  'micro-importateur': 'PUB-08',
  'import-export': 'PUB-09',
  diaspora: 'PUB-10',
};
const INTERNATIONAL_PUBLICS = ['PUB-08', 'PUB-09', 'PUB-10'];
export const spaceOfPublicKey = (publicKey) => (!publicKey ? null : INTERNATIONAL_PUBLICS.includes(publicKey) ? 'international' : 'professionnel');

// R29 (2026-12-03): each public, its own face (« plus de personnalisation »):
// an icon, and the modules of its space (same list as the server's
// constants/finPublicModules.js PUBLIC_MODULES).
export const PUBLIC_ICONS = {
  'PUB-01': Scale,
  'PUB-02': Wrench,
  'PUB-03': Lightbulb,
  'PUB-04': Rocket,
  'PUB-05': Store,
  'PUB-06': Building2,
  'PUB-07': Factory,
  'PUB-08': Package,
  'PUB-09': Ship,
  'PUB-10': Plane,
};
export const PUBLIC_MODULES = {
  // R42 (2026-12-09): the parts of each public, as the server's modules give them (projects for every public,
  // the patrimony for the diaspora, the debt and its coverage where the public has the debt module).
  'PUB-01': ['sales', 'projects', 'funding', 'accounting'],
  'PUB-02': ['formalities', 'sales', 'projects', 'funding', 'accounting', 'transition'],
  'PUB-03': ['validation', 'investors', 'projects', 'funding'],
  'PUB-04': ['validation', 'investors', 'sales', 'analytics', 'projects', 'funding', 'risks', 'hr', 'payroll', 'accounting'],
  'PUB-05': ['sales', 'stock', 'purchasing', 'projects', 'funding', 'risks', 'hr', 'payroll', 'accounting'],
  'PUB-06': ['sales', 'stock', 'purchasing', 'analytics', 'trade', 'projects', 'funding', 'risks', 'hr', 'payroll', 'accounting'],
  'PUB-07': ['sales', 'stock', 'purchasing', 'analytics', 'production', 'trade', 'projects', 'funding', 'risks', 'hr', 'payroll', 'accounting'],
  'PUB-08': ['trade', 'sales', 'stock', 'projects', 'transition'],
  'PUB-09': ['trade', 'sales', 'stock', 'projects', 'funding', 'accounting'],
  'PUB-10': ['projects', 'patrimony', 'investors', 'funding'],
};

// R28 (2026-12-03): « Tu vois comment la gestion budgétaire et la gestion commune
// sont séparées, c'est la même chose pour chaque type de compte » — each public
// is a window of its own in the space switcher, in this order.
export const PUBLIC_ORDER = Object.values(PUBLIC_OF_ACCOUNT_TYPE);
export const PUBLICS_BY_SPACE = {
  professionnel: PUBLIC_ORDER.filter((key) => spaceOfPublicKey(key) === 'professionnel'),
  international: PUBLIC_ORDER.filter((key) => spaceOfPublicKey(key) === 'international'),
};

/**
 * The publics of a business space this person works in — those of their
 * organisations, of their account type and (international) of the solutions
 * they opened — in the order of PUBLIC_ORDER. `null` stands for organisations
 * created before the publics, shown under the space's own name.
 */
export function publicsOfSpace(user, spaceKey, organisations = []) {
  const keys = new Set();
  for (const org of organisations) {
    const key = org.publicKey ?? null;
    if ((key ? spaceOfPublicKey(key) : 'professionnel') === spaceKey) keys.add(key);
  }
  const own = publicOfUser(user, spaceKey);
  if (own) keys.add(own);
  if (spaceKey === 'international') userSolutions(user).forEach((key) => keys.add(key));
  return [...keys].sort((a, b) => (a === null ? -1 : b === null ? 1 : PUBLIC_ORDER.indexOf(a) - PUBLIC_ORDER.indexOf(b)));
}

/** The public of this person in a business space, from their account type (null otherwise). */
export function publicOfUser(user, spaceKey) {
  const publicKey = PUBLIC_OF_ACCOUNT_TYPE[user?.accountType] ?? null;
  return publicKey && spaceOfPublicKey(publicKey) === spaceKey ? publicKey : null;
}

/** The name of a space for this person: their solution's when they have one there. */
export function spaceName(t, spaceKey, user, publicKey = null) {
  const own = publicKey ?? publicOfUser(user, spaceKey);
  return own ? t(`workspaces.publics.${own}.name`) : t(`workspaces.${spaceKey}.name`);
}
