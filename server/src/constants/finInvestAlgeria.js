// test.txt D1 (2026-12-20) — ECR-0379 « Investir en Algérie — préparer les démarches d'investissement »
// (09_FINCLUDIA_Diaspora). Entries: project type, status, region, contribution, documents, country of residence,
// legal form → the path, the pieces to obtain, the people to see (« arbre administratif par projet, sans garantie
// d'éligibilité ; procédure susceptible de modification : à vérifier »).
//
// Built ONLY from the client's « Référentiel Algérie 2026 »: public P14 (diaspora: « Qualification
// nationalité/résidence → mandataire et pièces → secteur/restrictions → AAPI si requis → banque et apports → C-BASE
// → exploitation »), public P15 (foreign investor), its international circuits I01–I04 and its sources S11, S12,
// S17, S19, S20, S23. The land and permit steps of a construction, real-estate or farming project name the
// authority only, never a delay or an amount. Each step, piece and contact is a key: its words are in the screen's
// languages (client/src/i18n: business.invest).

export const INVEST_PROJECT_TYPES = ['construction', 'immobilier', 'agriculture', 'commerce', 'industrie', 'services', 'autre'];
export const INVEST_STATUSES = ['idee', 'preparation', 'en_cours', 'realise'];
// The forms a diaspora investor uses (référentiel P14 « J01 ou J18–J20 selon implantation », and the companies of
// Algerian law an investor may found from abroad).
export const INVEST_FORMS = ['J01', 'J02', 'J03', 'J06', 'J08', 'J09', 'J12', 'J13', 'J18', 'J19', 'J20'];
const COMPANY = ['J02', 'J03', 'J06', 'J08', 'J09'];
const FOREIGN = ['J18', 'J19', 'J20'];
const PERSON = ['J01', 'J12', 'J13'];
const LAND = ['construction', 'immobilier', 'agriculture'];
const BUSINESS = ['commerce', 'industrie', 'services'];

const when = (rule, input) => (typeof rule === 'function' ? rule(input) : true);

// The path, in order. `ref` points to the client's référentiel (checklist action, international circuit, source).
const STEPS = [
  { id: 'residence', ref: 'P14-01', contacts: ['consulat', 'notaire', 'banque'] },
  { id: 'mandataire', ref: 'P14-01', if: (i) => i.paysResidence !== 'DZ', contacts: ['consulat', 'notaire'] },
  { id: 'secteur', ref: (i) => (FOREIGN.includes(i.forme) ? 'I01' : 'P14-02'), contacts: (i) => (FOREIGN.includes(i.forme) ? ['aapi', 'cnrc'] : ['cnrc']) },
  { id: 'aapi', ref: 'I03', contacts: ['aapi'] },
  { id: 'banque', ref: (i) => (FOREIGN.includes(i.forme) ? 'I02' : 'P14-03'), contacts: ['banque'] },
  { id: 'foncier', ref: 'P14-02', if: (i) => LAND.includes(i.typeProjet), contacts: (i) => (i.typeProjet === 'agriculture' ? ['dsa', 'notaire', 'conservation'] : ['notaire', 'conservation']) },
  { id: 'autorisations', ref: 'P14-02', if: (i) => i.typeProjet !== 'immobilier', contacts: (i) => (i.typeProjet === 'construction' ? ['apc'] : i.typeProjet === 'agriculture' ? ['chambre_agriculture', 'dsa'] : i.forme === 'J20' ? ['commerce'] : ['cnrc']) },
  { id: 'creation', ref: 'S19', if: (i) => i.typeProjet !== 'immobilier' || !PERSON.includes(i.forme), contacts: (i) => (COMPANY.includes(i.forme) || FOREIGN.includes(i.forme) ? ['notaire', 'cnrc', 'dgi', 'ons'] : i.forme === 'J12' ? ['anae', 'dgi'] : ['cnrc', 'dgi', 'ons']) },
  { id: 'social', ref: 'P14-08', if: (i) => i.typeProjet !== 'immobilier' || !PERSON.includes(i.forme), contacts: ['casnos', 'cnas'] },
  { id: 'exploitation', ref: 'P14-07', contacts: ['dgi', 'banque'] },
];

// The pieces to obtain, each tied to its step; `if` says when it is asked.
const PIECES = [
  { id: 'passeport', step: 'residence' },
  { id: 'residence_fiscale', step: 'residence', if: (i) => i.paysResidence !== 'DZ' },
  { id: 'procuration', step: 'mandataire', if: (i) => i.paysResidence !== 'DZ' },
  { id: 'code_activite', step: 'secteur' },
  { id: 'actionnariat', step: 'secteur', if: (i) => FOREIGN.includes(i.forme) || COMPANY.includes(i.forme) },
  { id: 'attestation_aapi', step: 'aapi', if: (i) => i.avantages },
  { id: 'liste_biens', step: 'aapi', if: (i) => i.avantages },
  { id: 'origine_fonds', step: 'banque' },
  { id: 'avis_credit', step: 'banque' },
  { id: 'titre_foncier', step: 'foncier', if: (i) => LAND.includes(i.typeProjet) },
  { id: 'certificat_urbanisme', step: 'foncier', if: (i) => i.typeProjet === 'construction' },
  { id: 'permis_construire', step: 'autorisations', if: (i) => i.typeProjet === 'construction' },
  { id: 'carte_agriculteur', step: 'autorisations', if: (i) => i.typeProjet === 'agriculture' },
  { id: 'agrement_activite', step: 'autorisations', if: (i) => BUSINESS.includes(i.typeProjet) || i.typeProjet === 'autre' },
  { id: 'agrement_bureau', step: 'autorisations', if: (i) => i.forme === 'J20' },
  { id: 'statuts', step: 'creation', if: (i) => COMPANY.includes(i.forme) || FOREIGN.includes(i.forme) },
  { id: 'bail_siege', step: 'creation', if: (i) => i.typeProjet !== 'immobilier' },
  { id: 'registre', step: 'creation', if: (i) => i.forme !== 'J12' && i.forme !== 'J20' && (i.typeProjet !== 'immobilier' || !PERSON.includes(i.forme)) },
  { id: 'carte_ae', step: 'creation', if: (i) => i.forme === 'J12' },
  { id: 'nif_nis', step: 'creation', if: (i) => i.typeProjet !== 'immobilier' || !PERSON.includes(i.forme) },
  { id: 'affiliation', step: 'social', if: (i) => i.typeProjet !== 'immobilier' || !PERSON.includes(i.forme) },
];

