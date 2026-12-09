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

// 2026-12-09 (the client: « il y aurait eu une erreur dans le choix des parcours »). Each public's parcours
// follows section 5 of the pedagogical referential (FINCLUDIA Referentiel Pedagogique.docx, « Parcours
// personnalisés par public cible »): its recommended level, its core modules and its certification. The modules
// are the lessons of the thematic formations imported from that same referential (migration
// 20261202120000_fin_academy), so a public's parcours is the ordered list of the thematic formations holding its
// core modules. A module the referential gives only « si applicable » / « selon activité » is not listed.
const F = {
  fondamentaux: 'academy-fondamentaux-budget-rsilience', // BUD
  banque: 'academy-banque-inclusion', // BNK
  investissement: 'academy-investissement-marchs', // INV
  independants: 'academy-professionnels-indpendants', // PRO, LIB, AE
  startup: 'academy-entrepreneuriat-startup', // START
  entreprise: 'academy-finance-dentreprise-pme-pmi', // BUS
  economie: 'academy-conomie', // ECO
  diaspora: 'academy-diaspora-finance', // DIA
  microImport: 'academy-micro-importation', // MI
  international: 'academy-commerce-international', // TR
  remuneration: 'academy-rmunration-fiscalit-zakat-finance-responsable', // SAL, TAX, ETH, ESG
};
export const ACADEMY_PATHS = {
  // Lycéen, N0-N1: BUD-01→03, BUD-07→08, BNK-01→02, BNK-06, ECO-01, ECO-03, INV-01, INV-06.
  LYC: { niveau: 'N0-N1', formations: [F.fondamentaux, F.banque, F.economie, F.investissement] },
  // Étudiant, N1: BUD, BNK, ECO, INV ; SAL-01.
  ETU: { niveau: 'N1', formations: [F.fondamentaux, F.banque, F.economie, F.investissement, F.remuneration] },
  // Jeune actif / premier emploi, N1-N2: BUD-01→12, BNK-02→06, ECO-03, ECO-05, INV-01→04.
  JAC: { niveau: 'N1-N2', formations: [F.fondamentaux, F.banque, F.economie, F.investissement] },
  // Salarié, N2: BUD, BNK-03→07, INV-01→12, ECO ; SAL-01, TAX-01.
  SAL: { niveau: 'N2', formations: [F.fondamentaux, F.banque, F.investissement, F.economie, F.remuneration] },
  // Épargnant débutant, N1-N3: BUD-05,10→12, INV-01→12, BNK-05→06, ECO-03,05.
  EPG: { niveau: 'N1-N3', formations: [F.investissement, F.fondamentaux, F.banque, F.economie] },
  // Profession libérale, N2-N4: PRO-01→11, LIB-01→06, BNK-03→07, BUS-01→05 ; TAX-01.
  'PUB-01': { niveau: 'N2-N4', formations: [F.independants, F.banque, F.entreprise, F.remuneration] },
  // Auto-entrepreneur, N2-N3: PRO-01→11, AE-01→08, BNK-03→07 ; TAX-01.
  'PUB-02': { niveau: 'N2-N3', formations: [F.independants, F.banque, F.remuneration] },
  // Startuppeur / fondateur, N2-N4: START-01→10, BUS-02→06, BUS-12, ECO-08, BNK-04.
  'PUB-03': { niveau: 'N2-N4', formations: [F.startup, F.entreprise, F.economie, F.banque] },
  // Startup en croissance, N3-N5: START-04→10, BUS-01→14, ECO-08→10.
  'PUB-04': { niveau: 'N3-N5', formations: [F.startup, F.entreprise, F.economie] },
  // Micro-entreprise, N2-N4: PRO-01→11, BUS-01→08, BUS-12→13, BNK-04→05.
  'PUB-05': { niveau: 'N2-N4', formations: [F.independants, F.entreprise, F.banque] },
  // Dirigeant PME, N3-N5: BUS-01→14, ECO-02→10, BNK-04→05 ; TAX-01, ESG-01.
  'PUB-06': { niveau: 'N3-N5', formations: [F.entreprise, F.economie, F.banque, F.remuneration] },
  // Dirigeant PMI / industrie, N3-N5: BUS-01→14 (focus BUS-08→11), ECO-08→10 ; TAX-01, ESG-01.
  'PUB-07': { niveau: 'N3-N5', formations: [F.entreprise, F.economie, F.remuneration] },
  // Micro-importateur, N3-N4: AE-01→08, MI-01→08, TR-01→08, PRO-03→07.
  'PUB-08': { niveau: 'N3-N4', formations: [F.microImport, F.international, F.independants] },
  // Importateur / exportateur (« Commerce international avancé »), N4-N5: TR-01→12, ECO-07→10, BUS-03→06, BUS-12.
  'PUB-09': { niveau: 'N4-N5', formations: [F.international, F.economie, F.entreprise] },
  // Diaspora, N2-N4: DIA-01→08, BUD-12, BNK-03→06, INV-01→12, ECO-07.
  'PUB-10': { niveau: 'N2-N4', formations: [F.diaspora, F.investissement, F.banque, F.fondamentaux, F.economie] },
};
