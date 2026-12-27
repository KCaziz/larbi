import { Archive, ArrowUpRight, BadgeCent, Compass, FileSpreadsheet, PieChart, Boxes, ShoppingCart, Briefcase, Building2, Calculator, Factory, FileBadge, FolderKanban, Gauge, Globe2, Handshake, House, Landmark, Lightbulb, ReceiptText, ShieldAlert, ShieldCheck, UserCog, Users, Wallet, Wrench } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { useOrganisation, usePublicWindow } from '../../lib/organisation.js';

// The parts of an organisation, by theme (R20), each with its icon and, since
// R22, its own address (/pro/ventes, /international/import-export...): they
// are the menu of the business spaces' sidebar.
export const TAB_GROUPS = [
  { key: 'steer', tabs: ['home', 'steer', 'reports', 'risks', 'analytics', 'tools', 'watch'] },
  { key: 'trade', tabs: ['sales', 'purchasing', 'stock', 'production', 'trade'] },
  { key: 'funding', tabs: ['validation', 'projects', 'patrimony', 'funding', 'transition'] },
  { key: 'people', tabs: ['hr', 'payroll', 'accounting'] },
  { key: 'organisation', tabs: ['documents', 'company', 'team'] },
];
// R41-04 (2026-12-09, the client found the PME « un peu faible »): the PME's menu follows its own navigation
// (03_NAVIGATION of public_cible/06_FINCLUDIA_PME.xlsx) — Direction financière, Performance, Trésorerie,
// Pilotage, Financement — then its activity and its organisation. Each part says, in its name, the screens of
// the workbook it holds.
// R42 (2026-12-09, the client: « il y a bien des erreurs pour chaque public cible … pour les auto-entrepreneurs le
// circuit dépasse largement celui de l'auto-entrepreneur »): every public's menu follows its own navigation, tab
// 03_NAVIGATION of its workbook (public_cible/*.xlsx) — its categories, in its order. A part a public does not
// have (module, role) is simply absent; the projects open the project space.
const ORGANISATION = { key: 'organisation', tabs: ['documents', 'company', 'team'] };
const TAB_GROUPS_BY_PUBLIC = {
  // 03_FINCLUDIA_Professions_Liberales: Accueil, Honoraires, Charges, Obligations, Pilotage, Financement.
  'PUB-01': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'fees', tabs: ['sales'] },
    { key: 'pilotage', tabs: ['steer', 'reports', 'projects'] },
    { key: 'obligations', tabs: ['accounting', 'watch'] },
    { key: 'financing', tabs: ['funding', 'tools'] },
    { ...ORGANISATION, key: 'practice' },
  ],
  // 01_FINCLUDIA_Auto_Entrepreneurs: Accueil, Démarches, Ventes, Gestion, Obligations, Développement.
  'PUB-02': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'formalities', tabs: ['company', 'documents'] },
    { key: 'selling', tabs: ['sales'] },
    { key: 'management', tabs: ['steer', 'reports'] },
    { key: 'obligations', tabs: ['accounting', 'watch'] },
    { key: 'growth', tabs: ['funding', 'transition', 'projects', 'tools'] },
    { key: 'organisation', tabs: ['team'] },
  ],
  // 04_FINCLUDIA_Startuppeurs_Startups: Accueil, Validation, Modèle, Création, Pilotage, Financement.
  'PUB-03': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'validation', tabs: ['validation'] },
    { key: 'pilotage', tabs: ['steer', 'projects', 'reports', 'tools', 'watch'] },
    { key: 'financing', tabs: ['funding'] },
    ORGANISATION,
  ],
  'PUB-04': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'validation', tabs: ['validation'] },
    { key: 'pilotage', tabs: ['steer', 'sales', 'analytics', 'projects', 'reports', 'tools', 'watch'] },
    { key: 'financing', tabs: ['funding', 'risks'] },
    { key: 'activity', tabs: ['hr', 'payroll', 'accounting'] },
    ORGANISATION,
  ],
  // 05_FINCLUDIA_Micro_Entreprises: Accueil, Vendre, Acheter, Gérer, Prévoir, Se développer.
  'PUB-05': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'selling', tabs: ['sales'] },
    { key: 'buying', tabs: ['purchasing'] },
    { key: 'managing', tabs: ['stock', 'hr', 'payroll'] },
    { key: 'forecasting', tabs: ['steer', 'reports', 'projects'] },
    { key: 'growth', tabs: ['accounting', 'funding', 'risks', 'watch', 'tools'] },
    ORGANISATION,
  ],
  // R41-04: 06_FINCLUDIA_PME — Direction financière, Performance, Trésorerie, Pilotage, Financement.
  'PUB-06': [
    { key: 'direction', tabs: ['home'] },
    { key: 'performance', tabs: ['accounting', 'analytics', 'reports'] },
    { key: 'treasury', tabs: ['steer', 'sales', 'purchasing', 'stock'] },
    { key: 'pilotage', tabs: ['projects', 'risks', 'tools', 'watch'] },
    { key: 'financing', tabs: ['funding'] },
    { key: 'activity', tabs: ['trade', 'hr', 'payroll'] },
    ORGANISATION,
  ],
  // 07_FINCLUDIA_PMI: Accueil, Production, Qualité, Coûts, Stocks, Finances, Investissements.
  'PUB-07': [
    { key: 'industrial', tabs: ['home'] },
    { key: 'production', tabs: ['production'] },
    { key: 'costs', tabs: ['analytics', 'accounting', 'reports'] },
    { key: 'stocks', tabs: ['stock', 'purchasing'] },
    { key: 'finances', tabs: ['steer', 'risks', 'funding'] },
    { key: 'investments', tabs: ['projects', 'tools'] },
    { key: 'activity', tabs: ['sales', 'trade', 'hr', 'payroll', 'watch'] },
    ORGANISATION,
  ],
  // 02_FINCLUDIA_Micro_Importation: the micro-importation, then its management.
  'PUB-08': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'microImport', tabs: ['trade', 'stock', 'sales'] },
    { key: 'management', tabs: ['steer', 'reports', 'projects'] },
    { key: 'growth', tabs: ['transition', 'tools', 'watch'] },
    ORGANISATION,
  ],
  // 08_FINCLUDIA_Commerce_International: the operations, then their finances.
  'PUB-09': [
    { key: 'welcome', tabs: ['home'] },
    { key: 'internationalTrade', tabs: ['trade'] },
    { key: 'activity', tabs: ['sales', 'stock'] },
    { key: 'finances', tabs: ['steer', 'accounting', 'funding', 'reports'] },
    { key: 'pilotage', tabs: ['projects', 'tools', 'watch'] },
    ORGANISATION,
  ],
  // 09_FINCLUDIA_Diaspora: the projects in Algeria and the patrimony, then their financing.
  'PUB-10': [
    { key: 'welcome', tabs: ['home'] },
    // test.txt D1: « Investir en Algérie » (ECR-0379).
    { key: 'diaspora', tabs: ['projects', 'invest', 'patrimony'] },
    { key: 'financing', tabs: ['funding'] },
    { key: 'pilotage', tabs: ['steer', 'reports', 'tools', 'watch'] },
    ORGANISATION,
  ],
};
/** The groups of the menu of an organisation of this public. */
export const tabGroupsOf = (publicKey) => TAB_GROUPS_BY_PUBLIC[publicKey] ?? TAB_GROUPS;
export const TAB_ICONS = {
  home: House,
  steer: Wallet,
  tools: Wrench,
  // R25: la veille réglementaire.
  watch: ShieldAlert,
  // R26: the start-up's validation workshop.
  validation: Lightbulb,
  sales: ReceiptText,
  stock: Boxes,
  // Lot Q (2026-12-06): the purchasing chain; cost centres.
  purchasing: ShoppingCart,
  analytics: PieChart,
  // Lot P (2026-12-06): the PMI's production.
  production: Factory,
  trade: Globe2,
  projects: FolderKanban,
  funding: Handshake,
  hr: Users,
  payroll: BadgeCent,
  accounting: Calculator,
  // ECR-0006 / ECR-0004 (2026-12-07): the vault and the imports, common to every public.
  documents: Archive,
  // ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07): management reports.
  reports: FileSpreadsheet,
  // R42 (2026-12-09): the risks of the projects moved to the project space (/projets/risques); this part is the
  // debt and its coverage (ECR-0103), for the publics that have the debt module.
  risks: ShieldCheck,
  // R42: the diaspora's patrimony, a part of its own (it was under the projects).
  patrimony: Landmark,
  invest: Compass,
  // ECR-0051 (2026-12-07): the move to a larger structure (PUB-02, PUB-08).
  transition: ArrowUpRight,
  company: FileBadge,
  team: UserCog,
};
export const GROUP_ICONS = { steer: Gauge, trade: Briefcase, funding: Handshake, people: Users, organisation: Building2 };
export const TAB_SLUGS = {
  home: '',
  steer: 'pilotage',
  tools: 'outils',
  watch: 'veille',
  validation: 'validation',
  sales: 'ventes',
  purchasing: 'achats',
  analytics: 'analytique',
  stock: 'stock',
  production: 'production',
  trade: 'import-export',
  projects: 'projets',
  patrimony: 'patrimoine',
  invest: 'investir',
  funding: 'financement',
  hr: 'rh',
  payroll: 'paie',
  accounting: 'comptabilite',
  documents: 'documents',
  reports: 'rapports',
  risks: 'dette',
  transition: 'evolution',
  company: 'fiche',
  team: 'equipe',
};
// Former addresses still reached from a bookmark.
const OLD_SLUGS = { risques: 'risks' };
export const tabOfSlug = (slug) => Object.keys(TAB_SLUGS).find((key) => TAB_SLUGS[key] === (slug ?? '')) ?? OLD_SLUGS[slug] ?? null;
// R42 (2026-12-09): the projects are a space of their own; the part « Projets » of a business space opens it.
export const PROJECT_SPACE_HOME = '/projets';

