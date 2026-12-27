// R45-C (2026-12-15, complément 2): « pour la gestion de projets, il faut intégrer le dossier et donner la main à
// l'utilisateur pour choisir ou prioriser les outils de travail qu'il veut utiliser » — the « Référentiel unique de
// gestion de projet » (SWOT, SMART, BMC, chronogrammes, GP01 to GP12). Each project keeps its file (« dossier »): the
// business model it starts from, its mode, the tools the person chose in the order of their priority, and the work
// done with each tool. The models themselves (steps, SWOT, SMART, chronogram of each GP) are static data of the
// client (client/src/data/projects/gp.json): a model proposes, the project keeps its own copy and never follows a
// later change of the model (« les changements du modèle n'écrasent jamais une instance existante »).

export const PROJECT_MODELS = ['GP01', 'GP02', 'GP03', 'GP04', 'GP05', 'GP06', 'GP07', 'GP08', 'GP09', 'GP10', 'GP11', 'GP12'];

// The model a public starts from (index of the document, part 01). A startup (PUB-04) in operation is GP05; the
// importer-exporter (PUB-09) chooses GP11 or GP12, importer by default.
export const MODEL_OF_PUBLIC = {
  'PUB-01': 'GP07',
  'PUB-02': 'GP01',
  'PUB-03': 'GP03',
  'PUB-04': 'GP04',
  'PUB-05': 'GP06',
  'PUB-06': 'GP08',
  'PUB-07': 'GP09',
  'PUB-08': 'GP02',
  'PUB-09': 'GP11',
  'PUB-10': 'GP10',
};

// « Trois modes de pilotage » — essential, structured, advanced.
export const PROJECT_MODES = ['essentiel', 'structure', 'avance'];

// The working tools. The first six are kept in the file; the last four are the screens the project space already
// has (milestones, costs, risks, dashboard), which the person may also put first or leave aside.
// test.txt B2 (2026-12-16): « étapes » — the model's steps, each opening the compartment of the organisation that
// carries it out; the regulatory obligations stay those of the organisation's file, referenced, never recreated.
// test.txt B5 (2026-12-16): « prévisionnel » — 36 months in three scenarios and the 13-week rolling cash, from the
// hypotheses of the file (part 07: « le prévisionnel est distinct de la comptabilité réelle »).
export const DOSSIER_TOOLS = ['etapes', 'checklist', 'swot', 'smart', 'bmc', 'chronogramme', 'indicateurs', 'previsionnel'];
// « Désactiver avec motif »: a step without object says why.
export const STEP_STATUSES = ['a_faire', 'en_cours', 'fait', 'sans_objet'];

// test.txt B4 (2026-12-16), part 03 « Règles de composition »: « choisir un modèle principal, les extensions utiles
// (commerce international, investissement, innovation, employeur), puis le contexte et le mode ». A file may combine
// its main model with up to two others (« une PMI exportatrice combine GP09 et GP12 »): the common actions are kept
// once, the obligations stay the organisation's, each operation keeps its own follow-up.
export const PROJECT_EXTENSIONS = ['employeur', 'innovation', 'investissement', 'international', 'devises', 'qualite', 'sous_traitance', 'financement'];
export const MAX_COMBINED_MODELS = 2;
// SOC-F004, GP-F03 (2026-12-23): « vérifier compatibilité profil/activité ». An extension that the profile of the
// organisation cannot carry is refused, with its reason; the others are proposed. Defaults, to confirm:
//   employeur  not for the auto-entrepreneur (PUB-02): the status is exercised alone (loi 22-23);
//   devises    only for the publics whose projects carry a foreign currency (function fx).
export const EXTENSION_LIMITS = {
  employeur: { notFor: ['PUB-02'], reason: 'aloneByStatus' },
  devises: { needsFunction: 'fx', reason: 'noForeignCurrency' },
};

