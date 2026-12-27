// SRV-0092 (2026-12-24): « qualité et provenance » — one vocabulary for where every value comes from, whatever the
// module wrote. The modules keep their own words (the client's sources and statuses of the socle, the valuation modes of
// the diaspora, the wealth statuses); PROVENANCE_MAP says what each of them means in the four uniform words:
//   declare  — typed by the person, nobody checked it;
//   importe  — read from a file, a document, a bank or a partner;
//   verifie  — checked against an official or verified source;
//   calcule  — derived by the platform from other values.
// A fictional value (simulation) has no provenance: it is never a fact (null). A new word in any vocabulary without its
// line here fails tests/consistency/provenance.test.js.
import { DATA_SOURCES, DATA_STATUSES } from './finData.js';
import { VALUATION_MODES } from './finDiaspora.js';
import { WEALTH_STATUSES } from './finWealth.js';

export const PROVENANCES = ['declare', 'importe', 'verifie', 'calcule'];

export const PROVENANCE_MAP = {
  source: { manual: 'declare', imported: 'importe', document: 'importe', partner: 'importe', computed: 'calcule' },
  status: { real: 'declare', declared: 'declare', imported: 'importe', computed: 'calcule', fictional: null, official: 'verifie', to_confirm: 'declare' },
  valuationMode: { declared: 'declare', estimated: 'calcule', verified: 'verifie' },
  wealthStatus: { real: 'declare', declared: 'declare', official: 'verifie' },
};

export const PROVENANCE_VOCABULARIES = { source: DATA_SOURCES, status: DATA_STATUSES, valuationMode: VALUATION_MODES, wealthStatus: WEALTH_STATUSES };

/**
 * The uniform provenance of a row. A check wins (official, verified), then a fictional value has none, then the source
 * says how the value entered, then the status. Undefined when the row says nothing about it.
 */
export function provenanceOf(row = {}) {
  if (row.status === 'official' || row.valuationMode === 'verified') return 'verifie';
  if (row.status === 'fictional') return null;
  if (row.source && row.source in PROVENANCE_MAP.source) return PROVENANCE_MAP.source[row.source];
  if (row.status && row.status in PROVENANCE_MAP.status) return PROVENANCE_MAP.status[row.status];
  if (row.valuationMode && row.valuationMode in PROVENANCE_MAP.valuationMode) return PROVENANCE_MAP.valuationMode[row.valuationMode];
  return undefined;
}
