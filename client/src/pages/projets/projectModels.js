// R45-C (2026-12-15): the client's « Référentiel unique de gestion de projet » — the twelve business models GP01 to
// GP12 (steps, checklist, indicators, risks, SWOT, SMART objectives, chronogram) and the method, loaded on demand.
// The tools mirror server/src/constants/finProjectDossier.js.
// I.6 (2026-12-16): in the reader's language — the French text translated into English and Arabic, same ids.
const contentLang = (language) => (['en', 'ar'].includes(String(language ?? '').slice(0, 2)) ? String(language).slice(0, 2) : 'fr');
const MODEL_FILES = {
  fr: () => import('../../data/projects/gp.json'),
  en: () => import('../../data/projects/gp.en.json'),
  ar: () => import('../../data/projects/gp.ar.json'),
};
// V2-K (2026-12-23): the library of each model from the client's workbook — 34 SMART criteria, 108 BMC hypotheses, 48
// SWOT factors — in French for every language (it is not translated yet); attached to its model as `library`.
const loadLibrary = () => import('../../data/projects/library.json').then((module) => module.default.models);
export const loadProjectModels = (language) =>
  Promise.all([MODEL_FILES[contentLang(language)]().then((module) => module.default), loadLibrary()]).then(([data, library]) => ({
    ...data,
    models: data.models.map((m) => ({ ...m, library: library[m.id] ?? null })),
    libraryInFrench: contentLang(language) !== 'fr',
  }));

export const DOSSIER_TOOLS = ['etapes', 'checklist', 'swot', 'smart', 'bmc', 'chronogramme', 'indicateurs', 'previsionnel'];
// test.txt B2: the state of a step of the model; « désactiver avec motif » — a step without object says why.
export const STEP_STATUSES = ['a_faire', 'en_cours', 'fait', 'sans_objet'];

// test.txt B2 (2026-12-16): each step of a model opens the compartment of the organisation that carries it out
// (document, part 03 « Règles de composition »: the project queries the file F01–F09, SOC, ADM, BAN, FIN, INT, SCF and
// does not recreate it). One tab per step, in the order of the model's steps; a tab the organisation's public does not
// have is not linked.
export const STEP_TABS = {
  GP01: ['sales', 'company', 'steer', 'sales', 'reports'],
  GP02: ['company', 'trade', 'trade', 'trade', 'sales'],
  GP03: ['validation', 'validation', 'validation', 'company', 'steer'],
  GP04: ['validation', 'company', 'funding', 'sales', 'company'],
  GP05: ['steer', 'funding', 'validation', 'sales', 'reports'],
  GP06: ['steer', 'company', 'purchasing', 'sales', 'reports'],
  GP07: ['company', 'steer', 'sales', 'sales', 'reports'],
  GP08: ['steer', 'analytics', 'company', 'purchasing', 'reports'],
  GP09: ['steer', 'production', 'funding', 'production', 'analytics'],
  GP10: ['company', 'patrimony', 'funding', 'patrimony', 'reports'],
  GP11: ['company', 'trade', 'trade', 'trade', 'trade'],
  GP12: ['sales', 'trade', 'trade', 'trade', 'trade'],
};
export const SPACE_TOOLS = { jalons: 'jalons', couts: 'couts', risques: 'risques', tableau: 'tableau-de-bord' };
// GP-F08: tasks, documents, decisions and closing open inside the file (same list as the server's).
export const EMBEDDED_TOOLS = ['taches', 'documents', 'decisions', 'cloture'];
export const PROJECT_TOOLS = [...DOSSIER_TOOLS, ...Object.keys(SPACE_TOOLS), ...EMBEDDED_TOOLS];
export const PROJECT_MODES = ['essentiel', 'structure', 'avance'];
export const BMC_BLOCKS = ['segments', 'valeur', 'canaux', 'relations', 'revenus', 'ressources', 'activites', 'partenaires', 'couts'];
// The short Canvas of a short operation (same list as the server's hypothesisRules).
export const BMC_LIGHT_BLOCKS = ['segments', 'valeur', 'revenus', 'couts'];
export const SMART_STATUSES = ['brouillon', 'valide', 'en_cours', 'atteint', 'non_atteint', 'suspendu'];
export const CHRONO_STATUSES = ['a_faire', 'en_cours', 'bloque', 'fait'];

