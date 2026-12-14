// R44-07 (2026-12-12): the client's « Référentiel Algérie 2026 » — the publics and the operational checklists of
// each. R45-0 (2026-12-14): renumbered to the client's « Référentiel juridique, fiscal et comptable 2026 »
// (complement 2/): 17 publics P01–P17; the workbook's 198 actions are carried over to them, merged where two
// former publics became one (181 actions). The texts live in client/src/data/referentiel/{fr,en,ar}.json; the
// server only knows the identifiers it keeps a state for.

// The number of actions of each public; an action is « <public>-<two digits> », P01-01 to P17-14.
export const CHECKLIST_COUNTS = {
  P01: 9, P02: 12, P03: 9, P04: 10, P05: 15, P06: 9, P07: 8, P08: 5, P09: 11,
  P10: 10, P11: 9, P12: 10, P13: 11, P14: 11, P15: 18, P16: 10, P17: 14,
};
export const REFERENTIEL_PUBLICS = Object.keys(CHECKLIST_COUNTS);

// « Une entreprise peut cumuler une forme, une taille, un label et une activité internationale » (tab Publics):
// several publics may be retained at once — bounded so the screen stays readable.
export const MAX_CHECKLIST_PUBLICS = 6;

// Column « État »: « À faire » (no entry stored), done, or not applicable — « N/A si non applicable, avec motif ».
export const CHECKLIST_STATES = ['a_faire', 'fait', 'na'];

/** Whether an action identifier exists in the référentiel (P05-09 yes, P05-10 no). */
export function isChecklistAction(id) {
  const match = /^(P\d\d)-(\d\d)$/.exec(String(id));
  if (!match) return false;
  const count = CHECKLIST_COUNTS[match[1]];
  const rank = Number(match[2]);
  return Boolean(count) && rank >= 1 && rank <= count;
}

// The publics of the référentiel an organisation starts with, from its FINCLUDIA public (constants/finPublicModules.js).
// A default only: the holder changes them on the company file.
export const DEFAULT_REFERENTIEL_PUBLICS = {
  'PUB-01': ['P04'], // profession libérale
  'PUB-02': ['P01'], // auto-entrepreneur
  'PUB-03': ['P08'], // startup en création
  'PUB-04': ['P09'], // startup en exploitation / label
  'PUB-05': ['P03'], // micro-entreprise / TPE
  'PUB-06': ['P05'], // PME
  'PUB-07': ['P06'], // PMI industrielle
  'PUB-08': ['P02'], // micro-importateur
  'PUB-09': ['P12', 'P13'], // import-export
  'PUB-10': ['P14'], // diaspora
};

// R45-0: the publics of the workbook (0.7.0) -> those of the new référentiel, to carry over a choice already made.
export const LEGACY_PUBLICS = {
  P01: 'P01', P02: 'P02', P03: 'P03', P04: 'P05', P05: 'P05', P06: 'P05', P07: 'P04', P08: 'P07', P09: 'P07', P10: 'P09',
  P11: 'P10', P12: 'P11', P13: 'P12', P14: 'P13', P15: 'P14', P16: 'P15', P17: 'P15', P18: 'P15', P19: 'P16', P20: 'P17', P21: 'P17',
};
