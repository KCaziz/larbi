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

export const TAX_REGIMES = ['ifu', 'bnc', 'reel'];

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
  'PUB-08': 'reel',
  'PUB-09': 'reel',
  'PUB-10': 'reel',
};

export const TAX_RULE_KEYS = { calendar: 'FISC-001', forms: 'FISC-002' };

// `due`: { kind: 'monthly', day } = the day of the month after the period;
// { kind: 'quarterly', day } = the day of the month after the quarter;
// { kind: 'annual', month, day, next } = a date of the year (`next`: of the
// year after the one declared). `employer`: only for an organisation with
// staff on its payroll. `form`: the form of the DGI series G, shown as is.
export const TAX_OBLIGATIONS = [
  { key: 'G50', form: 'G n°50', regimes: ['reel', 'bnc'], due: { kind: 'monthly', day: 20 } },
  { key: 'G50TER', form: 'G n°50 ter', regimes: ['ifu'], employer: true, due: { kind: 'quarterly', day: 20 } },
  { key: 'IBS-AC1', form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 3, day: 20 } },
  { key: 'IBS-AC2', form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 6, day: 20 } },
  { key: 'IBS-AC3', form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 11, day: 20 } },
  { key: 'LIASSE', form: 'G n°4 / G n°11', regimes: ['reel'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  { key: 'IBS-SOLDE', form: 'G n°50', regimes: ['reel'], due: { kind: 'annual', month: 5, day: 20, next: true } },
  { key: 'G13', form: 'G n°13', regimes: ['bnc'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  { key: 'G1', form: 'G n°1', regimes: ['bnc'], due: { kind: 'annual', month: 4, day: 30, next: true } },
  { key: 'G12', form: 'G n°12', regimes: ['ifu'], due: { kind: 'annual', month: 6, day: 30 } },
  { key: 'G12BIS', form: 'G n°12 bis', regimes: ['ifu'], due: { kind: 'annual', month: 1, day: 20, next: true } },
  { key: 'DAS', form: 'DAS (CNAS)', regimes: ['reel', 'bnc', 'ifu'], employer: true, due: { kind: 'annual', month: 1, day: 31, next: true } },
  { key: 'CNRC', form: 'CNRC', regimes: ['reel'], due: { kind: 'annual', month: 7, day: 31, next: true } },
];

// The annual return each regime prepares from the books.
export const RETURN_OF_REGIME = { reel: 'liasse', bnc: 'g13', ifu: 'g12' };
