// R45-E (2026-12-15): what the « Référentiel juridique, fiscal et comptable 2026 » (complement 2/) says of the tax
// regime and of the social contributions of each public, so the existing screens (publics, company file, tax,
// change of structure) show them — « je prends le statut startup, rien n'est renseigné ni le régime ni les
// cotisations ». Codes only here; their texts, with the rates of the référentiel, are i18n regimeGuide.*.
//   Fiscal: F01 IFU, F01AE IFU of the auto-entrepreneur, F02 BNC simplified, F03 real IRG-BIC, F04 real IBS,
//   MICRO the micro-importation (art. 143 LF 2026), ASSO the own rules of associations and cooperatives, NONE a
//   project not yet created, LABEL the label Startup.
//   Social: CASNOS (self-employed, managers not salaried), CASNOS_AE (flat rate of the auto-entrepreneur), CNAS
//   (employees).

// The client's rule (test.txt, 2026-12-14): a startup is at the real regime; with the label, exonerated — 4 years,
// 2 more if the label is renewed (the server keeps the same figures, constants/finTaxRules.js STARTUP_LABEL).
export const STARTUP_LABEL = { years: 4, renewal: 2 };

export const PUBLIC_REGIMES = {
  P01: { fiscal: ['F01AE'], social: ['CASNOS_AE'] },
  P02: { fiscal: ['MICRO'], social: ['CASNOS'] },
  P03: { fiscal: ['F01', 'F03', 'F04'], social: ['CASNOS', 'CNAS'] },
  P04: { fiscal: ['F01', 'F02'], social: ['CASNOS', 'CNAS'] },
  P05: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P06: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P07: { fiscal: ['NONE'], social: [] },
  P08: { fiscal: ['F04', 'LABEL'], social: ['CASNOS', 'CNAS'] },
  P09: { fiscal: ['F04', 'LABEL'], social: ['CASNOS', 'CNAS'] },
  P10: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P11: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P12: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P13: { fiscal: ['F04'], social: ['CASNOS', 'CNAS'] },
  P14: { fiscal: ['F01', 'F03', 'F04'], social: ['CASNOS', 'CNAS'] },
  P15: { fiscal: ['F04'], social: ['CNAS'] },
  P16: { fiscal: ['F02', 'F04'], social: ['CASNOS', 'CNAS'] },
  P17: { fiscal: ['ASSO'], social: ['CNAS'] },
};


/** The text of one fiscal code (F04, LABEL…), with the figures of the label. */
export function fiscalText(t, code) {
  return t(`regimeGuide.fiscal.${code}`, { years: STARTUP_LABEL.years, renewal: STARTUP_LABEL.renewal });
}
