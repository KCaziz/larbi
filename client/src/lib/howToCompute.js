// What to do so that a « non calculé » becomes a figure (recette R8-08).
//
// Every answer of the engine lists the inputs it was computed from
// (`entrees_snapshot`). When the result is missing, the first input that is
// missing (null, or an empty count) says what the person has to give, and
// where. The order matters: the most specific input first. Returns
// { key, to } — `key` under `fincludia.howTo`, `to` the screen — or a general
// « record your movements » when nothing more precise is known.
const RULES = [
  [/capital_fonds_urgence/, 'reserveFund', '/app/objectifs/fonds-urgence'],
  [/depenses_essentielles/, 'essentialExpenses', '/app/objectifs/fonds-urgence'],
  [/cible_mois/, 'reserveTarget', '/app/objectifs/fonds-urgence'],
  [/revenu|ressource/, 'income', '/app/budgets/revenus'],
  [/budget|alloue|enveloppe/, 'budget', '/app/budgets/nouveau'],
  [/contribution/, 'contribution', '/app/objectifs'],
  [/echeance|date_cible/, 'goalDate', '/app/objectifs'],
  [/dette|mensualite/, 'debts', '/app/dettes'],
  [/epargne/, 'savings', '/app/objectifs'],
  [/solde|compte/, 'accounts', '/app/comptes'],
  [/depense|mouvement/, 'movements', '/app/mouvements/nouveau'],
];

// The figures whose answer shares its inputs with others: the figure itself
// says what it needs (spending needs movements, not income).
const BY_FORMULA = {
  'PB-F004': ['income', '/app/budgets/revenus'],
  F002: ['income', '/app/budgets/revenus'],
  F001: ['income', '/app/budgets/revenus'],
  'PB-F005': ['movements', '/app/mouvements/nouveau'],
  F003: ['movements', '/app/mouvements/nouveau'],
};

// R42 (2026-12-09): the figures of the project space say what to do there, on their own screen.
const PROJECTS = {
  E030: ['businessProjectExpense', '/projets/couts'],
  E031: ['businessProjectExpense', '/projets/couts'],
  E032: ['businessProjectExpense', '/projets/couts'],
  E033: ['businessProjectMilestone', '/projets/jalons'],
  E034: ['businessProjectExpense', '/projets/couts'],
  E108: ['projectApprove', '/projets/tableau-de-bord'],
  E109: ['projectMilestoneDates', '/projets/jalons'],
  E110: ['businessProjectExpense', '/projets/couts'],
  E111: ['projectMilestoneDates', '/projets/jalons'],
  E112: ['businessProjectExpense', '/projets/couts'],
  E113: ['projectCommitted', '/projets/couts'],
  E114: ['businessProjectExpense', '/projets/couts'],
  E115: ['projectGain', '/projets/nouveau'],
  // test.txt B5: the final cost needs the rest to do not yet committed, entered under the costs.
  E116: ['projectRemaining', '/projets/couts'],
  E117: ['projectRemaining', '/projets/couts'],
};

