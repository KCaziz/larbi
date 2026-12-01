import { BadgeCent, Boxes, Briefcase, Building2, Calculator, FileBadge, FolderKanban, Gauge, Globe2, Handshake, House, ReceiptText, ShieldAlert, UserCog, Users, Wallet, Wrench } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { useOrganisation } from '../../lib/organisation.js';

// The parts of an organisation, by theme (R20), each with its icon and, since
// R22, its own address (/pro/ventes, /international/import-export...): they
// are the menu of the business spaces' sidebar.
export const TAB_GROUPS = [
  { key: 'steer', tabs: ['home', 'steer', 'tools', 'watch'] },
  { key: 'trade', tabs: ['sales', 'stock', 'trade'] },
  { key: 'funding', tabs: ['projects', 'funding'] },
  { key: 'people', tabs: ['hr', 'payroll', 'accounting'] },
  { key: 'organisation', tabs: ['company', 'team'] },
];
export const TAB_ICONS = {
  home: House,
  steer: Wallet,
  tools: Wrench,
  // R25: la veille réglementaire.
  watch: ShieldAlert,
  sales: ReceiptText,
  stock: Boxes,
  trade: Globe2,
  projects: FolderKanban,
  funding: Handshake,
  hr: Users,
  payroll: BadgeCent,
  accounting: Calculator,
  company: FileBadge,
  team: UserCog,
};
export const GROUP_ICONS = { steer: Gauge, trade: Briefcase, funding: Handshake, people: Users, organisation: Building2 };
export const TAB_SLUGS = {
  home: '',
  steer: 'pilotage',
  tools: 'outils',
  watch: 'veille',
  sales: 'ventes',
  stock: 'stock',
  trade: 'import-export',
  projects: 'projets',
  funding: 'financement',
  hr: 'rh',
  payroll: 'paie',
  accounting: 'comptabilite',
  company: 'fiche',
  team: 'equipe',
};
export const tabOfSlug = (slug) => Object.keys(TAB_SLUGS).find((key) => TAB_SLUGS[key] === (slug ?? '')) ?? null;

// R22: import-export and the diaspora projects belong to the international
// space; the professional space has the rest.
const ONLY_INTERNATIONAL = ['trade', 'projects'];
export const tabsOfSpace = (space) => Object.keys(TAB_ICONS).filter((key) => space === 'international' || !ONLY_INTERNATIONAL.includes(key));

/** The parts the person's role reaches (the server checks again on every request). */
export function allowedTabs(space, permissions = [], hasBusiness = true) {
  const can = (action) => permissions.includes(action);
  const readsFinance = hasBusiness && can('finance.read');
  const tabs = [
    readsFinance && 'home',
    readsFinance && 'sales',
    can('stock.read') && 'stock',
    readsFinance && 'trade',
    // Lot E: every member reaches the projects shared with them (CNV-14).
    can('org.read') && 'projects',
    // Lot G: partners and crowdfunding; human resources without payroll.
    can('org.read') && 'funding',
    can('hr.read') && 'hr',
    // Lot G, second part: payroll and accounting, on default rules until confirmed.
    can('payroll.read') && 'payroll',
    can('ledger.read') && 'accounting',
    // Lot F: copilot, search, simulators and comparators.
    can('org.read') && 'tools',
    // R25: every member reads the rules that concern the organisation.
    can('org.read') && 'watch',
    readsFinance && 'steer',
    // R20: the company file (NIF, RC, NIS), read by every member, changed by the holder.
    can('org.read') && 'company',
    (can('members.manage') || can('journal.read')) && 'team',
  ].filter(Boolean);
  const ofSpace = tabsOfSpace(space);
  return tabs.filter((key) => ofSpace.includes(key));
}

/** The sidebar's view of the current organisation: the parts it may show. */
export function useBusinessTabs(space) {
  const [organisationId] = useOrganisation();
  // The organisation in the address only to read again when it changes.
  // Outside a business space: nothing to read (the personal space has no organisation).
  const business = useApi(space ? `/fin/entreprise?o=${encodeURIComponent(organisationId ?? '')}&s=${space}` : null);
  const hasBusiness = Boolean(business.data?.entreprise);
  return { hasBusiness, tabs: hasBusiness ? allowedTabs(space, business.data?.permissions ?? []) : [] };
}
