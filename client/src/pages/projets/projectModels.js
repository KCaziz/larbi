// R45-C (2026-12-15): the client's « Référentiel unique de gestion de projet » — the twelve business models GP01 to
// GP12 (steps, checklist, indicators, risks, SWOT, SMART objectives, chronogram) and the method, loaded on demand.
// The tools mirror server/src/constants/finProjectDossier.js.
export const loadProjectModels = () => import('../../data/projects/gp.json').then((module) => module.default);

export const DOSSIER_TOOLS = ['checklist', 'swot', 'smart', 'bmc', 'chronogramme', 'indicateurs'];
export const SPACE_TOOLS = { jalons: 'jalons', couts: 'couts', risques: 'risques', tableau: 'tableau-de-bord' };
export const PROJECT_TOOLS = [...DOSSIER_TOOLS, ...Object.keys(SPACE_TOOLS)];
export const PROJECT_MODES = ['essentiel', 'structure', 'avance'];
export const BMC_BLOCKS = ['segments', 'valeur', 'canaux', 'relations', 'revenus', 'ressources', 'activites', 'partenaires', 'couts'];
export const SMART_STATUSES = ['brouillon', 'valide', 'en_cours', 'suspendu'];
export const CHRONO_STATUSES = ['a_faire', 'en_cours', 'bloque', 'fait'];

/** « Données absentes : non mesurable, jamais 0 par défaut. » */
export function smartResult(objective) {
  const { measure, target } = objective;
  if (measure === null || measure === undefined || target === null || target === undefined) return 'non_mesurable';
  const ok = objective.operator === '<=' ? measure <= target : objective.operator === '=' ? measure === target : measure >= target;
  return ok ? 'atteint' : 'non_atteint';
}

/** The mode a model proposes (« Mode : Essentiel ; … », « Structuré/avancé »): its first word. */
export function modeOfModel(model) {
  const text = (model?.mode ?? '').toLowerCase();
  if (text.startsWith('essentiel')) return 'essentiel';
  if (text.startsWith('avanc')) return 'avance';
  return 'structure';
}

let counter = 0;
export const newId = (prefix) => `${prefix}${Date.now().toString(36).slice(-4)}${(counter++).toString(36)}`.slice(0, 12);

/** A project's own copy of a model: everything is a proposal the person confirms, changes or removes. */
export function dossierFromModel(model, mode, tools) {
  const plan = model.plan ?? {};
  const swot = Object.entries(plan.swot ?? {}).flatMap(([category, labels]) => labels.map((label, i) => ({ id: `${category}${i + 1}`, category, label: label.slice(0, 300), proof: null, impact: 3, urgency: 3, confirmed: false })));
  const strategies = (plan.tows ?? '')
    .split(/[.;]\s*(?=(?:SO|WO|ST|WT) :)/)
    .map((part) => part.trim().match(/^(SO|WO|ST|WT) :\s*(.+?)\.?$/))
    .filter(Boolean)
    .map((m, i) => ({ id: `${m[1]}${i + 1}`, kind: m[1], label: m[2].slice(0, 300) }));
  const smart = (plan.objectives ?? []).map((o) => ({ id: o.id, label: o.text.slice(0, 400), indicator: null, base: null, target: null, operator: '>=', unit: null, dueAt: null, owner: null, status: 'brouillon', measure: null }));
  const items = (plan.activities ?? []).map((a) => {
    const on = a.windows.map((w, i) => (w ? i + 1 : null)).filter(Boolean);
    return { id: a.id, label: a.label.slice(0, 200), from: on[0] ?? 1, to: on[on.length - 1] ?? 1, prereq: a.prereq && a.prereq !== '—' ? a.prereq.slice(0, 200) : null, owner: a.owner ? a.owner.slice(0, 200) : null, status: 'a_faire' };
  });
  return {
    model: model.id,
    mode,
    tools,
    swot,
    strategies,
    smart,
    bmc: Object.fromEntries(BMC_BLOCKS.map((key) => [key, ''])),
    chrono: { startAt: null, unit: plan.unit === 'M' ? 'mois' : 'semaine', items },
    checklist: [...(model.steps ?? []).map((s) => `${s[0]} — ${s[2]}`), ...(model.checklist ?? [])].map((label, i) => ({ id: `C${i + 1}`, label: label.slice(0, 300), done: false })),
    indicators: (model.indicators ?? []).map((label, i) => ({ id: `I${i + 1}`, label: label.slice(0, 200), value: null })),
  };
}

/** The real dates of a chronogram period, from its start (T0) and its unit. */
export function periodDate(startAt, unit, period) {
  if (!startAt) return null;
  const date = new Date(`${startAt}T00:00:00Z`);
  if (unit === 'mois') date.setUTCMonth(date.getUTCMonth() + period - 1);
  else date.setUTCDate(date.getUTCDate() + (period - 1) * 7);
  return date.toISOString().slice(0, 10);
}

/**
 * GP-T16 « passage GP03 → GP04 : conservation des données » — another model for a file already started: everything
 * the person wrote stays (SWOT, objectives, canvas, chronogram, checklist, indicators, mode and tools); what the new
 * model proposes is added after it, unless the same text is already there, within the limits of the file.
 */
export function switchModel(dossier, model) {
  const proposal = dossierFromModel(model, dossier.mode, dossier.tools);
  const same = (text) => String(text ?? '').trim().toLowerCase();
  const merge = (mine, theirs, max, prefix) => {
    const known = new Set(mine.map((item) => same(item.label)));
    const ids = new Set(mine.map((item) => item.id));
    const added = theirs.filter((item) => !known.has(same(item.label))).map((item) => (ids.has(item.id) ? { ...item, id: newId(prefix) } : item));
    return [...mine, ...added].slice(0, Math.max(max, mine.length));
  };
  return {
    ...dossier,
    model: model.id,
    swot: merge(dossier.swot, proposal.swot, 60, 'S'),
    strategies: merge(dossier.strategies, proposal.strategies, 20, 'T'),
    smart: merge(dossier.smart, proposal.smart, 30, 'O'),
    chrono: { ...dossier.chrono, items: merge(dossier.chrono.items, proposal.chrono.items, 60, 'A') },
    checklist: merge(dossier.checklist, proposal.checklist, 60, 'C'),
    indicators: merge(dossier.indicators, proposal.indicators, 30, 'I'),
  };
}

// 2026-12-15 (the client: « le référentiel de gestion de projet doit avoir des intégrations pour chaque public cible,
// tout comme les schémas comptables »): the business model of each public. The organisations' publics mirror
// MODEL_OF_PUBLIC of server/src/constants/finProjectDossier.js.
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
// The publics P01–P17 of the legal référentiel. The document's own references (« Raccordement : P01… ») follow an
// older numbering: matched here by the public each model describes. Incubator, cabinet and association have no
// model of their own: the closest one is proposed (CLOSEST_MODEL), and can be changed in the project file.
export const MODEL_OF_REFERENTIEL_PUBLIC = {
  P01: 'GP01',
  P02: 'GP02',
  P03: 'GP06',
  P04: 'GP07',
  P05: 'GP08',
  P06: 'GP09',
  P07: 'GP03',
  P08: 'GP04',
  P09: 'GP05',
  P10: 'GP03',
  P11: 'GP05',
  P12: 'GP11',
  P13: 'GP12',
  P14: 'GP10',
  P15: 'GP10',
  P16: 'GP07',
  P17: 'GP06',
};
export const CLOSEST_MODEL = ['P10', 'P11', 'P15', 'P16', 'P17'];