/** « Données absentes : non mesurable, jamais 0 par défaut. » */
export function smartResult(objective) {
  const { measure, target } = objective;
  if (measure === null || measure === undefined || target === null || target === undefined) return 'non_mesurable';
  const ok = objective.operator === '<=' ? measure <= target : objective.operator === '<' ? measure < target : objective.operator === '>' ? measure > target : objective.operator === '=' ? measure === target : objective.operator === 'between' ? measure >= target && measure <= (objective.targetMax ?? target) : measure >= target;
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
// The version of the bundled model library (GP01–GP12, SWOT, SMART, Canvas); raise it when that library changes.
export const MODEL_LIBRARY_VERSION = '2026.12';

export function dossierFromModel(model, mode, tools) {
  const plan = model.plan ?? {};
  const library = model.library ?? null;
  // V2-K: the model's own SWOT (translated, more complete) comes first; the library's factors fill a model without one.
  const seen = {};
  const fromLibrary = (library?.swot ?? []).map((f) => {
    seen[f.categorie] = (seen[f.categorie] ?? 0) + 1;
    return { id: `${f.categorie}${seen[f.categorie]}`, category: f.categorie, label: f.facteur.slice(0, 300), proof: null, impact: 3, urgency: 3, confirmed: false, proposed: true };
  });
  const ownSwot = Object.entries(plan.swot ?? {}).flatMap(([category, labels]) => labels.map((label, i) => ({ id: `${category}${i + 1}`, category, label: label.slice(0, 300), proof: null, impact: 3, urgency: 3, confirmed: false })));
  const swot = ownSwot.length ? ownSwot : fromLibrary;
  const strategies = (plan.tows ?? '')
    .split(/[.;]\s*(?=(?:SO|WO|ST|WT) :)/)
    .map((part) => part.trim().match(/^(SO|WO|ST|WT) :\s*(.+?)\.?$/))
    .filter(Boolean)
    .map((m, i) => ({ id: `${m[1]}${i + 1}`, kind: m[1], label: m[2].slice(0, 300) }));
  // V2-K: the measurable criteria of the model's library when it has them (a draft the person confirms); a criterion
  // without an operator gets « ≤ » for a target of 0 and « ≥ » otherwise, still a draft to check.
  const smart = library?.smart?.length
    ? library.smart.map((c, i, all) => ({
        // O1 for the first criterion of objective O1, then O1-2, O1-3 (the workbook code stays in the indicator's proof).
        id: (() => { const n = all.slice(0, i + 1).filter((x) => x.objectif === c.objectif).length; return (n === 1 ? c.objectif : `${c.objectif}-${n}`).slice(0, 12); })(),
        label: `${c.objectif} · ${c.resultat}${c.condition ? ` (${c.condition})` : ''}`.slice(0, 400),
        indicator: c.resultat.slice(0, 200),
        base: c.base,
        target: c.cible,
        operator: c.operateur ?? (c.cible === 0 ? '<=' : '>='),
        unit: c.unite ? c.unite.slice(0, 30) : null,
        dueAt: null,
        dueRelative: /^[SM]\d{1,3}$/.test(c.echeance ?? '') ? c.echeance : null,
        expectedProof: c.preuve ? c.preuve.slice(0, 200) : null,
        owner: null,
        status: 'brouillon',
        measure: null,
      }))
    : (plan.objectives ?? []).map((o) => ({ id: o.id, label: o.text.slice(0, 400), indicator: null, base: null, target: null, operator: '>=', unit: null, dueAt: null, owner: null, status: 'brouillon', measure: null }));
  const items = (plan.activities ?? []).map((a) => {
    const on = a.windows.map((w, i) => (w ? i + 1 : null)).filter(Boolean);
    return { id: a.id, label: a.label.slice(0, 200), from: on[0] ?? 1, to: on[on.length - 1] ?? 1, prereq: a.prereq && a.prereq !== '—' ? a.prereq.slice(0, 200) : null, owner: a.owner ? a.owner.slice(0, 200) : null, status: 'a_faire',
      // GP01-F015 to F019 (2026-12-23): the proof the model expects (« Porteur : SWOT, prix ») and the activities named in the prerequisite.
      expectedProof: a.owner ? a.owner.slice(0, 200) : null,
      after: [...new Set(String(a.prereq ?? '').replace(/A(\d+)\s*[–-]\s*A(\d+)/g, (_, x, y) => Array.from({ length: Math.max(0, Number(y) - Number(x)) + 1 }, (__, i) => `A${Number(x) + i}`).join(' ')).match(/A\d+/g) ?? [])].filter((id) => id !== a.id && (plan.activities ?? []).some((x) => x.id === id)).slice(0, 10) };
  });
  return {
    model: model.id,
    // 22/12 (DATA-04, DATA-11): the version of the model library this file was made from; the library itself is never changed by an instance.
    templateVersion: MODEL_LIBRARY_VERSION,
    mode,
    tools,
    swot,
    strategies,
    smart,
    // V2-K: each block starts with the model's hypotheses to test, and the proof each one expects.
    bmc: Object.fromEntries(BMC_BLOCKS.map((key) => [key, (library?.bmc ?? []).filter((h) => h.bloc === key).map((h) => `${h.hypothese} (à tester : ${h.test})`).join('\n').slice(0, 1000)])),
    // test.txt GPxx-BMC (2026-12-22): the same hypotheses, one per line of the model's workbook, ready to be tested
    // (V2-L) — the expected proof is the method; nothing is decided, criticality and threshold stay to be set. A short
    // operation keeps only the four blocks of the short Canvas.
    hypotheses: (library?.bmc ?? []).filter((h) => mode !== 'essentiel' || BMC_LIGHT_BLOCKS.includes(h.bloc)).map((h) => ({ id: h.id.slice(0, 16), block: h.bloc, text: h.hypothese.slice(0, 400), method: h.test ? h.test.slice(0, 200) : null, decision: 'a_tester' })),
    chrono: { startAt: null, unit: plan.unit === 'M' ? 'mois' : 'semaine', items },
    // test.txt B2: the steps are followed once, in « Étapes » with their compartment; the checklist keeps the
    // model's controls (« ne pas créer un second suivi pour la même action »).
    etapes: (model.steps ?? []).map((s, i) => ({ id: `E${i + 1}`, label: s[0].slice(0, 200), proof: s[2] ? s[2].slice(0, 300) : null, status: 'a_faire', reason: null, source: model.id })),
    models: [],
    extensions: [],
    checklist: (model.checklist ?? []).map((label, i) => ({ id: `C${i + 1}`, label: label.slice(0, 300), done: false })),
    indicators: (model.indicators ?? []).map((label, i) => ({ id: `I${i + 1}`, label: label.slice(0, 200), value: null })),
  };
}

/** The real dates of a chronogram period, from its start (T0) and its unit. */
/**
 * GP-T14 « cycle refusé ; retard propagé aux successeurs internes ; référence intacte » (test.txt B6). Each activity
 * starts at the earliest when the activities it waits for (`after`) are over: a late predecessor pushes its successors,
 * and the window the person entered (from–to) stays the reference, never rewritten. Returns id → { start, end, shift }.
 */
export function chronoSchedule(items) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const done = new Map();
  const visiting = new Set();
  const place = (item) => {
    if (done.has(item.id)) return done.get(item.id);
    if (visiting.has(item.id)) return { start: item.from, end: item.to, shift: 0 };
    visiting.add(item.id);
    let start = item.from;
    for (const id of item.after ?? []) {
      const before = byId.get(id);
      if (before) start = Math.max(start, place(before).end + 1);
    }
    visiting.delete(item.id);
    const result = { start, end: start + (item.to - item.from), shift: start - item.from };
    done.set(item.id, result);
    return result;
  };
  for (const item of items) place(item);
  return done;
}