// R22: import-export and the diaspora projects belong to the international
// space; the professional space has the rest.
// R27: import-export too for the PME and the PMI (their public's modules decide).
// R41-04 (2026-12-09): the projects too for the Micro-entreprise, the PME and the PMI (their modules decide).
const ONLY_INTERNATIONAL = ['invest'];
const ONLY_PROFESSIONAL = ['validation'];
export const tabsOfSpace = (space) => Object.keys(TAB_ICONS).filter((key) => (space === 'international' ? !ONLY_PROFESSIONAL.includes(key) : !ONLY_INTERNATIONAL.includes(key)));

// R25-01 (2026-12-02): the parts that are modules of a public
// (server: constants/finPublicModules.js). The others — home, budget and
// cash, tools, regulatory watch, file, team — belong to every public.
export const MODULE_TABS = ['validation', 'sales', 'purchasing', 'analytics', 'stock', 'production', 'trade', 'projects', 'patrimony', 'invest', 'funding', 'hr', 'payroll', 'accounting', 'transition'];
// The parts a public names in its own words (business.pilot.tabsByPublic).
const OWN_LABELS = {
  'PUB-01': ['sales', 'accounting', 'steer', 'funding'],
  'PUB-02': ['sales', 'accounting', 'company', 'steer', 'funding', 'transition'],
  'PUB-03': ['funding'],
  'PUB-05': ['home', 'steer', 'accounting'],
  'PUB-06': ['home', 'accounting', 'analytics', 'steer', 'sales', 'purchasing', 'stock', 'projects', 'risks', 'tools', 'funding'],
  'PUB-07': ['stock', 'home', 'analytics', 'steer'],
  'PUB-08': ['trade', 'sales', 'company'],
  'PUB-09': ['trade'],
  'PUB-10': ['projects', 'funding', 'patrimony'],
};
export const tabLabelKey = (key, publicKey) => (OWN_LABELS[publicKey]?.includes(key) ? `business.pilot.tabsByPublic.${publicKey}.${key}` : `business.pilot.tabs.${key}`);

