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
export const DOSSIER_TOOLS = ['checklist', 'swot', 'smart', 'bmc', 'chronogramme', 'indicateurs'];
export const SPACE_TOOLS = ['jalons', 'couts', 'risques', 'tableau'];
export const PROJECT_TOOLS = [...DOSSIER_TOOLS, ...SPACE_TOOLS];

// What each mode proposes, in this order; the person changes it at will (« le mode peut évoluer à tout moment ; les
// fonctions désactivées sont masquées, non supprimées »).
export const TOOLS_OF_MODE = {
  essentiel: ['checklist', 'smart', 'chronogramme', 'couts'],
  structure: ['swot', 'smart', 'bmc', 'chronogramme', 'jalons', 'couts', 'risques'],
  avance: ['swot', 'smart', 'bmc', 'chronogramme', 'jalons', 'couts', 'risques', 'indicateurs', 'tableau', 'checklist'],
};

export const SWOT_CATEGORIES = ['S', 'W', 'O', 'T'];
export const TOWS_KINDS = ['SO', 'WO', 'ST', 'WT'];
// « Statuts : brouillon, validé, en cours, atteint, non atteint, suspendu » ; the measure decides atteint / non atteint.
export const SMART_STATUSES = ['brouillon', 'valide', 'en_cours', 'suspendu'];
export const SMART_OPERATORS = ['>=', '<=', '='];
export const BMC_BLOCKS = ['segments', 'valeur', 'canaux', 'relations', 'revenus', 'ressources', 'activites', 'partenaires', 'couts'];
export const CHRONO_UNITS = ['semaine', 'mois'];
export const CHRONO_STATUSES = ['a_faire', 'en_cours', 'bloque', 'fait'];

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
