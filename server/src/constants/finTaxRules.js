// R24 (2026-11-30, test.txt): « intégrer les liasses fiscales pour chacune des
// catégories, de la profession libérale aux PMI », « les dates et les
// échéances sont incluses dans le cahier des charges ».
//
// The client's referential (« Référentiel unique Professionnels », tabs
// 18_REGLES and 25_PARAMETRES) names the frame, not the figures:
//   - RGL-0041 « Déclarations G12 / G12 bis / G50 / G13 / G8 selon régime et
//     période : checklist du bon formulaire »;
//   - RGL-0042 « Calendrier fiscal, acomptes et échéances : échéancier
//     personnalisé »; PARM-007 « sans règle : événement à vérifier »;
//   - RGL-0035 / 0036 / 0037 / 0072 / 0111: IFU, BNC simplified regime of the
//     liberal professions (G13), real regime of the companies;
//   - DEC-001: no fiscal amount is computed from a rule the client has not
//     confirmed.
// So the calendar below is a DEFAULT written from the public calendar of the
// DGI, shown « à vérifier » until the administration confirms FISC-001 (the
// calendar) and FISC-002 (the forms by regime) in the regulatory window. No tax
// is ever computed here: the annual return lays out the figures of the books.

// R45 (2026-12-15, référentiel 2026 F01–F04): `irg` is the real regime of a natural person (F03, IRG-BIC: G11, no IBS),
// `reel` the real regime of a company (F04, IBS).
export const TAX_REGIMES = ['ifu', 'bnc', 'irg', 'reel'];

// The regime by default, from the public of the organisation (it is declared
// on the company file and can be changed there).
export const DEFAULT_REGIME_OF_PUBLIC = {
  'PUB-01': 'bnc', // profession libérale
  'PUB-02': 'ifu', // auto-entrepreneur
  'PUB-03': null, // project in preparation: nothing to declare yet
  'PUB-04': 'reel', // startup
  'PUB-05': 'ifu', // micro-entreprise (IFU below the threshold, else real)
  'PUB-06': 'reel', // PME
  'PUB-07': 'reel', // PMI
  // MI-11 (2026-12-27, correctifs micro-importation): the micro-importer pays the IFU (0.5 %) at customs, trip by
  // trip; no VAT on its sales, the VAT paid at purchase is a cost. Its G n°12 rows are a check, not a second IFU.
  'PUB-08': 'ifu',
  'PUB-09': 'reel',
  'PUB-10': 'reel',
};

export const TAX_RULE_KEYS = { calendar: 'FISC-001', forms: 'FISC-002' };

