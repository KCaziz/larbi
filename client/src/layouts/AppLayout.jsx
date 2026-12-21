import { useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { bestNavMatch, navLinkProps } from '../lib/navMatch.js';
import { useTranslation } from 'react-i18next';
import { Award, BadgeCheck, GraduationCap, House, LifeBuoy, Menu, MessagesSquare, Settings, X } from 'lucide-react';
import { useAuth } from '../auth/useAuth.js';
import { BUSINESS_SPACES, openedSpaces, rememberSpace, rememberedSpace, spaceByKey, spaceOfPath } from '../config/spaces.js';
import { PROJECT_VIEWS } from '../pages/projets/projectViews.js';
import { CABINET_VIEWS } from '../pages/cabinet/cabinetViews.js';
import { TAB_ICONS, TAB_SLUGS, tabGroupsOf, tabLabelKey, useBusinessTabs } from '../pages/entreprise/businessTabs.js';
import { useApi } from '../lib/useApi.js';
import { WRITE_DONE_EVENT } from '../lib/api.js';
import { useRevealOnAction } from '../lib/useRevealOnAction.js';
import { APP_NAV, NAV_SECTIONS, SETTINGS_LINKS, visibleEntries } from '../config/appNavigation.js';
import ChatbotWidget from '../components/assistant/ChatbotWidget.jsx';
import { AnalyticsTracker } from '../components/analytics/Analytics.jsx';
import QuickAdd from '../components/fincludia/QuickAdd.jsx';
import AppTopBar from '../components/layout/AppTopBar.jsx';
import DraftsBanner from '../components/layout/DraftsBanner.jsx';
import SideNav, { useSidebarFold } from '../components/layout/SideNav.jsx';
import { ASSISTANT_OPEN_EVENT } from '../lib/finControls.js';
import { screensFromSections } from '../lib/screenSearch.js';
import './AppLayout.css';

// The application's own window (P8-02): apart from the showcase site, with
// its own top bar, its sidebar and, on a phone, a bottom navigation (tab
// 03B). The menu is the client's final one, identical for every profile; the
// adults-only entries leave it only for a declared minor, and the server
// refuses those routes whatever the menu shows.
//
// Widths, as the client wrote them: a fixed sidebar from 1 200 px, a
// collapsible one between 768 and 1 199 px, a bottom bar with a « Plus »
// sheet below 768 px.
export default function AppLayout() {
  const { t, i18n } = useTranslation();
  useRevealOnAction();
  const { pathname } = useLocation();
  const { user } = useAuth();
  // R22 (2026-11-29): three spaces closed to one another — the page says which
  // one (/app personal, /pro, /international); a page they all share
  // (learning, notifications...) keeps the menu of the last one used.
  // R42: and the project space, once a business space is opened.
  const spaces = openedSpaces(user);
  const pathSpace = spaceOfPath(pathname);
  const space = pathSpace ?? rememberedSpace(user);
  const personal = space === 'particulier';
  const projects = space === 'projets';
  const cabinet = space === 'cabinet';
  const businessSpace = BUSINESS_SPACES.includes(space) ? space : null;
  const opened = spaces.join(',');
  useEffect(() => {
    if (pathSpace && opened.split(',').includes(pathSpace)) rememberSpace(pathSpace);
  }, [pathSpace, opened]);
  const business = useBusinessTabs(businessSpace);
  const journey = useApi('/fin/parcours');
  const declaredMinor = journey.data?.mineurDeclare === true;
  // The count beside « Aujourd'hui »: what is left to do (answer D3). Read
  // again when data changes (any write says so), when « Aujourd'hui » is
  // opened, and otherwise at most once a minute while moving from page to
  // page: it is a full computation (about half a second), and recomputing it
  // on every page only for this number slowed every page down (navigation
  // test, 2026-11-17).
  const today = useApi(personal ? '/fin/aujourdhui' : null);
  const [todayReadAt, setTodayReadAt] = useState(() => Date.now());
  // A save anywhere makes the count stale: the next page reads it again.
  useEffect(() => {
    const stale = () => setTodayReadAt(0);
    window.addEventListener(WRITE_DONE_EVENT, stale);
    return () => window.removeEventListener(WRITE_DONE_EVENT, stale);
  }, []);
  const badges = { today: today.data?.aujourdhui?.aFaire?.total ?? 0 };
  const entries = personal ? visibleEntries(APP_NAV, { declaredMinor }) : projects ? projectEntries() : cabinet ? cabinetEntries() : businessEntries(businessSpace, business);
  const settings = visibleEntries(SETTINGS_LINKS, { declaredMinor }).filter((link) => personal || link.common);

  // The sidebar can be folded to its icons and unfolded (recette R4-01).
  const { toggled, folded, toggle } = useSidebarFold('fincludia.sidebar');
  const [moreOpen, setMoreOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);
  // A new page closes the phone sheet (adjusting state during render rather
  // than in an effect, as the rest of the application does).
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMoreOpen(false);
    if (personal && (pathname === '/app/aujourdhui' || Date.now() - todayReadAt > 60_000)) {
      setTodayReadAt(Date.now());
      today.reload();
    }
  }

  const toSide = (entry) => ({
    key: entry.key,
    labelKey: entry.labelKey,
    id: entry.id,
    to: entry.to,
    end: entry.end,
    label: t(entry.labelKey),
    icon: entry.icon,
    badge: badges[entry.key] ?? 0,
    badgeLabel: badges[entry.key] > 0 ? t('appNav.toDo', { count: badges[entry.key] }) : undefined,
  });
  // The six sections of the menu (answer D3 and the improvements retained).
  const sections = (personal ? NAV_SECTIONS : projects ? PROJECT_SECTIONS : cabinet ? CABINET_SECTIONS : businessSections(business.publicKey)).map((section) => ({
    key: section.key,
    title: t(section.labelKey),
    entries: entries.filter((entry) => entry.section === section.key).map(toSide),
  })).filter((section) => section.entries.length > 0);

  // 2026-12-12 (the client): the identity first — names for every account, the
  // professional identity for a professional space — then the space.
  if ((user?.identityMissing ?? []).length > 0) return <Navigate to="/identite" replace />;
  // A space this account has not opened: never shown (the server refuses its
  // data anyway) — back to the space it has, or to the choice.
  if (pathSpace && !spaces.includes(pathSpace)) return <Navigate to={spaces.length > 1 ? '/mes-espaces' : spaceByKey(spaces[0]).home} replace />;

  return (
    <div className="app-shell">
      <a href="#app-main" className="skip-link">
        {t('appNav.skipToContent')}
      </a>
      <div className="app-body">
        <SideNav
          label={t('appNav.label')}
          home={spaceByKey(space).home}
          sections={sections}
          promo={personal}
          toggled={toggled}
          foot={[
            { key: 'space', to: '/app/parametres', label: t('appNav.mySpace'), icon: Settings },
            { key: 'help', label: t('appNav.helpSupport'), icon: LifeBuoy, onClick: () => document.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT)) },
          ]}
        />
        <div className="app-column">
          <AppTopBar app={personal ? 'budget' : space} space={space} menu={{ folded, onToggle: toggle }} screens={personal ? null : screensFromSections(sections, { keywords: BUSINESS_KEYWORDS, alt: (entry) => (i18n.language === 'fr' || !entry.labelKey ? [] : [i18n.getFixedT('fr')(entry.labelKey)]) })} />
          <main id="app-main" className="app-main">
            <DraftsBanner />
            <Outlet />
            {personal && <QuickAdd />}
          </main>
        </div>
      </div>

      {/* Phone: the four daily entries and « Plus » for everything else. */}
      <nav className="app-bottom-nav" aria-label={t('appNav.label')}>
        {entries
          .filter((entry, index) => (personal ? entry.mobile : index < 4))
          .map((entry) => (
            <NavLink key={entry.key} to={entry.to} end={entry.end} className="app-bottom-link">
              <entry.icon size={20} aria-hidden="true" />
              <span>{t(entry.labelKey)}</span>
              {badges[entry.key] > 0 && <span className="app-nav-badge">{badges[entry.key]}</span>}
            </NavLink>
          ))}
        <button type="button" className="app-bottom-link" aria-expanded={moreOpen} aria-controls="app-more" onClick={() => setMoreOpen((value) => !value)}>
          {moreOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          <span>{t('appNav.more')}</span>
        </button>
      </nav>
      {moreOpen && (
        <div id="app-more" className="app-more-sheet">
          <NavList entries={entries.filter((entry, index) => (personal ? !entry.mobile : index >= 4))} badges={badges} />
          <NavList entries={settings} />
        </div>
      )}

      <ChatbotWidget />
      <AnalyticsTracker />
    </div>
  );
}

