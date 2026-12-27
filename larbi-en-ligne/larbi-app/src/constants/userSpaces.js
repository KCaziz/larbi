// R22 (2026-11-29): the three spaces of FINCLUDIA (test.txt, decided with the
// client): each is closed to the others and keeps its own data.
//   - particulier:   personal budget management (the /app window);
//   - professionnel: liberal professions, auto-entrepreneurs, start-ups,
//                    micro-enterprises, SMEs/SMIs (publics PUB-01 to PUB-07);
//   - international: diaspora, international trade and micro-importation
//                    (publics PUB-08 to PUB-10).
// An account opens one space at registration (its account type says which);
// opening another one is reserved to premium accounts.
// 2026-12-12 (the client): « un espace dédié pour les comptables et les experts
// comptables pour traiter leurs clients, c'est un espace à part » — the
// accounting firms' space, opened at registration by the « comptable » type.
// Its data are the firm's (services/finAccountingFirm.service.js), reached
// through the partners' routes, always under a client's mandate.
export const USER_SPACES = ['particulier', 'professionnel', 'international', 'cabinet'];
export const BUSINESS_SPACES = ['professionnel', 'international'];

export const PUBLICS_OF_SPACE = {
  professionnel: ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07'],
  international: ['PUB-08', 'PUB-09', 'PUB-10'],
};

/** The space an organisation belongs to: by its public (none → professionnel). */
// R27 (2026-12-02): inside the international space, each solution is its own
// access: micro-importation, import-export and diaspora are different offers
// (the client), not one shared right.
export const INTERNATIONAL_SOLUTIONS = PUBLICS_OF_SPACE.international;

export const spaceOfPublic = (publicKey) => (PUBLICS_OF_SPACE.international.includes(publicKey) ? 'international' : 'professionnel');

// Which space a route under /api/fin belongs to, by its first segment.
// Business: the organisations and the professionals' forum.
// Common: what an account has whatever its space (notifications, learning,
// privacy and devices, the partners' space, reference lists).
// Everything else is the personal budget management: refused by default to an
// account that has not opened the personal space.
const BUSINESS_SEGMENTS = new Set(['entreprise', 'forum']);
const COMMON_SEGMENTS = new Set(['notifications', 'formation', 'passeport', 'missions', 'confiance', 'mes-cohortes', 'partenaire', 'references', 'devises', 'parcours', 'academie']);
// Inside the business routes, what an account reaches before it has the
// space: its organisations and the invitations it received (accepting one
// opens the space of that organisation).
// 27/12: and the accounting firms' invitations waiting for it (the list only; answering needs the organisation).
const BUSINESS_OPEN_PATHS = [/^\/entreprise\/organisations\/?$/, /^\/entreprise\/invitations\//, /^\/entreprise\/cabinets\/invitations\/?$/];

/** 'particulier' | 'business' | null (common) for a path relative to /api/fin. */
export function spaceOfFinPath(path) {
  const segment = String(path ?? '').split('/').filter(Boolean)[0] ?? '';
  if (BUSINESS_SEGMENTS.has(segment)) return BUSINESS_OPEN_PATHS.some((pattern) => pattern.test(path)) ? null : 'business';
  if (COMMON_SEGMENTS.has(segment)) return null;
  return 'particulier';
}
