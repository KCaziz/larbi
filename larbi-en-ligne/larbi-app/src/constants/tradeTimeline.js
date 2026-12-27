/**
 * R61-22 (2026-12-26) — the client's sheet « Chronogrammes » of the cahier « Paiements, Garanties et Commerce
 * International » (PL-001 to PL-052): indicative windows, in weeks from the opening of the file (J0 to S8), of the
 * activities of each circuit and of the guarantees. The weeks are indicative: the legal and contractual dates stay the
 * clocks of the file. Responsible parties are codes (their names are in the screen texts).
 *   [id, circuit, start week, end week, responsible]
 */
const ROWS = [
  ['PL-001', 'TLI', 0, 1, ['client']],
  ['PL-002', 'TLI', 1, 2, ['agency', 'client']],
  ['PL-003', 'TLI', 2, 2, ['bank']],
  ['PL-004', 'TLI', 3, 4, ['supplier']],
  ['PL-005', 'TLI', 4, 5, ['client']],
  ['PL-006', 'TLI', 5, 7, ['client', 'bank']],
  ['PL-007', 'TLI', 7, 8, ['bank']],
  ['PL-008', 'TLS', 0, 1, ['client']],
  ['PL-009', 'TLS', 1, 2, ['agency']],
  ['PL-010', 'TLS', 3, 4, ['client']],
  ['PL-011', 'TLS', 4, 6, ['client', 'bank']],
  ['PL-012', 'TLS', 7, 8, ['bank']],
  ['PL-013', 'RBE', 0, 2, ['exporter']],
  ['PL-014', 'RBE', 3, 4, ['exporter']],
  ['PL-015', 'RBE', 5, 7, ['bank', 'exporter']],
  ['PL-016', 'RBE', 7, 8, ['bank']],
  ['PL-017', 'RSE', 0, 2, ['exporter']],
  ['PL-018', 'RSE', 3, 4, ['client']],
  ['PL-019', 'RSE', 5, 7, ['bank']],
  ['PL-020', 'RSE', 7, 8, ['bank']],
  ['PL-021', 'CDI', 0, 2, ['agency']],
  ['PL-022', 'CDI', 2, 3, ['bank']],
  ['PL-023', 'CDI', 3, 5, ['supplier']],
  ['PL-024', 'CDI', 4, 5, ['bank']],
  ['PL-025', 'CDI', 5, 7, ['client', 'bank']],
  ['PL-026', 'CDI', 7, 8, ['bank']],
  ['PL-027', 'CDE', 0, 2, ['exporter']],
  ['PL-028', 'CDE', 2, 3, ['bank']],
  ['PL-029', 'CDE', 3, 5, ['client']],
  ['PL-030', 'CDE', 4, 5, ['bank']],
  ['PL-031', 'CDE', 5, 8, ['bank', 'client']],
  ['PL-032', 'RDI', 0, 2, ['client']],
  ['PL-033', 'RDI', 3, 4, ['banks']],
  ['PL-034', 'RDI', 4, 5, ['bank']],
  ['PL-035', 'RDI', 5, 7, ['client']],
  ['PL-036', 'RDI', 7, 8, ['bank']],
  ['PL-037', 'RDE', 0, 2, ['client']],
  ['PL-038', 'RDE', 3, 4, ['client']],
  ['PL-039', 'RDE', 4, 5, ['banks']],
  ['PL-040', 'RDE', 5, 7, ['client']],
  ['PL-041', 'RDE', 7, 8, ['bank']],
  ['PL-042', 'GSE', 0, 2, ['client', 'bank']],
  ['PL-043', 'GSE', 2, 3, ['bank']],
  ['PL-044', 'GSE', 3, 7, ['bank', 'client']],
  ['PL-045', 'GSE', 7, 8, ['bank']],
  ['PL-046', 'GRE', 0, 2, ['banks']],
  ['PL-047', 'GRE', 2, 3, ['bank']],
  ['PL-048', 'GRE', 3, 7, ['bank', 'beneficiary']],
  ['PL-049', 'GRE', 7, 8, ['banks']],
  ['PL-050', 'GAP', 0, 1, ['bank']],
  ['PL-051', 'GAP', 1, 2, ['bank']],
  ['PL-052', 'GAP', 2, 4, ['bank', 'client']],
];

export const TIMELINE_WEEKS = 8;
export const TIMELINE = ROWS.map(([id, circuit, debut, fin, responsables]) => ({ id, circuit, debut, fin, responsables }));
export const TIMELINE_IDS = TIMELINE.map((a) => a.id);
// The four statuses of the sheet: « À planifier », « En cours », « Accepté », « Bloqué ».
export const TIMELINE_STATUSES = ['planned', 'in_progress', 'accepted', 'blocked'];
// Guarantees: one issued opens GSE, one received opens GRE, a call received opens GAP.
export const GUARANTEE_TIMELINES = { issued: 'GSE', received: 'GRE', call: 'GAP' };