// The everyday words that lead to each part of a business space, for the
// screen search (2026-12-08): what a person types is rarely the menu's name.
const BUSINESS_KEYWORDS = {
  home: ['accueil', 'tableau de bord', 'parcours', 'debut'],
  steer: ['pilotage', 'tresorerie', 'banque', 'caisse', 'bfr', 'prevision', 'indicateur', 'kpi', 'marge'],
  reports: ['rapport', 'export', 'pdf', 'bilan', 'synthese', 'partage'],
  risks: ['risque', 'incident', 'arbitrage', 'probleme'],
  analytics: ['analytique', 'centre de cout', 'rentabilite', 'resultat de gestion'],
  tools: ['outil', 'simulateur', 'calculateur', 'credit'],
  watch: ['veille', 'reglementation', 'loi', 'impot', 'echeance fiscale'],
  sales: ['vente', 'facture', 'devis', 'client', 'avoir', 'encaissement', 'relance', 'commande client'],
  purchasing: ['achat', 'fournisseur', 'bon de commande', 'reception', 'depense'],
  stock: ['stock', 'inventaire', 'article', 'produit', 'depot', 'approvisionnement'],
  production: ['production', 'atelier', 'fabrication', 'ordre de fabrication', 'machine', 'rebut'],
  trade: ['import', 'export', 'douane', 'conteneur', 'devise', 'transitaire', 'incoterm'],
  validation: ['idee', 'hypothese', 'marche', 'business model', 'validation'],
  projects: ['projet', 'investissement', 'jalon'],
  funding: ['financement', 'banque', 'partenaire', 'credit', 'subvention', 'levee de fonds', 'crowdfunding'],
  transition: ['statut', 'evolution', 'sarl', 'eurl', 'plafond', 'auto entrepreneur'],
  hr: ['rh', 'salarie', 'employe', 'conge', 'contrat de travail', 'recrutement'],
  payroll: ['paie', 'salaire', 'bulletin', 'cnas', 'casnos', 'irg'],
  accounting: ['comptabilite', 'ecriture', 'journal', 'grand livre', 'balance', 'tva', 'amortissement'],
  documents: ['document', 'piece', 'archive', 'import', 'justificatif'],
  company: ['fiche', 'entreprise', 'nif', 'rc', 'identite', 'adresse'],
  team: ['equipe', 'membre', 'role', 'invitation', 'acces'],
  forum: ['forum', 'communaute', 'question', 'entraide'],
  learning: ['formation', 'cours', 'apprendre'],
  progress: ['progression', 'competence'],
  certificates: ['certificat', 'attestation'],
};