// Every contact with the référentiel source that names it.
export const INVEST_CONTACTS = {
  consulat: { ref: 'P14-01' },
  notaire: { ref: 'P14-01' },
  aapi: { ref: 'S17', url: 'https://aapi.dz/investissement-etranger-en-algerie/' },
  banque: { ref: 'S23', url: 'https://www.bank-of-algeria.dz/transfert-instruction/' },
  cnrc: { ref: 'S12', url: 'https://sidjilcom.cnrc.dz/web/sidjilcom/-/conditions-et-modalites/2.6' },
  dgi: { ref: 'P14-06', url: 'https://www.mfdgi.gov.dz/' },
  ons: { ref: 'P14-06' },
  casnos: { ref: 'S20', url: 'https://www.casnos.com.dz/' },
  cnas: { ref: 'S21', url: 'https://www.cnas.dz/' },
  anae: { ref: 'S15' },
  apc: { ref: 'P14-02' },
  conservation: { ref: 'P14-02' },
  dsa: { ref: 'P14-02' },
  chambre_agriculture: { ref: 'P14-02' },
  commerce: { ref: 'I01' },
};

// Audit 26/12 (référentiel formes-publics, I01 and I02). Two checks, never an authorisation:
//   I01 — a strategic sector, or import-resale, keeps 51 % of the capital with national residents;
//         elsewhere a 100 % foreign capital is possible.
//   I02 — the transfer guarantee needs an outside financing of at least 25 % of the total cost.
export const NATIONAL_CAPITAL_MIN = 51;
export const OUTSIDE_FINANCING_MIN = 25;

export function investControls(input) {
  const controls = [];
  const state = (value, min) => (value === null || value === undefined ? 'a_renseigner' : value >= min ? 'ok' : 'avertissement');
  if (FOREIGN.includes(input.forme) || input.secteurRestreint) {
    if (input.secteurRestreint) {
      const value = input.capitalNationalPct ?? null;
      controls.push({ ref: 'I01', etat: state(value, NATIONAL_CAPITAL_MIN), valeur: value, seuil: NATIONAL_CAPITAL_MIN });
    } else {
      controls.push({ ref: 'I01', etat: 'libre', valeur: null, seuil: NATIONAL_CAPITAL_MIN });
    }
  }
  if (input.garantieTransfert) {
    const value = input.financementExterieurPct ?? null;
    controls.push({ ref: 'I02', etat: state(value, OUTSIDE_FINANCING_MIN), valeur: value, seuil: OUTSIDE_FINANCING_MIN });
  }
  return controls;
}

/** The path for these entries: steps with their contacts, pieces with their state, and what is still missing. */
export function investPath(input, obtained = {}) {
  const i = { ...input, forme: input.forme ?? 'J01', avantages: Boolean(input.avantages) };
  const resolve = (v) => (typeof v === 'function' ? v(i) : v);
  const steps = STEPS.filter((s) => when(s.if, i)).map((s, index) => ({ id: s.id, ordre: index + 1, ref: resolve(s.ref), interlocuteurs: resolve(s.contacts) }));
  const stepIds = new Set(steps.map((s) => s.id));
  const pieces = PIECES.filter((p) => stepIds.has(p.step) && when(p.if, i)).map((p) => ({ id: p.id, etape: p.step, obtenue: Boolean(obtained[p.id]) }));
  const contacts = [...new Set(steps.flatMap((s) => s.interlocuteurs))].map((id) => ({ id, ...INVEST_CONTACTS[id] }));
  const done = pieces.filter((p) => p.obtenue).length;
  // The pieces the client's rules require before the realisation (FLX-01980 « taux complétude des preuves exigées »).
  return {
    etapes: steps,
    controles: investControls(i),
    pieces,
    interlocuteurs: contacts,
    completude: pieces.length ? Math.round((done / pieces.length) * 100) / 100 : null,
    obtenues: done,
    // The international circuits that apply (client's référentiel I01–I04): the foreign forms, a contribution from abroad.
    circuits: [...(FOREIGN.includes(i.forme) ? ['I01', 'I02'] : []), ...(i.avantages ? ['I03'] : []), ...(FOREIGN.includes(i.forme) || i.forme === 'J02' || i.forme === 'J03' || i.forme === 'J06' ? ['I04'] : [])],
    // « Constituer checklist »: the publics of the référentiel to follow (P14 diaspora; P15 for a foreign form).
    publics: FOREIGN.includes(i.forme) ? ['P14', 'P15'] : ['P14'],
  };
}
