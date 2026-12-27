// R25-01 / R25-02 (2026-12-02, the client): « chaque public doit avoir ses
// propres solutions distinctes tels que défini dans les cahiers des charges ».
// The modules of each public, read from tab 01_PUBLICS (its home, its path,
// its options) and from the « Publics » column of tab 02_ECRANS (the screens
// written for it). A module that is not in a public's list does not exist for
// its organisations: not in their menu, and refused by the server (403
// `moduleNotForPublic`) whatever the role.
//
// Every public has its home, its budget and cash, its tools, the regulatory
// watch, its file and its team; the rest depends on the public:
//   - sales: invoices, quotes, payments (fees for a liberal profession);
//   - stock; trade (micro-importation, import-export); projects (the
//     diaspora's projects and patrimony); funding (partners, crowdfunding);
//   - hr, payroll; accounting (books and taxes).
export const BUSINESS_MODULES = ['validation', 'investors', 'cash', 'sales', 'recurring', 'stock', 'purchasing', 'workingcap', 'analytics', 'production', 'trade', 'projects', 'patrimony', 'funding', 'factoring', 'crowdfunding', 'captable', 'debt', 'hr', 'payroll', 'accounting', 'ledger', 'transition', 'formalities', 'smallbooks'];

// R42 (2026-12-09, the client: « il y a bien des erreurs pour chaque public cible … pour les auto-entrepreneurs
// le circuit dépasse largement celui de l'auto-entrepreneur »): a part of a screen is a module too, given to
// the publics of its screen in the « Publics » column of 02_ECRANS (FINCLUDIA Referentiel Unique):
//   - recurring    ECR-0253 facturation récurrente: PL, AE, Startup, PME;
//   - workingcap   ECR-0084 / ECR-0096 / ECR-0122 BFR: Micro, PME, PMI (and the importers, who hold a stock);
//   - factoring    ECR-0104 factures mobilisables: PME;
//   - crowdfunding ECR-0301 / ECR-0302 / ECR-0305 financement participatif: Start-uppeur, Startup, Micro, PME;
//   - captable     ECR-0069 registre des associés: Start-uppeur, Startup;
//   - debt         ECR-0103 dette et couverture, ECR-0286 suivi post-financement: Startup, Micro, PME, PMI;
//   - ledger       ECR-0243 to ECR-0249 plan SCF, journaux, balance, clôture, états: Startup, PME, PMI (and the
//                  import-export company); « accounting » alone is the obligations and the tax return
//                  (G12 of the IFU for the Auto-entrepreneur).
// And R42: the project management is its own space, for every public (ECR-0177 to ECR-0182, « Tous les publics
// habilités »); the patrimony stays the diaspora's.
export const PUBLIC_MODULES = {
  // Profession libérale: fees, charges, obligations, financing (no stock, no staff module).
  'PUB-01': ['sales', 'recurring', 'projects', 'funding', 'accounting', 'smallbooks'],
  // Auto-entrepreneur: sales, invoices, threshold, tax and social obligations.
  // ECR-0051 (2026-12-07): the move to a larger structure (Auto_Entrepreneurs, Micro_Importation).
  'PUB-02': ['formalities', 'sales', 'recurring', 'projects', 'funding', 'accounting', 'transition', 'smallbooks'],
  // Start-uppeur (before registration): idea, budget, milestones, financing —
  // no invoices, no books presumed (« pas d'états comptables présumés »).
  // R26: and its validation workshop (hypotheses, tests, milestones).
  // 2026-12-07: valuation and dilution, data room, investor pack (ECR-0068, ECR-0070, ECR-0218, ECR-0220).
  'PUB-03': ['validation', 'investors', 'projects', 'funding', 'crowdfunding', 'captable'],
  // Startup: sales, team and payroll, books, fund raising.
  // Lot Q, 2nd part: cost centres (ECR-0263: Startups, PME, PMI; ECR-0230: PME).
  'PUB-04': ['validation', 'investors', 'sales', 'recurring', 'analytics', 'projects', 'funding', 'crowdfunding', 'captable', 'debt', 'hr', 'payroll', 'accounting', 'ledger'],
  // Micro-entreprise: cash, sales, expenses, stock, margins.
  // R27 (le client): « une PME ou PMI dans le cadre de son exercice pourrait
  // bien faire des opérations d'importation et d'exportation » — PUB-06 and
  // PUB-07 have the import-export operations too.
  // Lot Q (2026-12-06): the purchasing chain (ECR-0258 to ECR-0260) of the Micro-entreprise, PME and PMI.
  // ECR-0073 (2026-12-07): the cash register, specific to the Micro-entreprise.
  'PUB-05': ['cash', 'sales', 'stock', 'purchasing', 'workingcap', 'projects', 'funding', 'crowdfunding', 'debt', 'hr', 'payroll', 'accounting', 'smallbooks'],
  'PUB-06': ['sales', 'recurring', 'stock', 'purchasing', 'workingcap', 'analytics', 'trade', 'projects', 'funding', 'factoring', 'crowdfunding', 'debt', 'hr', 'payroll', 'accounting', 'ledger'],
  // Lot P (2026-12-06, public_cible 07_PMI): production — sites, BOMs, orders, consumptions, quality.
  'PUB-07': ['sales', 'stock', 'purchasing', 'workingcap', 'analytics', 'production', 'trade', 'projects', 'funding', 'debt', 'hr', 'payroll', 'accounting', 'ledger'],
  // Micro-importateur: operations, landed cost, documents, stock and sale.
  // R63-02 (2026-12-27, MI-14 and MI-18): the micro-importer orders, receives, isolates and releases, reserves and delivers.
  'PUB-08': ['trade', 'sales', 'stock', 'purchasing', 'workingcap', 'projects', 'transition', 'smallbooks'],
  // Importateur / exportateur: operations, partners, payments, customs, FX.
  'PUB-09': ['trade', 'sales', 'stock', 'workingcap', 'projects', 'funding', 'accounting', 'ledger'],
  // Diaspora entrepreneuriale: projects in Algeria, patrimony, budgets, proofs.
  'PUB-10': ['projects', 'patrimony', 'investors', 'funding'],
};

