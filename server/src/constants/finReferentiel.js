// R44-07 (2026-12-12): the client's « Référentiel Algérie 2026 »
// (complement/FINCLUDIA_PRO_Referentiel_Formes_Publics_Fiscal_Social_2026.xlsx), second lot: its 21 publics
// (tab Publics) and the operational checklists of each (tab Checklists, 198 actions). The texts themselves live in
// client/src/data/referentiel/{fr,en,ar}.json; the server only knows the identifiers it keeps a state for.

// Tab « Suivi »: the number of actions of each public; an action is « <public>-<two digits> », P01-01 to P21-10.
export const CHECKLIST_COUNTS = {
  P01: 9, P02: 12, P03: 9, P04: 9, P05: 9, P06: 9, P07: 10, P08: 5, P09: 4, P10: 11, P11: 10,
  P12: 9, P13: 10, P14: 11, P15: 11, P16: 12, P17: 9, P18: 9, P19: 10, P20: 10, P21: 10,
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
  'PUB-01': ['P07'], // profession libérale
  'PUB-02': ['P01'], // auto-entrepreneur
  'PUB-03': ['P08'], // startup en création (porteur de projet)
  'PUB-04': ['P10'], // startup constituée
  'PUB-05': ['P03'], // micro-entreprise / TPE
  'PUB-06': ['P05'], // PME
  'PUB-07': ['P05'], // PMI
  'PUB-08': ['P02'], // micro-importateur
  'PUB-09': ['P13', 'P14'], // import-export
  'PUB-10': ['P15'], // diaspora
};