/** True when `id` waiting for `candidate` would close a loop: `candidate` already waits for `id`, even through others. */
export function wouldCycle(items, id, candidate) {
  if (id === candidate) return true;
  const byId = new Map(items.map((item) => [item.id, item]));
  const seen = new Set();
  const stack = [candidate];
  while (stack.length) {
    const current = stack.pop();
    if (current === id) return true;
    if (seen.has(current)) continue;
    seen.add(current);
    stack.push(...(byId.get(current)?.after ?? []));
  }
  return false;
}

// GP-F15 (2026-12-23): a chronogram counts in days, weeks or months from T0; the last window by unit, as on the server.
export const CHRONO_UNITS = ['jour', 'semaine', 'mois'];
export const CHRONO_WINDOW_MAX = { jour: 730, semaine: 104, mois: 104 };

export function periodDate(startAt, unit, period) {
  if (!startAt) return null;
  const date = new Date(`${startAt}T00:00:00Z`);
  if (unit === 'mois') date.setUTCMonth(date.getUTCMonth() + period - 1);
  else if (unit === 'jour') date.setUTCDate(date.getUTCDate() + period - 1);
  else date.setUTCDate(date.getUTCDate() + (period - 1) * 7);
  return date.toISOString().slice(0, 10);
}

/**
 * GP-T16 « passage GP03 → GP04 : conservation des données » — another model for a file already started: everything
 * the person wrote stays (SWOT, objectives, canvas, chronogram, checklist, indicators, mode and tools); what the new
 * model proposes is added after it, unless the same text is already there, within the limits of the file.
 */
