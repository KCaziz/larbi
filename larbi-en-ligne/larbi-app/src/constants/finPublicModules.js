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
export const BUSINESS_MODULES = ['validation', 'investors', 'cash', 'sales', 'stock', 'purchasing', 'analytics', 'production', 'trade', 'projects', 'patrimony', 'funding', 'hr', 'payroll', 'accounting', 'transition'];

export const PUBLIC_MODULES = {
  // Profession libérale: fees, charges, obligations, financing (no stock, no staff module).
  'PUB-01': ['sales', 'funding', 'accounting'],
  // Auto-entrepreneur: sales, invoices, threshold, tax and social obligations.
  // ECR-0051 (2026-12-07): the move to a larger structure (Auto_Entrepreneurs, Micro_Importation).
  'PUB-02': ['sales', 'funding', 'accounting', 'transition'],
  // Start-uppeur (before registration): idea, budget, milestones, financing —
  // no invoices, no books presumed (« pas d'états comptables présumés »).
  // R26: and its validation workshop (hypotheses, tests, milestones).
  // 2026-12-07: valuation and dilution, data room, investor pack (ECR-0068, ECR-0070, ECR-0218, ECR-0220).
  'PUB-03': ['validation', 'investors', 'funding'],
  // Startup: sales, team and payroll, books, fund raising.
  // Lot Q, 2nd part: cost centres (ECR-0263: Startups, PME, PMI; ECR-0230: PME).
  'PUB-04': ['validation', 'investors', 'sales', 'analytics', 'funding', 'hr', 'payroll', 'accounting'],
  // Micro-entreprise: cash, sales, expenses, stock, margins.
  // R27 (le client): « une PME ou PMI dans le cadre de son exercice pourrait
  // bien faire des opérations d'importation et d'exportation » — PUB-06 and
  // PUB-07 have the import-export operations too.
  // Lot Q (2026-12-06): the purchasing chain (ECR-0258 to ECR-0260) of the Micro-entreprise, PME and PMI.
  // ECR-0073 (2026-12-07): the cash register, specific to the Micro-entreprise.
  // R41-04 (2026-12-09): the projects too (« Projets financiers », ECR-0101; « Gérer un projet » of the
  // Micro-entreprise's journey) — budget, milestones, proven expenses, shares. The patrimony stays the diaspora's.
  'PUB-05': ['cash', 'sales', 'stock', 'purchasing', 'projects', 'funding', 'hr', 'payroll', 'accounting'],
  'PUB-06': ['sales', 'stock', 'purchasing', 'analytics', 'trade', 'projects', 'funding', 'hr', 'payroll', 'accounting'],
  // Lot P (2026-12-06, public_cible 07_PMI): production — sites, BOMs, orders, consumptions, quality.
  'PUB-07': ['sales', 'stock', 'purchasing', 'analytics', 'production', 'trade', 'projects', 'funding', 'hr', 'payroll', 'accounting'],
  // Micro-importateur: operations, landed cost, documents, stock and sale.
  'PUB-08': ['trade', 'sales', 'stock', 'transition'],
  // Importateur / exportateur: operations, partners, payments, customs, FX.
  'PUB-09': ['trade', 'sales', 'stock', 'funding', 'accounting'],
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
  'ledger.read': 'accounting',
  'ledger.write': 'accounting',
  'tax.read': 'accounting',
  'tax.write': 'accounting',
  'partners.request': 'funding',
  'crowdfunding.manage': 'funding',
  'captable.read': 'funding',
  'captable.write': 'funding',
  'recurring.read': 'sales',
  'recurring.write': 'sales',
  'cashbook.read': 'cash',
  'cashbook.write': 'cash',
  // ECR-0084 / ECR-0122: the working capital, where there is a stock (Micro, PME, PMI, importers).
  'workingcap.read': 'stock',
  'workingcap.write': 'stock',
  'investors.read': 'investors',
  'investors.write': 'investors',
};

/** Is this action open to an organisation of this public? */
export const actionOpenTo = (action, publicKey) => {
  const module = ACTION_MODULE[action];
  return !module || modulesOf(publicKey).includes(module);
};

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
