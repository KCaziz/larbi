// P13-05, lot A (2026-11-23): the organisations of the client's « Référentiel
// unique Professionnels, Commerce, Diaspora ».
//
// Its rule, repeated on every line of tab 01_PUBLICS: A PUBLIC GRANTS NO
// RIGHT. What a person may do in an organisation comes from their ROLE there,
// and — for the roles that need one — a MANDATE in force, all checked by the
// server on every request (DEC-008, CNV-07).

// The ten publics (tab 01_PUBLICS). They choose a home, a path and indicators.
export const ORGANIZATION_PUBLICS = ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07', 'PUB-08', 'PUB-09', 'PUB-10'];

// The roles of tab 22_AUTORISATIONS that apply to the modules built so far,
// each with the line it comes from. Payroll, HR, projects and stock gain their
// own actions with their lots; the role exists now so a person can be invited.
export const ORGANIZATION_ROLES = [
  'owner', // DRT-001, DRT-015 — titulaire / dirigeant
  'finance_manager', // DRT-002, DRT-018 — gestionnaire / responsable financier
  'accountant_internal', // DRT-019 — comptable interne
  'accountant_external', // DRT-003, DRT-020 — comptable externe / cabinet, under mandate
  'collaborator', // DRT-016 — collaborateur
  'project_manager', // DRT-006 — chef de projet
  'storekeeper', // DRT-007 — magasinier / achats
  'hr_manager', // DRT-005, DRT-017 — responsable RH (no amounts by default)
  'reader', // DRT-036 — lecteur
];

// The roles whose every access needs a mandate in force (DRT-003: « mandat
// révocable et vérifié sur chaque requête »; DRT-020: « jamais d'accès sans
// mandat client »).
export const MANDATED_ROLES = ['accountant_external'];

export const MANDATE_SCOPES = ['finance', 'documents'];