export function switchModel(dossier, model) {
  return { ...mergeProposal(dossier, model), model: model.id, models: (dossier.models ?? []).filter((id) => id !== model.id) };
}

/** What a model proposes, added after what the file holds — the same text is kept once (« actions communes instanciées une seule fois »). */
function mergeProposal(dossier, model) {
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
    swot: merge(dossier.swot, proposal.swot, 60, 'S'),
    strategies: merge(dossier.strategies, proposal.strategies, 20, 'T'),
    smart: merge(dossier.smart, proposal.smart, 30, 'O'),
    chrono: { ...dossier.chrono, items: merge(dossier.chrono.items, proposal.chrono.items, 60, 'A') },
    etapes: merge(dossier.etapes ?? [], proposal.etapes, 30, 'E'),
    checklist: merge(dossier.checklist, proposal.checklist, 60, 'C'),
    indicators: merge(dossier.indicators, proposal.indicators, 30, 'I'),
  };
}

/**
 * test.txt B4, GP-T02 / GP-T15: another model combined with the main one (« une PMI exportatrice combine GP09 et
 * GP12 »). Its steps, controls, SWOT, objectives and activities are added once; the main model stays; the
 * obligations stay the organisation's, shared by the models; the costs stay the project's, never counted twice.
 */
export function combineModel(dossier, model) {
  if (model.id === dossier.model || (dossier.models ?? []).includes(model.id)) return dossier;
  return { ...mergeProposal(dossier, model), models: [...(dossier.models ?? []), model.id] };
}

/** A combined model taken off: what it brought stays in the file (« masquées, non supprimées »). */
export function uncombineModel(dossier, id) {
  return { ...dossier, models: (dossier.models ?? []).filter((m) => m !== id) };
}

// test.txt B4 (part 03 « Extensions »): what each extension adds to the file — one step with the compartment that
// carries it out, and its controls. The client's words where the document has them (« activer extension employeur,
// paie, budget et obligations sociales »); the steps stay in French, as the models.
export const PROJECT_EXTENSIONS = ['employeur', 'innovation', 'investissement', 'international', 'devises', 'qualite', 'sous_traitance', 'financement'];
export const EXTENSION_STEPS = {
  employeur: { label: 'Activer l’employeur', proof: 'Affiliation CNAS, contrats, premier bulletin.', tab: 'payroll', checks: ['Extension employeur : paie, budget et obligations sociales activés ; déclarations CNAS issues du dossier.'] },
  innovation: { label: 'Protéger et tester l’innovation', proof: 'Hypothèses testées, preuve d’antériorité ou dépôt.', tab: 'validation', checks: ['Innovation : hypothèses documentées, résultats de tests et décisions tracés ; aucun avantage présumé.'] },
  investissement: { label: 'Planifier l’investissement', proof: 'Plan CAPEX, devis, tableau d’amortissement.', tab: 'funding', checks: ['Investissement : CAPEX distinct de l’OPEX ; amortissements et TVA distingués.'] },
  international: { label: 'Encadrer les opérations internationales', proof: 'Contrat, domiciliation, déclaration en douane, apurement.', tab: 'trade', checks: ['International : chaque opération garde son contrat, ses justificatifs et son suivi de marge.'] },
  devises: { label: 'Suivre le change', proof: 'Cours datés et sourcés, rapatriement suivi.', tab: 'trade', checks: ['Devises : cours daté et sourcé à chaque opération ; écarts de change constatés.'] },
  qualite: { label: 'Mettre sous contrôle la qualité', proof: 'Plan de contrôle, non-conformités traitées.', tab: 'production', checks: ['Qualité : critères de réception définis ; réserves documentées.'] },
  sous_traitance: { label: 'Contractualiser la sous-traitance', proof: 'Contrat, réception, retenues.', tab: 'purchasing', checks: ['Sous-traitance : réception avant paiement ; pièces du sous-traitant tenues.'] },
  financement: { label: 'Obtenir le financement', proof: 'Accord de financement, fonds confirmés distincts du demandé.', tab: 'funding', checks: ['Financement : fonds confirmés distincts du demandé ; échéancier de remboursement suivi.'] },
};

