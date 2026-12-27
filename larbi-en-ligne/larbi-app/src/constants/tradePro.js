/**
 * plan.txt, lot L0 (2026-12-24): the international-trade file of FINCLUDIA PRO, from the cahier « Paiements, Garanties et
 * Commerce International » (commerce inter/…xlsx). The app is the COMPANY's tool: a decision of the bank, the tax office or
 * the customs is received with its proof, never made here, and no bank order is ever sent from here.
 *
 * Circuits (sheet Orientation): free transfer import of goods (TLI) or services (TLS), repatriation of an export of goods
 * (RBE) or services (RSE), documentary credit import / export (CDI / CDE), documentary collection import / export (RDI / RDE).
 */
export const TRADE_CIRCUITS = ['TLI', 'TLS', 'RBE', 'RSE', 'CDI', 'CDE', 'RDI', 'RDE'];
export const TRADE_NATURES = ['goods', 'services'];
// SOC-F014: the special regimes are out of the circuit (micro-importation has its own module already).
export const SPECIAL_REGIMES = ['none', 'hydrocarbons', 'capital'];
export const IMPORT_CIRCUITS = ['TLI', 'TLS', 'CDI', 'RDI'];
export const EXPORT_CIRCUITS = ['RBE', 'RSE', 'CDE', 'RDE'];
export const SERVICE_CIRCUITS = ['TLS', 'RSE'];
// Sheet Orientation: the circuits open to a direction and a nature (a documentary credit or collection is for goods).
export function circuitsFor(direction, nature) {
  const side = direction === 'export' ? EXPORT_CIRCUITS : IMPORT_CIRCUITS;
  return side.filter((c) => (nature === 'services' ? SERVICE_CIRCUITS.includes(c) : !SERVICE_CIRCUITS.includes(c)));
}

/**
 * SOC-F024, sheet « États et transitions »: nine independent axes. Each lists its states, the first is where a file starts
 * (the tax axis starts « not_applicable » on an export, REG-09), and the moves allowed from each state.
 */
export const TRADE_AXES = {
  file: { start: 'draft', next: { draft: ['qualified', 'cancelled'], qualified: ['in_progress', 'cancelled'], in_progress: ['to_regularise', 'closable', 'cancelled'], to_regularise: ['in_progress', 'closable'], closable: ['closed', 'to_regularise'] } },
  domiciliation: { start: 'none', next: { none: ['requested', 'dispensed'], requested: ['visaed', 'refused'], refused: ['requested'] } },
  tax: { start: 'to_compute', next: { to_compute: ['declared', 'exempt'], declared: ['paid'], paid: ['controlled', 'gap'], gap: ['paid', 'controlled'], controlled: ['visaed'], visaed: ['gap'] } },
  instrument: { start: 'none', next: { none: ['requested'], requested: ['issued', 'cancelled'], issued: ['amended', 'used', 'expired', 'cancelled'], amended: ['amended', 'used', 'expired', 'cancelled'], used: ['settled'] } },
  documents: { start: 'missing', next: { missing: ['received'], received: ['examined'], examined: ['compliant', 'discrepant'], discrepant: ['reserves_lifted', 'refused'], reserves_lifted: ['compliant'] } },
  realisation: { start: 'planned', next: { planned: ['shipped', 'service_done'], shipped: ['received'], service_done: ['received'] } },
  finance: { start: 'unpaid', next: { unpaid: ['partial', 'paid'], partial: ['paid', 'overpaid', 'returned'], paid: ['overpaid', 'returned'], overpaid: ['paid'], returned: ['unpaid', 'partial'] } },
  clearance: { start: 'not_due', next: { not_due: ['due', 'dispensed'], due: ['cleared', 'to_regularise'], to_regularise: ['due', 'cleared'] } },
  guarantee: { start: 'none', next: { none: ['requested'], requested: ['issued', 'cancelled'], issued: ['reduced', 'extended', 'called', 'released'], reduced: ['reduced', 'extended', 'called', 'released'], extended: ['reduced', 'extended', 'called', 'released'], called: ['paid', 'extended', 'released', 'issued'], paid: ['reduced', 'extended', 'called', 'released'] } },
};
export const AXIS_KEYS = Object.keys(TRADE_AXES);
export const statesOf = (axis) => [...new Set([TRADE_AXES[axis].start, 'not_applicable', ...Object.keys(TRADE_AXES[axis].next), ...Object.values(TRADE_AXES[axis].next).flat()])];
// The moves that record a decision of the bank, the tax office or the customs: they need its external reference (D2).
export const EXTERNAL_STATES = {
  domiciliation: ['visaed', 'dispensed', 'refused'],
  tax: ['paid', 'visaed', 'exempt'],
  instrument: ['issued', 'amended', 'settled'],
  documents: ['compliant', 'discrepant', 'refused'],
  clearance: ['cleared', 'dispensed'],
  guarantee: ['issued', 'reduced', 'extended', 'paid', 'released'],
};
// The axes the company moves itself (an internal decision); the others are recorded from a proof.
export const FILE_FUNCTIONS = ['preparer', 'controller', 'tax', 'compliance', 'finance', 'auditor'];
// Who may check a task besides the owner and the finance manager: the dossier function that matches its actor.
export const VERIFY_FUNCTIONS = ['controller', 'tax', 'compliance', 'finance'];
// The organisation roles that may always check (sheet Habilitations: « Titulaire / direction », « Contrôleur opérations »).
export const VERIFY_ROLES = ['owner', 'finance_manager'];