// R22: the menu of a business space — the parts of the organisation the
// person's role reaches (businessTabs.js), the professionals' forum, and the
// formations of that space.
// R41-04 (2026-12-09): the groups depend on the public (the PME has its own navigation).
const businessSections = (publicKey) => [
  ...tabGroupsOf(publicKey).map((group) => ({ key: group.key, labelKey: `business.pilot.tabGroups.${group.key}` })),
  { key: 'community', labelKey: 'workspaces.nav.community' },
  { key: 'learn', labelKey: 'appNav.sections.learn' },
];
// R42 (2026-12-09): the project space — the six screens of the project management (ECR-0177 to ECR-0182).
const PROJECT_SECTIONS = [
  { key: 'projects', labelKey: 'projectsSpace.nav.section' },
  { key: 'learn', labelKey: 'appNav.sections.learn' },
];
const projectEntries = () => [
  ...PROJECT_VIEWS.map((view) => ({ key: `project-${view.key}`, id: `project-view-${view.key}`, to: view.slug ? `/projets/${view.slug}` : '/projets', end: !view.slug, labelKey: `projectsSpace.nav.${view.key}`, icon: view.icon, section: 'projects' })),
  { key: 'learning', to: '/app/formation', labelKey: 'appNav.learning', icon: GraduationCap, section: 'learn' },
  { key: 'progress', to: '/app/progression', labelKey: 'appNav.progress', icon: Award, section: 'learn' },
];
// 2026-12-12: the accounting firms' space — the firm's screens, its forum and the learning.
const CABINET_SECTIONS = [
  { key: 'firm', labelKey: 'workspaces.cabinet.nav' },
  { key: 'community', labelKey: 'workspaces.nav.community' },
  { key: 'learn', labelKey: 'appNav.sections.learn' },
];
const cabinetEntries = () => [
  ...CABINET_VIEWS.map((view) => ({ key: `cabinet-${view.key}`, id: `cabinet-view-${view.key}`, to: view.slug ? `/cabinet/${view.slug}` : '/cabinet', end: !view.slug, labelKey: view.key === 'watch' ? 'workspaces.cabinet.watch' : `firm.tabs.${view.key}`, icon: view.icon, section: 'firm' })),
  { key: 'forum', to: '/cabinet/forum', labelKey: 'appNav.forum', icon: MessagesSquare, section: 'community' },
  { key: 'learning', to: '/app/formation', labelKey: 'appNav.learning', icon: GraduationCap, section: 'learn' },
  { key: 'progress', to: '/app/progression', labelKey: 'appNav.progress', icon: Award, section: 'learn' },
  { key: 'certificates', to: '/app/certificats', labelKey: 'appNav.certificates', icon: BadgeCheck, section: 'learn' },
];
function businessEntries(space, business) {
  if (!space) return [];
  const home = spaceByKey(space).home;
  const parts = business.hasBusiness
    ? tabGroupsOf(business.publicKey).flatMap((group) =>
        group.tabs
          .filter((key) => business.tabs.includes(key))
          // R42 (2026-12-09): « Projets » opens the project space (/projets redirects there from the part's address).
          .map((key) => ({ key, id: `business-tab-${key}`, to: TAB_SLUGS[key] ? `${home}/${TAB_SLUGS[key]}` : home, end: !TAB_SLUGS[key], labelKey: tabLabelKey(key, business.publicKey), icon: TAB_ICONS[key], section: group.key })),
      )
    : [{ key: 'home', to: home, end: true, labelKey: 'business.pilot.tabs.home', icon: House, section: 'steer' }];
  return [
    ...parts,
    { key: 'forum', to: `${home}/forum`, labelKey: 'appNav.forum', icon: MessagesSquare, section: 'community' },
    { key: 'learning', to: '/app/formation', labelKey: 'appNav.learning', icon: GraduationCap, section: 'learn' },
    { key: 'progress', to: '/app/progression', labelKey: 'appNav.progress', icon: Award, section: 'learn' },
    { key: 'certificates', to: '/app/certificats', labelKey: 'appNav.certificates', icon: BadgeCheck, section: 'learn' },
  ];
}
function NavList({ entries, badges = {} }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const best = bestNavMatch(pathname, entries);
  return (
    <ul className="app-nav-list">
      {entries.map((entry) => (
        <li key={entry.to}>
          <NavLink to={entry.to} end={entry.end} {...navLinkProps(entry, best, 'app-nav-link')} title={t(entry.labelKey)}>
            <entry.icon size={18} aria-hidden="true" />
            <span className="app-nav-text">{t(entry.labelKey)}</span>
            {badges[entry.key] > 0 && (
              <span className="app-nav-badge" aria-label={t('appNav.toDo', { count: badges[entry.key] })}>
                {badges[entry.key]}
              </span>
            )}
          </NavLink>
        </li>
      ))}
    </ul>
  );
}