/** An extension on: its step and its controls, once. Off: its step is taken off while nothing was done on it. */
export function toggleExtension(dossier, key, on) {
  const ext = EXTENSION_STEPS[key];
  const list = dossier.extensions ?? [];
  const source = `ext:${key}`;
  if (on) {
    if (list.includes(key)) return dossier;
    const steps = dossier.etapes ?? [];
    const checks = dossier.checklist ?? [];
    const has = (rows, label) => rows.some((r) => r.label.trim().toLowerCase() === label.trim().toLowerCase());
    return {
      ...dossier,
      extensions: [...list, key],
      etapes: has(steps, ext.label) || steps.length >= 30 ? steps : [...steps, { id: newId('E'), label: ext.label, proof: ext.proof, status: 'a_faire', reason: null, source }],
      checklist: [...checks, ...ext.checks.filter((c) => !has(checks, c)).map((label) => ({ id: newId('C'), label, done: false }))].slice(0, Math.max(60, checks.length)),
    };
  }
  return { ...dossier, extensions: list.filter((k) => k !== key), etapes: (dossier.etapes ?? []).filter((s) => !(s.source === source && s.status === 'a_faire')) };
}

// 2026-12-15 (the client: « le référentiel de gestion de projet doit avoir des intégrations pour chaque public cible,
// tout comme les schémas comptables »): the business model of each public. The organisations' publics mirror
// MODEL_OF_PUBLIC of server/src/constants/finProjectDossier.js.
// 2026-12-20 (the client: « la gestion de projet doit toucher que celle en ligne avec les projets auto-entrepreneurs »):
// the models an organisation of this public may use; a public not listed keeps the twelve.
export const MODELS_OF_PUBLIC = { 'PUB-02': ['GP01'] };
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

// test.txt B5 (2026-12-16), part 07 « Intégration financière » of the client's référentiel: « prévoir 36 mois mensuels
// en trois scénarios (prudent, central, favorable) ; pour un projet court, utiliser la durée de l'opération. Ajouter
// une prévision glissante de trésorerie à 13 semaines. » Hypotheses, in the project's currency units: « le
// prévisionnel est distinct de la comptabilité réelle » and nothing here creates an entry, a sale or a payment.
export const FORECAST_SCENARIOS = ['prudent', 'central', 'favorable'];
export const DEFAULT_FORECAST = {
  horizon: 36,
  startAt: null,
  openingCash: 0,
  minCash: 0,
  price: 0,
  quantity: 0,
  growth: 0,
  variableCost: 0,
  fixedCosts: 0,
  capex: 0,
  funding: 0,
  collectionDelay: 0,
  paymentDelay: 0,
  scenarios: { prudent: { volume: 0.8, cost: 1.1 }, favorable: { volume: 1.2, cost: 0.95 } },
};

const round2 = (v) => Math.round(v * 100) / 100;

/**
 * One scenario, month by month, and what the référentiel asks of it:
 * « CA prévisionnel = Σ quantités × prix net HT » (billing and collection apart), « marge variable = CA HT − coûts
 * variables », « seuil de rentabilité = charges fixes / taux de marge variable positif ; unités = charges fixes / marge
 * unitaire positive », « trésorerie = solde initial + encaissements − décaissements ; alerte sur le minimum »,
 * « BFR = créances d'exploitation − dettes d'exploitation, hors trésorerie », « runway = trésorerie disponible /
 * consommation nette mensuelle moyenne positive ».
 */