// The eight milestones of the « Journal des jalons » (sheet Fiche opération), in their order.
export const MILESTONES = ['contract', 'tax', 'bank', 'realisation', 'documents', 'examination', 'settlement', 'closing'];

/**
 * Sheet « Checklist opération » (184 rows): [code, part, milestone, actors, conditional]. A conditional task (its branch is
 * not « Applicable selon dossier ») may be set aside with a reason; the others stay applicable — « N/A motivées hors
 * dénominateur, bloquantes restent applicables » (CAL-061). The incidents (INC-F001 to F011) are not tasks: they are the
 * kinds of incident (lot L3). The parts GSE, GRE, GTY and GAP join a file with its guarantees (lot L2).
 */
const CHECKLIST_ROWS = [
  ['SOC-F001', 'SOC', 'contract', ["company","bank"], false],
  ['SOC-F002', 'SOC', 'contract', ["company","bank"], false],
  ['SOC-F003', 'SOC', 'contract', ["company","compliance"], false],
  ['SOC-F004', 'SOC', 'contract', ["company","bank","customs"], false],
  ['SOC-F005', 'SOC', 'contract', ["company","bank"], false],
  ['SOC-F006', 'SOC', 'contract', ["company","bank"], false],
  ['SOC-F007', 'SOC', 'contract', ["compliance"], false],
  ['SOC-F008', 'SOC', 'tax', ["company","bank","tax"], false],
  ['SOC-F009', 'SOC', 'bank', ["bank"], false],
  ['SOC-F010', 'SOC', 'bank', ["company","bank"], false],
  ['TDB-F001', 'TDB', 'tax', ["bank","tax"], false],
  ['TDB-F002', 'TDB', 'tax', ["company"], false],
  ['TDB-F003', 'TDB', 'tax', ["company","dgi"], false],
  ['TDB-F004', 'TDB', 'tax', ["bank"], false],
  ['TDB-F005', 'TDB', 'tax', ["bank","dgi"], false],
  ['TDB-F006', 'TDB', 'closing', ["company","dgi"], false],
  ['TLI-F001', 'TLI', 'contract', ["company","bank"], false],
  ['TLI-F002', 'TLI', 'realisation', ["company","partner"], true],
  ['TLI-F003', 'TLI', 'documents', ["company","bank"], false],
  ['TLI-F004', 'TLI', 'settlement', ["company"], false],
  ['TLI-F005', 'TLI', 'settlement', ["bank"], false],
  ['TLI-F006', 'TLI', 'settlement', ["bank"], false],
  ['TLI-F007', 'TLI', 'settlement', ["company","bank"], false],
  ['TLI-F008', 'TLI', 'settlement', ["company","customs"], true],
  ['TLI-F009', 'TLI', 'closing', ["company","bank"], false],
  ['TLS-F001', 'TLS', 'contract', ["company","tax"], false],
  ['TLS-F002', 'TLS', 'tax', ["company","dgi"], false],
  ['TLS-F003', 'TLS', 'tax', ["tax"], false],
  ['TLS-F004', 'TLS', 'realisation', ["company","partner"], false],
  ['TLS-F005', 'TLS', 'documents', ["company"], false],
  ['TLS-F006', 'TLS', 'tax', ["company","dgi"], true],
  ['TLS-F007', 'TLS', 'settlement', ["company","bank"], false],
  ['TLS-F008', 'TLS', 'settlement', ["bank"], false],
  ['TLS-F009', 'TLS', 'closing', ["company","bank"], false],
  ['RBE-F001', 'RBE', 'contract', ["company"], false],
  ['RBE-F002', 'RBE', 'bank', ["bank"], true],
  ['RBE-F003', 'RBE', 'settlement', ["company","customs"], false],
  ['RBE-F004', 'RBE', 'realisation', ["company","partner"], false],
  ['RBE-F005', 'RBE', 'documents', ["company"], false],
  ['RBE-F006', 'RBE', 'settlement', ["company"], false],
  ['RBE-F007', 'RBE', 'settlement', ["company","bank"], false],
  ['RBE-F008', 'RBE', 'settlement', ["company","bank"], false],
  ['RBE-F009', 'RBE', 'closing', ["company","bank"], false],
  ['RSE-F001', 'RSE', 'contract', ["company","bank"], false],
  ['RSE-F002', 'RSE', 'tax', ["company","bank"], true],
  ['RSE-F003', 'RSE', 'bank', ["bank"], true],
  ['RSE-F004', 'RSE', 'realisation', ["partner"], false],
  ['RSE-F005', 'RSE', 'documents', ["company"], false],
  ['RSE-F006', 'RSE', 'settlement', ["company"], false],
  ['RSE-F007', 'RSE', 'settlement', ["company","bank"], false],
  ['RSE-F008', 'RSE', 'closing', ["company","bank"], true],
  ['RSE-F009', 'RSE', 'closing', ["company","bank"], true],
  ['CDI-F001', 'CDI', 'contract', ["company","bank"], false],
  ['CDI-F002', 'CDI', 'contract', ["company","bank"], true],
  ['CDI-F003', 'CDI', 'contract', ["bank"], false],
  ['CDI-F004', 'CDI', 'bank', ["bank"], false],
  ['CDI-F005', 'CDI', 'bank', ["bank"], true],
  ['CDI-F006', 'CDI', 'bank', ["company","bank"], true],
  ['CDI-F007', 'CDI', 'documents', ["partner"], false],
  ['CDI-F008', 'CDI', 'examination', ["bank"], true],
  ['CDI-F009', 'CDI', 'settlement', ["bank"], true],
  ['CDI-F010', 'CDI', 'closing', ["company","bank"], false],
  ['CDE-F001', 'CDE', 'contract', ["company"], false],
  ['CDE-F002', 'CDE', 'bank', ["company","bank"], false],
  ['CDE-F003', 'CDE', 'bank', ["bank"], false],
  ['CDE-F004', 'CDE', 'contract', ["company","bank"], false],
  ['CDE-F005', 'CDE', 'bank', ["bank"], true],
  ['CDE-F006', 'CDE', 'realisation', ["company"], false],
  ['CDE-F007', 'CDE', 'documents', ["company","bank"], false],
  ['CDE-F008', 'CDE', 'examination', ["bank"], true],
  ['CDE-F009', 'CDE', 'settlement', ["company","bank"], true],
  ['CDE-F010', 'CDE', 'closing', ["company","bank"], false],
  ['RDI-F001', 'RDI', 'contract', ["company","bank"], false],
  ['RDI-F002', 'RDI', 'realisation', ["partner"], false],
  ['RDI-F003', 'RDI', 'documents', ["bank"], false],
  ['RDI-F004', 'RDI', 'documents', ["bank"], false],
  ['RDI-F005', 'RDI', 'examination', ["company","bank"], true],
  ['RDI-F006', 'RDI', 'examination', ["company","bank"], true],
  ['RDI-F007', 'RDI', 'settlement', ["company","bank"], true],
  ['RDI-F008', 'RDI', 'examination', ["bank"], true],
  ['RDI-F009', 'RDI', 'closing', ["company","bank"], false],
  ['RDE-F001', 'RDE', 'contract', ["company"], false],
  ['RDE-F002', 'RDE', 'bank', ["bank"], false],
  ['RDE-F003', 'RDE', 'realisation', ["company"], false],
  ['RDE-F004', 'RDE', 'documents', ["company"], true],
  ['RDE-F005', 'RDE', 'documents', ["bank"], false],
  ['RDE-F006', 'RDE', 'examination', ["company","bank"], true],
  ['RDE-F007', 'RDE', 'settlement', ["company","bank"], true],
  ['RDE-F008', 'RDE', 'settlement', ["company","bank"], false],
  ['RDE-F009', 'RDE', 'closing', ["company","bank"], false],
  ['GSE-F001', 'GSE', 'contract', ["company","bank"], false],
  ['GSE-F002', 'GSE', 'contract', ["company","bank"], false],
  ['GSE-F003', 'GSE', 'contract', ["compliance"], false],
  ['GSE-F004', 'GSE', 'contract', ["company","bank"], false],
  ['GSE-F005', 'GSE', 'contract', ["bank"], true],
  ['GSE-F006', 'GSE', 'bank', ["bank"], false],
  ['GSE-F007', 'GSE', 'settlement', ["company","bank"], false],
  ['GSE-F008', 'GSE', 'examination', ["bank","compliance"], true],
  ['GSE-F009', 'GSE', 'closing', ["company","bank"], false],
  ['GRE-F001', 'GRE', 'contract', ["company"], false],
  ['GRE-F002', 'GRE', 'contract', ["bank"], true],
  ['GRE-F003', 'GRE', 'contract', ["bank","compliance"], false],
  ['GRE-F004', 'GRE', 'contract', ["bank"], false],
  ['GRE-F005', 'GRE', 'bank', ["bank"], false],
  ['GRE-F006', 'GRE', 'settlement', ["company","bank"], false],
  ['GRE-F007', 'GRE', 'examination', ["bank","partner"], true],
  ['GRE-F008', 'GRE', 'settlement', ["bank"], true],
  ['GRE-F009', 'GRE', 'closing', ["company","bank"], false],
  ['GAP-F001', 'GAP', 'examination', ["bank"], false],
  ['GAP-F002', 'GAP', 'examination', ["bank","compliance"], false],
  ['GAP-F003', 'GAP', 'settlement', ["bank"], false],
  ['GAP-F004', 'GAP', 'settlement', ["bank"], false],
  ['GAP-F005', 'GAP', 'settlement', ["bank"], true],
  ['GAP-F006', 'GAP', 'settlement', ["bank"], true],
  ['GAP-F007', 'GAP', 'settlement', ["company","bank"], true],
  ['GAP-F008', 'GAP', 'closing', ["bank"], true],
  ['GAP-F009', 'GAP', 'closing', ["company","bank"], false],
  ['RIS-F001', 'RIS', 'contract', ["bank","finance"], true],
  ['RIS-F002', 'RIS', 'contract', ["bank","finance"], true],
  ['RIS-F003', 'RIS', 'contract', ["bank","finance"], true],
  ['RIS-F004', 'RIS', 'contract', ["company","bank"], true],
  ['RIS-F005', 'RIS', 'contract', ["bank"], true],
  ['RIS-F006', 'RIS', 'contract', ["bank","compliance"], true],
  ['DOC-F001', 'DOC', 'examination', ["bank"], true],
  ['DOC-F002', 'DOC', 'examination', ["bank"], true],
  ['DOC-F003', 'DOC', 'examination', ["bank"], true],
  ['DOC-F004', 'DOC', 'examination', ["bank"], true],
  ['DOC-F005', 'DOC', 'examination', ["bank"], true],
  ['DOC-F006', 'DOC', 'examination', ["bank"], true],
  ['DOC-F007', 'DOC', 'examination', ["bank"], true],
  ['DOC-F008', 'DOC', 'examination', ["bank"], true],
  ['DOC-F009', 'DOC', 'examination', ["bank"], true],
  ['DOC-F010', 'DOC', 'examination', ["bank"], true],
  ['DOC-F011', 'DOC', 'examination', ["bank"], true],
  ['DOC-F012', 'DOC', 'examination', ["bank"], true],
  ['GTY-F001', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F002', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F003', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F004', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F005', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F006', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F007', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F008', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F009', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F010', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F011', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F012', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F013', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F014', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F015', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F016', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F017', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F018', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F019', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F020', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F021', 'GTY', 'closing', ["company","bank"], true],
  ['GTY-F022', 'GTY', 'bank', ["company","bank"], true],
  ['GTY-F023', 'GTY', 'settlement', ["company","bank"], true],
  ['GTY-F024', 'GTY', 'closing', ["company","bank"], true],
  ['APE-F001', 'APE', 'closing', ["company","bank","finance"], true],
  ['APE-F002', 'APE', 'settlement', ["bank","compliance"], true],
  ['APE-F003', 'APE', 'closing', ["company","bank"], true],
  ['APE-F004', 'APE', 'closing', ["company","bank"], true],
  ['APE-F005', 'APE', 'closing', ["company","bank"], true],
  ['APE-F006', 'APE', 'closing', ["company","bank"], true],
  ['APE-F007', 'APE', 'closing', ["company","bank"], true],
  ['APE-F008', 'APE', 'closing', ["company","bank"], true],
  ['APE-F009', 'APE', 'closing', ["company","bank"], true],
  ['APE-F010', 'APE', 'closing', ["company","bank"], true],
];
export const CHECKLIST_TEMPLATE = CHECKLIST_ROWS.map(([code, part, milestone, actors, conditional]) => ({ code, part, milestone, actors, conditional }));
export const CHECKLIST_CODES = CHECKLIST_TEMPLATE.map((r) => r.code);
// The parts a file of this circuit takes on at its qualification: the common base, its circuit, the domiciliation tax on an
// import (REG-09: never on an export), the financial standing on an import of goods (RIS, R3), the document examination on a
// documentary credit, and the clearance.
export function partsFor(circuit) {
  const parts = ['SOC', circuit, 'APE'];
  if (IMPORT_CIRCUITS.includes(circuit)) parts.push('TDB');
  if (IMPORT_CIRCUITS.includes(circuit) && !SERVICE_CIRCUITS.includes(circuit)) parts.push('RIS');
  if (circuit === 'CDI' || circuit === 'CDE') parts.push('DOC');
  return parts;
}
export const checklistFor = (circuit) => CHECKLIST_TEMPLATE.filter((r) => partsFor(circuit).includes(r.part));
// The task a role-less member may check when the dossier gave them this function.
export function functionsFor(task) {
  const out = ['controller'];
  if (task.actors.includes('tax') || task.part === 'TDB') out.push('tax');
  if (task.actors.includes('compliance')) out.push('compliance');
  if (task.actors.includes('finance') || task.part === 'RIS') out.push('finance');
  return out;
}