const BUSINESS = {
  ...Object.fromEntries(['E001', 'E002', 'E003', 'E004', 'E005', 'E006', 'E007', 'E008', 'E009', 'E010', 'E011', 'E014'].map((id) => [id, 'businessDocuments'])),
  E012: 'businessCost',
  E013: 'businessQuote',
  // Lot C.
  E015: 'businessStock',
  E016: 'businessDocuments',
  E017: 'businessDocuments',
  E018: 'businessDocuments',
  E019: 'businessNature',
  E020: 'businessDocuments',
  E021: 'businessBudget',
  E022: 'businessBalance',
  E023: 'businessBalance',
  E024: 'businessBalance',
  // Lot D.
  E025: 'businessTradeCost',
  E026: 'businessTradeReception',
  E027: 'businessTradeSale',
  E028: 'businessDocuments',
  E029: 'businessTradeCost',
  // MI-28 (2026-12-27, « la marge d'opération renvoie à la gestion budgétaire »): the operation figures open the
  // operations, never the personal budget.
  E074: 'businessTradeCost',
  E075: 'businessTradeSale',
  E076: 'businessTradeSale',
  E077: 'businessTradePieces',
  // Lot E.
  E030: 'businessProjectExpense',
  E031: 'businessProjectExpense',
  E032: 'businessProjectExpense',
  E033: 'businessProjectMilestone',
  E034: 'businessProjectExpense',
  E035: 'businessHoldingRate',
  // Lot G.
  E036: 'businessHr',
  E037: 'businessHr',
  E038: 'businessHr',
  E039: 'businessCampaign',
  E040: 'businessCampaign',
  // Lot G, second part.
  E041: 'businessPayroll',
  E042: 'businessPayroll',
  E043: 'businessPayroll',
  E044: 'businessLedgerChart',
  E045: 'businessLedger',
  E046: 'businessLedger',
  E047: 'businessLedger',
  // Lot I.
  E048: 'partnerCohort',
  E049: 'partnerCohort',
  E050: 'partnerCohort',
  E051: 'partnerProgram',
  E052: 'partnerCohort',
  E053: 'partnerFiles',
  // P13-01.
  E054: 'investLab',
  E055: 'investLab',
  E056: 'investLab',
  E057: 'investLab',
  // P13-02.
  E058: 'academyModule',
  E059: 'academyModule',
  // Lot D bis.
  E060: 'businessRisk',
  E061: 'businessFx',
  E062: 'businessFx',
  // Lot F bis.
  E063: 'businessPassport',
  E064: 'businessFinancing',
  E065: 'businessPassport',
  // Lot I bis.
  E066: 'partnerTraining',
  E067: 'partnerTraining',
  // test.txt D2: the indicators of the « matrice des parcours ».
  ...Object.fromEntries(['E118', 'E119'].map((id) => [id, 'businessDocuments'])),
  ...Object.fromEntries(['E121', 'E122', 'E123', 'E124', 'E125', 'E126', 'E127', 'E128', 'E129'].map((id) => [id, 'businessProduction'])),
  E130: 'businessRecurring',
  E131: 'businessRecurring',
  E132: 'businessTradeReception',
  E133: 'businessTradeSale',
  E134: 'businessTradeReception',
};

const isMissing = (value) => value === null || value === undefined || value === 0 || (Array.isArray(value) && value.length === 0);

export function howToCompute(answer) {
  // Recette R10-05: no income received yet, but incomes ARE declared — the
  // thing to do is to confirm the one that arrived, not to type it again
  // (which made duplicates).
  if (answer?.formule_id === 'PB-F004' && answer?.entrees_snapshot?.ressources_recurrentes > 0) return { key: 'incomeToConfirm', to: '/app/aujourdhui' };
  // Recette R12-02: the reste à vivre needs an income and the fixed charges; its
  // instalments at 0 are an answer (no debt), never the thing to do.
  if (answer?.formule_id === 'F006') {
    const inputs = answer.entrees_snapshot ?? {};
    if (inputs.revenus_nets_mensuels === null || inputs.revenus_nets_mensuels === undefined) return { key: 'income', to: '/app/budgets/revenus' };
    return { key: 'essentialExpenses', to: '/app/objectifs/fonds-urgence' };
  }
  // Audit 2026-12-03: the cost of the subscriptions needs a subscription, not an
  // income (« Coût annuel des abonnements… ajoutez vos revenus » made no sense).
  if (answer?.entrees_snapshot && 'abonnements' in answer.entrees_snapshot) return { key: 'subscriptions', to: '/app/calendrier/regulier' };
  // P13-05, lot B: a business figure is computed from the business's own
  // documents, never from personal movements.
  const project = PROJECTS[answer?.formule_id];
  if (project) return { key: project[0], to: project[1] };
  const business = BUSINESS[answer?.formule_id];
  if (business) return { key: business, to: business.startsWith('partner') ? '/app/partenaire' : business === 'investLab' ? '/app/investlab' : business === 'academyModule' ? '/app/progression' : business.startsWith('businessTrade') ? '/pro/import-export' : '/pro' };
  const known = BY_FORMULA[answer?.formule_id];
  if (known) return { key: known[0], to: known[1] };
  const inputs = answer?.entrees_snapshot ?? {};
  const missing = Object.entries(inputs)
    .filter(([, value]) => isMissing(value))
    .map(([name]) => name);
  for (const [pattern, key, to] of RULES) {
    if (missing.some((name) => pattern.test(name))) return { key, to };
  }
  return { key: 'movements', to: '/app/mouvements/nouveau' };
}