export function forecastScenario(f, scenario) {
  const factors = scenario === 'central' ? { volume: 1, cost: 1 } : f.scenarios[scenario];
  const months = [];
  for (let m = 1; m <= f.horizon; m += 1) {
    const quantity = f.quantity * factors.volume * (1 + f.growth / 100) ** (m - 1);
    const revenue = quantity * f.price;
    const variable = quantity * f.variableCost * factors.cost;
    const fixed = f.fixedCosts * factors.cost;
    months.push({ month: m, quantity: round2(quantity), revenue: round2(revenue), variable: round2(variable), margin: round2(revenue - variable), fixed: round2(fixed), result: round2(revenue - variable - fixed) });
  }
  let cash = f.openingCash;
  for (const row of months) {
    const billed = months[row.month - 1 - f.collectionDelay];
    const incurred = months[row.month - 1 - f.paymentDelay];
    row.receipts = round2((billed?.revenue ?? 0) + (row.month === 1 ? f.funding : 0));
    row.payments = round2((incurred ? incurred.variable + incurred.fixed : 0) + (row.month === 1 ? f.capex : 0));
    cash += row.receipts - row.payments;
    row.cash = round2(cash);
    row.alert = row.cash < f.minCash;
  }
  const unitMargin = f.price - f.variableCost * factors.cost;
  const marginRate = f.price > 0 ? unitMargin / f.price : null;
  const fixed = f.fixedCosts * factors.cost;
  const lowest = months.reduce((low, row) => (low === null || row.cash < low.cash ? row : low), null);
  // Operating receivables and payables at the end of the horizon: what is billed or incurred and not yet settled.
  const tail = (delay, pick) => months.slice(Math.max(0, months.length - delay)).reduce((sum, row) => sum + pick(row), 0);
  const flows = months.map((row) => row.receipts - row.payments - (row.month === 1 ? f.funding - f.capex : 0));
  const burn = flows.length ? -flows.reduce((a, b) => a + b, 0) / flows.length : 0;
  const available = f.openingCash + f.funding - f.capex;
  return {
    scenario,
    months,
    revenue: round2(months.reduce((s, r) => s + r.revenue, 0)),
    result: round2(months.reduce((s, r) => s + r.result, 0)),
    marginRate: marginRate === null ? null : round2(marginRate * 10000) / 10000,
    breakEven: marginRate > 0 ? round2(fixed / marginRate) : null,
    breakEvenUnits: unitMargin > 0 ? Math.ceil(fixed / unitMargin - 1e-9) : null,
    lowest: lowest ? { month: lowest.month, cash: lowest.cash } : null,
    firstAlert: months.find((row) => row.alert)?.month ?? null,
    closingCash: months.length ? months[months.length - 1].cash : f.openingCash,
    bfr: round2(tail(f.collectionDelay, (r) => r.revenue) - tail(f.paymentDelay, (r) => r.variable + r.fixed)),
    // No net consumption: the runway is not a number (« consommation nette mensuelle moyenne positive »).
    runway: burn > 0 && available > 0 ? round2(available / burn) : null,
  };
}

/**
 * AE correctifs T10 (2026-12-20) — the project's financing plan, apart from the scenarios: « Achat prévu 150 000 +
 * besoin de caisse 50 000 ; apport projet 120 000 → besoin 200 000, financement manquant 80 000 ». The need is the
 * investment plus the minimum cash to keep; the resources are the starting cash plus the contributions and loans; what
 * is missing is never negative (a surplus is shown as such). A forecast only: nothing reaches the real cash.
 */
export function financingPlan(f) {
  const need = round2(f.capex + f.minCash);
  const resources = round2(f.openingCash + f.funding);
  return { need, resources, gap: round2(Math.max(0, need - resources)), surplus: round2(Math.max(0, resources - need)) };
}

/** The 13-week rolling cash, from the central scenario: each week carries its share of the month it starts in. */
export function rollingCash(f, start = new Date()) {
  const central = forecastScenario(f, 'central');
  const origin = f.startAt ? new Date(`${f.startAt}T00:00:00Z`) : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const day0 = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  let cash = null;
  const weeks = [];
  for (let w = 0; w < 13; w += 1) {
    const from = new Date(day0.getTime() + w * 7 * 86_400_000);
    const index = (from.getUTCFullYear() - origin.getUTCFullYear()) * 12 + from.getUTCMonth() - origin.getUTCMonth();
    const row = index >= 0 ? central.months[index] : null;
    const before = index > 0 ? central.months[index - 1] : null;
    if (cash === null) cash = index <= 0 ? f.openingCash : (before?.cash ?? central.closingCash);
    const days = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 0)).getUTCDate();
    const share = 7 / days;
    const receipts = row ? round2(row.receipts * share) : 0;
    const payments = row ? round2(row.payments * share) : 0;
    cash = round2(cash + receipts - payments);
    weeks.push({ week: w + 1, from: from.toISOString().slice(0, 10), receipts, payments, cash, alert: cash < f.minCash, outside: !row });
  }
  return weeks;
}