// What each action needs. `org.read` is every member: knowing which
// organisation you are in is not a figure.
const FINANCE_READERS = ['owner', 'finance_manager', 'accountant_internal', 'accountant_external', 'collaborator', 'project_manager', 'reader'];
export const PERMISSIONS = {
  'org.read': ORGANIZATION_ROLES,
  'org.update': ['owner'],
  'members.manage': ['owner'],
  'mandates.manage': ['owner'],
  'journal.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'finance.read': FINANCE_READERS,
  // DRT-007: the storekeeper records suppliers, never documents or payments.
  'contacts.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator', 'storekeeper'],
  'documents.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  'payments.write': ['owner', 'finance_manager', 'accountant_internal'],
  // Lot C (2026-11-23). DRT-007: the storekeeper records receptions and stock
  // movements, and sees quantities — never the values (those need finance.read).
  'stock.read': [...FINANCE_READERS, 'storekeeper'],
  'stock.write': ['owner', 'finance_manager', 'accountant_internal', 'storekeeper'],
  'budget.write': ['owner', 'finance_manager', 'accountant_internal'],
  // The opening cash balance of the 13-week plan: a fact about the bank, set by those who handle payments.
  'cash.write': ['owner', 'finance_manager', 'accountant_internal'],
  // Lot D: international operations, their costs, file and reception.
  'trade.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  // Audit 2026-12-03: READING the international operations and the projects is
  // closed too when the organisation's public has no such module (the lists
  // answered a liberal profession, empty but open). Same readers as before.
  'trade.read': FINANCE_READERS,
  'project.read': ORGANIZATION_ROLES,
  // Lot E (CNV-14): those who manage EVERY project; the others reach a project only through its share.
  'project.manage': ['owner', 'finance_manager', 'accountant_internal'],
  // The patrimony is never shared with a project's members (ECR-0374).
  'patrimony.read': ['owner', 'finance_manager'],
  'patrimony.write': ['owner', 'finance_manager'],
  // Lot G. DRT-005: human resources see no amount; the HR manager keeps the register and decides absences.
  'hr.read': ['owner', 'hr_manager', 'finance_manager'],
  'hr.manage': ['owner', 'hr_manager'],
  // A request to a partner shares the organisation's data: its managers decide (ECR-0161).
  'partners.request': ['owner', 'finance_manager'],
  'crowdfunding.manage': ['owner', 'finance_manager'],
  // Lot G, second part. Payroll: amounts, so not every HR reader; a run is
  // validated by another person than the one who prepared it.
  'payroll.read': ['owner', 'hr_manager', 'finance_manager', 'accountant_internal'],
  'payroll.manage': ['owner', 'hr_manager', 'finance_manager'],
  // Accounting: the accountants, the external one under a « finance » mandate.
  'ledger.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'ledger.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  // R24: the tax calendar and the annual return, the regime declared.
  'tax.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'tax.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  // R26: the start-up's validation workshop — read by every member, written by those who carry the project.
  'validation.read': ORGANIZATION_ROLES,
  'validation.write': ['owner', 'finance_manager', 'project_manager', 'collaborator'],
  // Lot P (2026-12-06): the PMI's production. The référentiel names no production role: those who read
  // the stock read it, those who move it record it, with the collaborator (default, modifiable). Costs and
  // values only for those who read the figures (finance.read), as for the stock (DRT-007).
  'production.read': [...FINANCE_READERS, 'storekeeper'],
  'production.write': ['owner', 'finance_manager', 'accountant_internal', 'storekeeper', 'collaborator'],
  // Lot Q (2026-12-06): purchasing. The référentiel names no purchasing role. DEFAULT, modifiable: those who
  // write documents order; the owner and the finance manager approve (« approuver »); the storekeeper
  // receives (DRT-007: quantities, never the prices — those need finance.read).
  'purchase.read': [...FINANCE_READERS, 'storekeeper'],
  'purchase.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  'purchase.approve': ['owner', 'finance_manager'],
  'purchase.receive': ['owner', 'finance_manager', 'accountant_internal', 'storekeeper', 'collaborator'],
  // Lot Q, 2nd part (DEFAULT, modifiable): the depots and counts by those who move the stock; customer
  // orders by those who write documents, delivered by them and the storekeeper; cost centres and their keys
  // by the finance people, read by those who read the figures.
  'depot.write': ['owner', 'finance_manager', 'accountant_internal', 'storekeeper'],
  'salesorder.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  'salesorder.deliver': ['owner', 'finance_manager', 'accountant_internal', 'storekeeper', 'collaborator'],
  'analytics.read': FINANCE_READERS,
  'analytics.write': ['owner', 'finance_manager', 'accountant_internal'],
};

// The scope of mandate each action reaches, for a mandated role.
export const MANDATE_SCOPE_OF = {
  'finance.read': ['finance', 'documents'],
  'journal.read': ['finance'],
  'org.read': ['finance', 'documents'],
  'stock.read': ['finance', 'documents'],
  'production.read': ['finance', 'documents'],
  'purchase.read': ['finance', 'documents'],
  'analytics.read': ['finance'],
  // Audit 2026-12-03: the same reach as the actions they replace (finance.read, org.read).
  'trade.read': ['finance', 'documents'],
  'project.read': ['finance', 'documents'],
  'ledger.read': ['finance'],
  'ledger.write': ['finance'],
  'tax.read': ['finance'],
  'tax.write': ['finance'],
};

// R24: an accounting firm (R23) keeps the books of a client from its own space,
// under a mandate in force covering « finance »: the request says which firm
// (`X-Cabinet`) and which organisation (`X-Organisation`). It acts as the
// external accountant, for these actions only.
export const FIRM_HEADER = 'x-cabinet';
export const FIRM_ACTIONS = ['org.read', 'finance.read', 'ledger.read', 'ledger.write', 'tax.read', 'tax.write'];

export const permissionsOf = (role) => Object.keys(PERMISSIONS).filter((action) => PERMISSIONS[action].includes(role));

// The header that says which organisation a request is about. The addresses
// of the API do not change (decision of 2026-11-23): without the header, the
// person's own organisation is used, as before.
export const ORGANIZATION_HEADER = 'x-organisation';