// `onResult`: the payment of the tax on the result (IBS, IFU) — exonerated while a label Startup runs, the
// declaration itself staying due (R45-E).
// `due`: { kind: 'monthly', day } = the day of the month after the period;
// { kind: 'quarterly', day } = the day of the month after the quarter;
// { kind: 'annual', month, day, next } = a date of the year (`next`: of the
// year after the one declared). `employer`: only for an organisation with
// staff on its payroll. `form`: the form of the DGI series G, shown as is.
export const TAX_OBLIGATIONS = [
  // R45 (2026-12-15): the calendar of the « Référentiel juridique, fiscal et comptable 2026 » (F01 to F04 and the
  // transversal calendar). `creation`: once, `days` after the start of the activity (G8: 30 days from the legal
  // trigger — trade register, professional card, AE card). `notFirstYear`: not due the year the activity starts
  // (IFU: « première année : seule déclaration définitive IFU et paiement, sans G12 »). `optional`: only if the
  // person chose it (IFU paid in instalments); `conditional`: only if the organisation is liable (training tax).
  { key: 'G8', form: 'G n°8', regimes: ['ifu', 'bnc', 'irg', 'reel'], due: { kind: 'creation', days: 30 } },
  { key: 'G50', form: 'G n°50', regimes: ['irg', 'reel'], due: { kind: 'monthly', day: 20 } },
  { key: 'G50T', form: 'G n°50', regimes: ['bnc'], due: { kind: 'quarterly', day: 20 } },
  { key: 'G50TER', form: 'G n°50 ter', regimes: ['ifu'], employer: true, due: { kind: 'quarterly', day: 20 } },
  { key: 'IBS-AC1', onResult: true, form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 3, day: 20 } },
  { key: 'IBS-AC2', onResult: true, form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 6, day: 20 } },
  { key: 'IBS-AC3', onResult: true, form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 11, day: 20 } },
  { key: 'LIASSE', form: 'G n°4', regimes: ['reel'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  { key: 'IBS-SOLDE', onResult: true, form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 5, day: 20, next: true } },
  { key: 'G11', form: 'G n°11', regimes: ['irg'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  // BNC (F02): « IRG : acomptes aux 20 mars et 20 juin, solde au 20 mai suivant ».
  { key: 'IRG-AC1', onResult: true, form: 'G n°50', regimes: ['bnc'], due: { kind: 'annual', month: 3, day: 20 } },
  { key: 'IRG-AC2', onResult: true, form: 'G n°50', regimes: ['bnc'], due: { kind: 'annual', month: 6, day: 20 } },
  { key: 'IRG-SOLDE', onResult: true, form: 'G n°50', regimes: ['bnc'], due: { kind: 'annual', month: 5, day: 20, next: true } },
  { key: 'G13', form: 'G n°13', regimes: ['bnc'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  { key: 'G1', form: 'G n°1', regimes: ['bnc'], due: { kind: 'annual', month: 6, day: 30, next: true } },
  { key: 'G12', onResult: true, notFirstYear: true, form: 'G n°12', regimes: ['ifu'], due: { kind: 'annual', month: 6, day: 30 } },
  // « 50 % à G12 puis 25 % du 1er au 15 septembre et 25 % du 1er au 15 décembre ».
  { key: 'IFU-FR2', onResult: true, notFirstYear: true, optional: true, form: 'G n°12', regimes: ['ifu'], due: { kind: 'annual', month: 9, day: 15 } },
  { key: 'IFU-FR3', onResult: true, notFirstYear: true, optional: true, form: 'G n°12', regimes: ['ifu'], due: { kind: 'annual', month: 12, day: 15 } },
  { key: 'G12BIS', onResult: true, form: 'G n°12 bis', regimes: ['ifu'], due: { kind: 'annual', month: 1, day: 20, next: true } },
  // test.txt I.2 (the client, 2026-12-16): « 30 jours après l'année pour les déclarations annuelles » — the 30th of January.
  { key: 'DAS', form: 'DAS (CNAS)', regimes: ['ifu', 'bnc', 'irg', 'reel'], employer: true, due: { kind: 'annual', month: 1, day: 30, next: true } },
  { key: 'G29', form: 'G n°29', regimes: ['ifu', 'bnc', 'irg', 'reel'], employer: true, due: { kind: 'annual', month: 4, day: 30, next: true } },
  // « Formation et apprentissage : déclaration et paiement au 20 suivant semestre si assujetti ».
  { key: 'TFP', form: 'Formation / apprentissage', regimes: ['ifu', 'bnc', 'irg', 'reel'], employer: true, conditional: true, due: { kind: 'semiannual', day: 20 } },
  { key: 'CNRC', form: 'CNRC', regimes: ['reel'], due: { kind: 'annual', month: 7, day: 31, next: true } },
];

// TST-00073, TST-00093 (24/12): the official site where each deadline is filed or read. A default of ours
// (the home page of each administration), to be confirmed; a deeper link can replace it without other change.
export const OFFICIAL_SOURCES = { dgi: 'https://www.mfdgi.gov.dz/', casnos: 'https://www.casnos.dz/', cnas: 'https://www.cnas.dz/', cnrc: 'https://www.cnrc.dz/' };
// TST-00087 (24/12): what a regulated practitioner owes its professional order, kept apart from the taxes.
// A default list (the usual obligations of an order), with no date computed: each order fixes its own; to be confirmed.
export const ORDINAL_OBLIGATIONS = ['inscription', 'cotisation', 'assurance_rcp', 'formation_continue', 'deontologie'];
export const SOURCE_OF_OBLIGATION = { DAS: 'cnas', CNRC: 'cnrc' };
export const sourceOf = (key) => SOURCE_OF_OBLIGATION[key] ?? 'dgi';

// The annual return each regime prepares from the books.
export const RETURN_OF_REGIME = { reel: 'liasse', irg: 'liasse', bnc: 'g13', ifu: 'g12' };

// R45-E (2026-12-15, test.txt): « [les startups] sont de fait au régime du réel ; si elles ont un label elles sont
// exonérées de tout cela » — and the référentiel: « Startup IFU : 4 ans + 2 si renouvellement », « déclarations
// même si exonération conditionnelle ». So a startup is at the real regime; with the label, the tax on its result
// is exonerated for 4 years from the day the label was obtained, 2 more if it is renewed; its declarations, its
// books and its social contributions stay due. Rule as the client gave it, to confirm with the DGI.
export const STARTUP_LABEL = { years: 4, renewalYears: 2 };

// The codes of the référentiel (« Référentiel juridique, fiscal et comptable 2026 », F01–F04, social charges) each
// regime refers to: the client shows their rates (i18n regimeGuide.*), nothing is computed from them here.
// 2026-12-20 — référentiel 2026 F04, IBS « taux de droit commun »: 19 % production de biens, 23 % bâtiment, travaux
// publics, hydraulique et tourisme, 26 % autres activités; « 3 acomptes de 30 % aux 20 mars, juin et novembre ».
export const IBS_RATES = { production: 0.19, btph_tourisme: 0.23, autres: 0.26 };
export const IBS_ACTIVITIES = Object.keys(IBS_RATES);
export const IBS_INSTALMENT_SHARE = 0.3;

export const FISCAL_CODE_OF_REGIME = { ifu: 'F01', bnc: 'F02', irg: 'F03', reel: 'F04' };