/** The modules of an organisation; one without a public (older data) keeps every module. */
export const modulesOf = (publicKey) => PUBLIC_MODULES[publicKey] ?? BUSINESS_MODULES;

// The module an action belongs to (actions of constants/finOrganization.js).
// Actions that are not listed (org.read, finance.read, documents...) are
// common to every public.
export const ACTION_MODULE = {
  'transition.read': 'transition',
  // test.txt C1 / C2: the cash accounting of the small entities (PE01 to PE04).
  'smallbooks.read': 'smallbooks',
  'smallbooks.write': 'smallbooks',
  'transition.write': 'transition',
  'validation.read': 'validation',
  'validation.write': 'validation',
  'stock.read': 'stock',
  'stock.write': 'stock',
  'purchase.read': 'purchasing',
  'purchase.write': 'purchasing',
  'purchase.approve': 'purchasing',
  'purchase.receive': 'purchasing',
  'depot.write': 'purchasing',
  'salesorder.write': 'purchasing',
  'salesorder.deliver': 'purchasing',
  'analytics.read': 'analytics',
  'analytics.write': 'analytics',
  'production.read': 'production',
  'production.write': 'production',
  'trade.write': 'trade',
  'trade.read': 'trade',
  'project.read': 'projects',
  'project.manage': 'projects',
  'patrimony.read': 'patrimony',
  'patrimony.write': 'patrimony',
  'hr.read': 'hr',
  'hr.manage': 'hr',
  'payroll.read': 'payroll',
  'payroll.manage': 'payroll',
  'payroll.export': 'payroll',
  'ledger.read': 'ledger',
  'ledger.write': 'ledger',
  'tax.read': 'accounting',
  'tax.write': 'accounting',
  'partners.request': 'funding',
  // R42: the parts of the financing screen that are not every public's.
  'crowdfunding.read': 'crowdfunding',
  'crowdfunding.manage': 'crowdfunding',
  'factoring.read': 'factoring',
  'factoring.write': 'factoring',
  'captable.read': 'captable',
  'captable.write': 'captable',
  'debt.read': 'debt',
  'debt.write': 'debt',
  // R42-04: ECR-0036 to ECR-0038 « Démarches » — the Auto-entrepreneur's alone.
  'formalities.read': 'formalities',
  'formalities.write': 'formalities',
  'recurring.read': 'recurring',
  'recurring.write': 'recurring',
  'cashbook.read': 'cash',
  'cashbook.write': 'cash',
  // ECR-0084 / ECR-0096 / ECR-0122: the working capital (Micro, PME, PMI, importers).
  'workingcap.read': 'workingcap',
  'workingcap.write': 'workingcap',
  // ECR-0182: the risks of a project belong to the projects (R42: their own space).
  'projectrisk.read': 'projects',
  'projectrisk.write': 'projects',
  'projectrisk.decide': 'projects',
  'investors.read': 'investors',
  'investors.write': 'investors',
};

/** Is this action open to an organisation of this public? */
export const actionOpenTo = (action, publicKey) => {
  const module = ACTION_MODULE[action];
  return !module || modulesOf(publicKey).includes(module);
};

// R42 (2026-12-10): the books (ECR-0243 to ECR-0249) are the screens of the « Comptable », the PME, the PMI and the
// Startup. A liberal profession, an auto-entrepreneur or a micro-enterprise does not keep them itself, but the
// accounting firm it gave a mandate to (ECR-0251) keeps them for it — its G13 or its return comes from them.
export const BOOKS_KEPT_BY_FIRM = ['PUB-01', 'PUB-02', 'PUB-05'];
export const actionOpenToRole = (action, publicKey, role) =>
  actionOpenTo(action, publicKey) || (role === 'accountant_external' && ACTION_MODULE[action] === 'ledger' && BOOKS_KEPT_BY_FIRM.includes(publicKey));

// The account type a person registers with names their public (tab 01).
export const PUBLIC_OF_ACCOUNT_TYPE = {
  'profession-liberale': 'PUB-01',
  'auto-entrepreneur': 'PUB-02',
  // R27: the startup being created, then the operating startup.
  'startup-creation': 'PUB-03',
  startup: 'PUB-04',
  'micro-entreprise': 'PUB-05',
  pme: 'PUB-06',
  pmi: 'PUB-07',
  'micro-importateur': 'PUB-08',
  'import-export': 'PUB-09',
  diaspora: 'PUB-10',
};
