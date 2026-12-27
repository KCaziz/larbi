/**
 * MOD01 to MOD22, R01, R15, SOC-F005, GP-F05 (2026-12-23) — which module of a project is shown, by mode (E essentiel,
 * S structuré, A avancé) and by what the file holds. A module the mode does not need is hidden, never deleted: its data,
 * its obligations and its history stay, and it comes back as soon as the mode or the file asks for it again. The table
 * follows the client's « modules » sheet; each condition is a DEFAULT to validate.
 *
 * state: 'actif' (shown), 'masque' (hidden by the mode), 'conditionnel' (hidden until its condition holds).
 */

const TRADE_STOCK = new Set(['GP02', 'GP06', 'GP09', 'GP11']);
const INTERNATIONAL = new Set(['GP02', 'GP08', 'GP09', 'GP10', 'GP11', 'GP12']);
const MODE_LETTER = { essentiel: 'E', structure: 'S', avance: 'A' };

/**
 * DATA-12 (2026-12-23): the rule of each module — the lowest mode it is shown in and the condition that opens it (a code
 * the screen words). DEFAULTS from the « modules » sheet, to validate.
 */
export const MODULE_RULES = {
  fiche: { modeMin: 'essentiel', condition: 'toujours' },
  checklist: { modeMin: 'essentiel', condition: 'toujours' },
  smart: { modeMin: 'essentiel', condition: 'toujours' },
  taches: { modeMin: 'essentiel', condition: 'toujours' },
  tachesProjets: { modeMin: 'avance', condition: 'plusieursProjets' },
  capacite: { modeMin: 'structure', condition: 'equipe' },
  risques: { modeMin: 'essentiel', condition: 'toujours' },
  budget: { modeMin: 'essentiel', condition: 'toujours' },
  analytique: { modeMin: 'structure', condition: 'ventilationsExistantes' },
  alertes: { modeMin: 'essentiel', condition: 'toujours' },
  portefeuille: { modeMin: 'structure', condition: 'plusieursProjets' },
  employeur: { modeMin: 'essentiel', condition: 'extensionEmployeurEtSalaries' },
  stock: { modeMin: 'essentiel', condition: 'biens' },
  international: { modeMin: 'structure', condition: 'modeleOuExtensionInternational' },
  rapport: { modeMin: 'essentiel', condition: 'toujours' },
  mandats: { modeMin: 'essentiel', condition: 'horsAutoEntrepreneurSurMandat' },
};

/**
 * `facts`: { mode, model, models, extensions, publicKey, owners (distinct task owners), capacityPeople, allocations,
 * projects (in the organisation), employees, hasData: { [module]: boolean } }.
 */
export function modulesOf(facts) {
  const mode = MODE_LETTER[facts.mode] ? facts.mode : 'essentiel';
  const E = mode === 'essentiel';
  const all = new Set([facts.model, ...(facts.models ?? [])].filter(Boolean));
  const ext = new Set(facts.extensions ?? []);
  const ae = facts.publicKey === 'PUB-02';
  const team = Math.max(facts.owners ?? 0, facts.capacityPeople ?? 0) >= 2;
  const rows = [
    ['MOD01', 'fiche', 'actif', null],
    ['MOD02', 'checklist', 'actif', null],
    ['MOD04', 'smart', 'actif', null],
    ['MOD06', 'taches', 'actif', null],
    // MOD06 (A): the board of every project's tasks, in the advanced mode once the organisation has several projects.
    ['MOD06', 'tachesProjets', mode !== 'avance' ? 'masque' : (facts.projects ?? 0) >= 2 ? 'actif' : 'conditionnel', mode !== 'avance' ? 'notAdvanced' : (facts.projects ?? 0) >= 2 ? null : 'oneProject'],
    // MOD08: hidden for E; for S once there is a team (two people or more); always for A.
    ['MOD08', 'capacite', E ? 'masque' : mode === 'avance' || team ? 'actif' : 'conditionnel', E ? 'modeEssentiel' : team || mode === 'avance' ? null : 'oneResource'],
    ['MOD09', 'risques', 'actif', null],
    ['MOD10', 'budget', 'actif', null],
    // MOD12: hidden for E unless the project already has allocations.
    ['MOD12', 'analytique', E && !(facts.allocations > 0) ? 'masque' : 'actif', E && !(facts.allocations > 0) ? 'modeEssentiel' : null],
    ['MOD13', 'alertes', 'actif', null],
    // MOD15: hidden for E; for S and A once the organisation has several projects.
    ['MOD15', 'portefeuille', E ? 'masque' : (facts.projects ?? 0) >= 2 ? 'actif' : 'conditionnel', E ? 'modeEssentiel' : (facts.projects ?? 0) >= 2 ? null : 'oneProject'],
    // MOD16: only with the employer extension and a staff declared in the qualification.
    ['MOD16', 'employeur', ext.has('employeur') && (facts.employees ?? 0) > 0 ? 'actif' : 'conditionnel', ext.has('employeur') ? ((facts.employees ?? 0) > 0 ? null : 'noEmployee') : 'noEmployerExtension'],
    // MOD18: goods bought or carried (GP02, GP06, GP09, GP11).
    ['MOD18', 'stock', [...all].some((m) => TRADE_STOCK.has(m)) ? 'actif' : 'conditionnel', [...all].some((m) => TRADE_STOCK.has(m)) ? null : 'noGoods'],
    // MOD19: hidden for E unless GP02; otherwise on an international model or the international / currency extension.
    ['MOD19', 'international', (E ? all.has('GP02') : [...all].some((m) => INTERNATIONAL.has(m)) || ext.has('international') || ext.has('devises')) ? 'actif' : E ? 'masque' : 'conditionnel', (E ? all.has('GP02') : [...all].some((m) => INTERNATIONAL.has(m)) || ext.has('international') || ext.has('devises')) ? null : E ? 'modeEssentiel' : 'noInternational'],
    ['MOD21', 'rapport', 'actif', null],
    // MOD22: never for an auto-entrepreneur (no cabinet nor accountant on a GP01); on mandate otherwise.
    ['MOD22', 'mandats', ae ? 'masque' : 'actif', ae ? 'autoEntrepreneur' : null],
  ];
  return rows.map(([code, key, state, reason]) => ({ code, cle: key, etat: state, motif: reason, regle: MODULE_RULES[key] ?? null, donneesConservees: state !== 'actif' && Boolean(facts.hasData?.[key]) }));
}
