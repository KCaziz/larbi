// Académie FINCLUDIA (2026-12-07, the client: « il faut repartir les formations selon le public, chaque public
// a une formation destinée à lui pour une montée en compétence »). One parcours per public: the six educational
// profiles of P8-17 (EDUCATION_PROFILES) and the ten publics of the business spaces. A parcours is a formation
// of the catalogue at an agreed address (`slug`); until the client publishes it, the screen says it is being
// prepared. The texts (name, contents, certificate) are the client application's, in its three languages.
export const ACADEMY_BUSINESS_TRACKS = [
  { code: 'PUB-01', group: 'entreprise', slug: 'parcours-profession-liberale' },
  { code: 'PUB-02', group: 'entreprise', slug: 'parcours-auto-entrepreneur' },
  { code: 'PUB-03', group: 'entreprise', slug: 'parcours-startup-creation' },
  { code: 'PUB-04', group: 'entreprise', slug: 'parcours-startup' },
  { code: 'PUB-05', group: 'entreprise', slug: 'parcours-micro-entreprise' },
  { code: 'PUB-06', group: 'entreprise', slug: 'parcours-pme' },
  { code: 'PUB-07', group: 'entreprise', slug: 'parcours-pmi' },
  { code: 'PUB-08', group: 'international', slug: 'parcours-micro-importation' },
  { code: 'PUB-09', group: 'international', slug: 'parcours-commerce-international' },
  { code: 'PUB-10', group: 'international', slug: 'parcours-diaspora' },
];

export const ACADEMY_BUSINESS_CODES = ACADEMY_BUSINESS_TRACKS.map((track) => track.code);