/** Each extension asked, compatible or not with the organisation's public, and why. */
export function extensionCompatibility(publicKey, functions, extensions) {
  return (extensions ?? []).map((key) => {
    const limit = EXTENSION_LIMITS[key];
    const refused = limit && ((limit.notFor ?? []).includes(publicKey) || (limit.needsFunction && !functions.includes(limit.needsFunction)));
    return { key, compatible: !refused, motif: refused ? limit.reason : null };
  });
}
// Where a step comes from: a model (GP01…) or an extension (ext:employeur…).
export const STEP_SOURCE = /^(GP(0[1-9]|1[0-2])|ext:[a-z_]{3,20})$/;
export const SPACE_TOOLS = ['jalons', 'couts', 'risques', 'tableau'];
// GP-F08 (2026-12-24): the other tabs of the project file — tasks, documents, decisions, closing — open in the file itself.
export const EMBEDDED_TOOLS = ['taches', 'documents', 'decisions', 'cloture'];
export const PROJECT_TOOLS = [...DOSSIER_TOOLS, ...SPACE_TOOLS, ...EMBEDDED_TOOLS];

// What each mode proposes, in this order; the person changes it at will (« le mode peut évoluer à tout moment ; les
// fonctions désactivées sont masquées, non supprimées »).
export const TOOLS_OF_MODE = {
  essentiel: ['etapes', 'checklist', 'smart', 'chronogramme', 'couts'],
  structure: ['etapes', 'swot', 'smart', 'bmc', 'chronogramme', 'taches', 'jalons', 'couts', 'risques', 'previsionnel', 'documents', 'decisions', 'cloture'],
  avance: ['etapes', 'swot', 'smart', 'bmc', 'chronogramme', 'taches', 'jalons', 'couts', 'risques', 'indicateurs', 'tableau', 'checklist', 'previsionnel', 'documents', 'decisions', 'cloture'],
};

export const SWOT_CATEGORIES = ['S', 'W', 'O', 'T'];
export const TOWS_KINDS = ['SO', 'WO', 'ST', 'WT'];
// « Statuts : brouillon, validé, en cours, atteint, non atteint, suspendu » ; the measure decides atteint / non atteint.
export const SMART_STATUSES = ['brouillon', 'valide', 'en_cours', 'atteint', 'non_atteint', 'suspendu'];
export const SMART_OPERATORS = ['>=', '<=', '=', '>', '<', 'between'];
export const BMC_BLOCKS = ['segments', 'valeur', 'canaux', 'relations', 'revenus', 'ressources', 'activites', 'partenaires', 'couts'];
// GP-F15 (2026-12-23): the window of a chronogram is a day (D), a week (S) or a month (M), counted from T0.
export const CHRONO_UNITS = ['jour', 'semaine', 'mois'];
// The last window a chronogram may name, by unit: two years of days, two years of weeks, about eight years of months.
export const CHRONO_WINDOW_MAX = { jour: 730, semaine: 104, mois: 104 };
export const CHRONO_STATUSES = ['a_faire', 'en_cours', 'bloque', 'fait'];
export const FORECAST_SCENARIOS = ['prudent', 'central', 'favorable'];
export const FORECAST_MAX_MONTHS = 36;

/**
 * GP-T14 (test.txt B6): « dépendances : cycle refusé ; retard propagé aux successeurs internes ; référence intacte ».
 * The activities a chronogram's items wait for (`after`): true when they form a cycle, or name an unknown activity.
 */
export function chronoDependencyError(items) {
  const ids = new Set(items.map((item) => item.id));
  for (const item of items) for (const id of item.after ?? []) if (!ids.has(id) || id === item.id) return 'unknownOrSelf';
  const state = new Map();
  const visit = (id) => {
    if (state.get(id) === 'done') return false;
    if (state.get(id) === 'open') return true;
    state.set(id, 'open');
    const item = items.find((i) => i.id === id);
    for (const before of item?.after ?? []) if (visit(before)) return true;
    state.set(id, 'done');
    return false;
  };
  return items.some((item) => visit(item.id)) ? 'cycle' : null;
}

/**
 * A SMART objective measured against its target: « données absentes : non mesurable, jamais 0 par défaut ».
 * Returns 'atteint', 'non_atteint' or 'non_mesurable'.
 */
export function smartResult(objective) {
  if (objective.measure === null || objective.measure === undefined || objective.target === null || objective.target === undefined) return 'non_mesurable';
  const { measure, target } = objective;
  const ok = objective.operator === '<=' ? measure <= target : objective.operator === '=' ? measure === target : measure >= target;
  return ok ? 'atteint' : 'non_atteint';
}