/** The parts the person's role reaches (the server checks again on every request). */
export function allowedTabs(space, permissions = [], hasBusiness = true, modules = null) {
  const can = (action) => permissions.includes(action);
  const readsFinance = hasBusiness && can('finance.read');
  const tabs = [
    readsFinance && 'home',
    readsFinance && 'sales',
    // Lot Q: suppliers, purchase orders, receptions (PUB-05, PUB-06, PUB-07).
    can('purchase.read') && 'purchasing',
    // Lot Q, 2nd part: cost centres and keys (PUB-04, PUB-06, PUB-07).
    can('analytics.read') && 'analytics',
    can('stock.read') && 'stock',
    // Lot P: sites, BOMs, manufacturing orders, consumptions, quality (PUB-07).
    can('production.read') && 'production',
    readsFinance && 'trade',
    // Lot E: every member reaches the projects shared with them (CNV-14) — in the project space (R42).
    can('org.read') && 'projects',
    // R42: the diaspora's patrimony (PUB-10).
    can('patrimony.read') && 'patrimony',
    // test.txt D1: « Investir en Algérie », with the diaspora's module (every member reads it).
    can('org.read') && 'invest',
    // Lot G: partners and crowdfunding; human resources without payroll.
    can('org.read') && 'funding',
    can('hr.read') && 'hr',
    // Lot G, second part: payroll and accounting, on default rules until confirmed.
    can('payroll.read') && 'payroll',
    // R42: the books (ledger) or, for the Auto-entrepreneur and the liberal profession, the tax obligations alone.
    (can('ledger.read') || can('tax.read')) && 'accounting',
    // Lot F: copilot, search, simulators and comparators.
    can('org.read') && 'tools',
    // R25: every member reads the rules that concern the organisation.
    can('org.read') && 'watch',
    // R26: the validation workshop, for the publics that have it (PUB-03, PUB-04).
    can('validation.read') && 'validation',
    readsFinance && 'steer',
    // ECR-0006 / ECR-0004 (2026-12-07): the vault and the imports.
    (can('vault.read') || can('imports.read')) && 'documents',
    // ECR-0149 / ECR-0150 / ECR-0151 (2026-12-07).
    hasBusiness && can('reports.read') && 'reports',
    // ECR-0103 (2026-12-09): the debt and its coverage (the risks of the projects are in the project space, R42).
    hasBusiness && can('debt.read') && 'risks',
    // ECR-0051 (2026-12-07): the move to a larger structure (Auto-entrepreneurs, Micro-importation).
    hasBusiness && can('transition.read') && 'transition',
    // R20: the company file (NIF, RC, NIS), read by every member, changed by the holder.
    can('org.read') && 'company',
    (can('members.manage') || can('journal.read')) && 'team',
  ].filter(Boolean);
  const ofSpace = tabsOfSpace(space);
  // test.txt D1: « Investir en Algérie » comes with the diaspora's patrimony module.
  const moduleOf = (key) => (key === 'invest' ? 'patrimony' : key);
  const ofPublic = (key) => !Array.isArray(modules) || modules.length === 0 || !MODULE_TABS.includes(key) || modules.includes(moduleOf(key));
  return tabs.filter((key) => ofSpace.includes(key) && ofPublic(key));
}

/** The sidebar's view of the current organisation: the parts it may show. */
export function useBusinessTabs(space) {
  const [organisationId] = useOrganisation();
  const [publicWindow] = usePublicWindow();
  // The organisation in the address only to read again when it changes.
  // Outside a business space: nothing to read (the personal space has no organisation).
  const business = useApi(space ? `/fin/entreprise?o=${encodeURIComponent(organisationId ?? '')}&s=${space}&p=${publicWindow ?? ''}` : null);
  const hasBusiness = Boolean(business.data?.entreprise);
  return {
    hasBusiness,
    publicKey: business.data?.entreprise?.publicKey ?? null,
    tabs: hasBusiness ? allowedTabs(space, business.data?.permissions ?? [], true, business.data?.modules ?? null) : [],
  };
}
