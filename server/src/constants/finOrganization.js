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
  // Point 18 (24/12): approving or refusing the revision of a budget line, by someone other than its author.
  'budget.approve': ['owner', 'finance_manager'],
  // R22-03: ticking the steps of the public's start guide.
  'journey.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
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
  // R42 (2026-12-09): reading the campaigns and the receivables to finance, as finance.read did; preparing a
  // batch of receivables, as partners.request did. Their own actions so they follow their public (finPublicModules).
  'crowdfunding.read': FINANCE_READERS,
  'factoring.read': FINANCE_READERS,
  'factoring.write': ['owner', 'finance_manager'],
  // Lot G, second part. Payroll: amounts, so not every HR reader; a run is
  // validated by another person than the one who prepared it.
  'payroll.read': ['owner', 'hr_manager', 'finance_manager', 'accountant_internal'],
  'payroll.manage': ['owner', 'hr_manager', 'finance_manager'],
  // SRV-0011/SRV-0035 (24/12): taking payroll OUT of the platform (the annual statement, a printed bulletin) is its
  // own sharing policy, narrower than reading it: the owner and the HR manager only (default, modifiable here).
  'payroll.export': ['owner', 'hr_manager'],
  // Accounting: the accountants, the external one under a « finance » mandate.
  'ledger.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'ledger.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  // R24: the tax calendar and the annual return, the regime declared.
  'tax.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'tax.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  // R26: the start-up's validation workshop — read by every member, written by those who carry the project.
  'validation.read': ORGANIZATION_ROLES,
  'validation.write': ['owner', 'finance_manager', 'project_manager', 'collaborator'],
  // TST-00120 (2026-12-24): validating a forecast is the manager's act, not the author's by right.
  'validation.approve': ['owner', 'finance_manager'],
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
  // Lot S (2026-12-07): the shareholders' register (ECR-0069) — who holds what is read by those who read
  // the figures, and changed by the owner and the finance manager only (DEFAULT, modifiable).
  'captable.read': ['owner', 'finance_manager', 'accountant_internal'],
  'captable.write': ['owner', 'finance_manager'],
  // ECR-0253 (2026-12-07): recurring invoicing — read with the figures, kept by those who write the invoices.
  'recurring.read': FINANCE_READERS,
  'recurring.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  // ECR-0073 (2026-12-07): the cash register — read with the figures, kept by those who handle the cash (DEFAULT).
  'cashbook.read': FINANCE_READERS,
  'cashbook.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  // ECR-0084 / ECR-0122 (2026-12-07): the working capital — read with the figures, recorded by finance.
  'workingcap.read': FINANCE_READERS,
  'workingcap.write': ['owner', 'finance_manager', 'accountant_internal'],
  // Startups — capital et investisseurs (2026-12-07): rounds, data room, investor packs. Read like the register;
  // only the owner and the finance manager share outside (DEFAULT).
  'investors.read': ['owner', 'finance_manager', 'accountant_internal'],
  'investors.write': ['owner', 'finance_manager'],
  // ECR-0006 (2026-12-07): the document vault, common to every public. A confidential document is read by the
  // owner, the finance manager and the internal accountant only (DEFAULT).
  'vault.read': [...FINANCE_READERS, 'hr_manager'],
  'vault.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator', 'hr_manager'],
  'vault.confidential': ['owner', 'finance_manager', 'accountant_internal'],
  // G1 (2026-12-21): the stamp is printed by everyone who prints a document, kept by the owner and the finance manager.
  'stamp.read': [...FINANCE_READERS, 'hr_manager'],
  'stamp.write': ['owner', 'finance_manager'],
  // ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (2026-12-07): imports of CSV / Excel files. Each type also needs
  // the right of what it creates (contacts.write, stock.write, documents.write, ledger.write).
  // ECR-0332: the firm reads the import assistant of its client; each type still needs the right of what it creates, so under mandate only the ledger entries can be imported.
  'imports.read': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'imports.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  // ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07): management reports — read with the figures; generated, saved
  // and shared by finance (DEFAULT).
  // ECR-0075 (2026-12-07): what clients owe; setting a credit limit or approving a sale beyond it.
  'customers.read': FINANCE_READERS,
  'customers.credit': ['owner', 'finance_manager'],
  'reports.read': FINANCE_READERS,
  'reports.write': ['owner', 'finance_manager', 'accountant_internal'],
  // ECR-0103 (2026-12-09): the financial debts — read like the figures, kept by those who keep the books.
  'debt.read': FINANCE_READERS,
  'debt.write': ['owner', 'finance_manager', 'accountant_internal'],
  'riskmap.read': FINANCE_READERS,
  'riskmap.write': ['owner', 'finance_manager', 'accountant_internal'],
  // test.txt E4 / E6 (2026-12-22): the performance ratios and their limits; the plan of actions.
  'ratios.read': FINANCE_READERS,
  // ECR-0005 (2026-12-23): the centre where the data to correct is gathered — each group inside is read only with the role of its part.
  'corrections.read': FINANCE_READERS,
  'ratios.write': ['owner', 'finance_manager', 'accountant_internal'],
  'actions.read': FINANCE_READERS,
  'financingneed.read': FINANCE_READERS,
  'actions.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
  // R42-04 (2026-12-10): the auto-entrepreneur's formalities — read by its members, kept by those who run it.
  'formalities.read': FINANCE_READERS,
  'formalities.write': ['owner', 'finance_manager'],
  // ECR-0182 (2026-12-07): the risks and incidents of the projects — no amount, read by every member; kept by
  // those who run the projects; arbitrated by the owner and the finance manager (DEFAULT).
  'projectrisk.read': ORGANIZATION_ROLES,
  'projectrisk.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator', 'project_manager'],
  'projectrisk.decide': ['owner', 'finance_manager'],
  // ECR-0051 (2026-12-07): the move to a larger structure — read by the finance readers, kept by those who run the money.
  'transition.read': FINANCE_READERS,
  // test.txt C2 (2026-12-16): the statements of a small entity's cash accounting (PE01 to PE04) — read with the
  // figures; its closing inventory kept by those who keep the books.
  'smallbooks.read': FINANCE_READERS,
  'smallbooks.write': ['owner', 'finance_manager', 'accountant_internal', 'accountant_external'],
  'transition.write': ['owner', 'finance_manager', 'accountant_internal'],
  // test.txt I.8: a value entered for an indicator the platform does not compute.
  'indicators.write': ['owner', 'finance_manager', 'accountant_internal', 'collaborator'],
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
  'recurring.read': ['finance', 'documents'],
  'cashbook.read': ['finance'],
  'workingcap.read': ['finance'],
  'vault.read': ['documents'],
  'reports.read': ['finance'],
  'customers.read': ['finance'],
  'projectrisk.read': ['finance', 'documents'],
  'debt.read': ['finance'],
  'riskmap.read': ['finance'],
  'ratios.read': ['finance'],
  'corrections.read': ['finance'],
  'actions.read': ['finance'],
  'financingneed.read': ['finance'],
  'formalities.read': ['documents'],
  'crowdfunding.read': ['finance', 'documents'],
  'factoring.read': ['finance', 'documents'],
  'transition.read': ['finance'],
  'smallbooks.read': ['finance'],
  'smallbooks.write': ['finance'],
  // Audit 2026-12-03: the same reach as the actions they replace (finance.read, org.read).
  'trade.read': ['finance', 'documents'],
  'project.read': ['finance', 'documents'],
  'ledger.read': ['finance'],
  'ledger.write': ['finance'],
  'imports.read': ['finance'],
  'imports.write': ['finance'],
  'tax.read': ['finance'],
  'tax.write': ['finance'],
};

// R24: an accounting firm (R23) keeps the books of a client from its own space,
// under a mandate in force covering « finance »: the request says which firm
// (`X-Cabinet`) and which organisation (`X-Organisation`). It acts as the
// external accountant, for these actions only.
export const FIRM_HEADER = 'x-cabinet';
// test.txt C4 (2026-12-16): and the small entities' statements (PE01 to PE04)
// of the publics without full books, which the firm usually prepares.
export const FIRM_ACTIONS = ['org.read', 'finance.read', 'ledger.read', 'ledger.write', 'tax.read', 'tax.write', 'smallbooks.read', 'smallbooks.write', 'imports.read', 'imports.write'];

export const permissionsOf = (role) => Object.keys(PERMISSIONS).filter((action) => PERMISSIONS[action].includes(role));

// The header that says which organisation a request is about. The addresses
// of the API do not change (decision of 2026-11-23): without the header, the
// person's own organisation is used, as before.
export const ORGANIZATION_HEADER = 'x-organisation';
