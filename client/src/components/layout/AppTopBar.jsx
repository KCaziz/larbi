import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, GraduationCap, LayoutDashboard, LifeBuoy, Lock, LogOut, Menu, Plus, Users, Wallet } from 'lucide-react';
import { BUSINESS_SPACES, INTERNATIONAL_SOLUTIONS, SPACES, userSolutions, publicsOfSpace, spaceOfPublicKey, rememberSpace, rememberedSpace, spaceName, openedSpaces } from '../../config/spaces.js';
import { currentPublic, useOrganisation, usePublicWindow } from '../../lib/organisation.js';
import '../../pages/espaces/SpaceChoice.css';
import { useAuth } from '../../auth/useAuth.js';
import { useApi } from '../../lib/useApi.js';
import { ASSISTANT_OPEN_EVENT } from '../../lib/finControls.js';
import { SETTINGS_LINKS, visibleEntries } from '../../config/appNavigation.js';
import GlobalSearch from './GlobalSearch.jsx';
import ScreenSearch from './ScreenSearch.jsx';
import NotificationBell from './NotificationBell.jsx';
import { QuickAddLink } from '../fincludia/QuickAdd.jsx';
import LanguageSwitcher from '../ui/LanguageSwitcher.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import brandMark from '../../assets/brand/fincludia-mark.png';
import '../../layouts/AppLayout.css';

// The top bar of BOTH applications (tab 03B; recette R2-03): the same bar,
// the same buttons at the same place, whether one is in Gestion budgétaire
// or in Gestion commune — only the highlighted half of the switcher changes.
// `app` is 'budget', 'shared' or 'admin'. `menu` ({ folded, onToggle }) puts
// the button that folds the sidebar at the head of the bar, where the
// client's model has it.
export default function AppTopBar({ app = 'budget', menu = null, space: spaceProp = null, screens = null }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const journey = useApi('/fin/parcours');
  // R22: the space the window is in; in a business space, only the settings
  // every space shares (the others belong to the personal budget management).
  const space = spaceProp ?? (app === 'shared' || app === 'budget' ? 'particulier' : rememberedSpace(user));
  const personal = space === 'particulier';
  const settings = visibleEntries(SETTINGS_LINKS, { declaredMinor: journey.data?.mineurDeclare === true }).filter((link) => personal || link.common);
  const [profileOpen, setProfileOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setProfileOpen(false), [pathname]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate('/');
    } catch {
      /* the session stays; the button can be pressed again */
    }
  };

  // « Administration » for an administrator (recette R8-09). R25-03: the
  // « Gestion budgétaire / Gestion commune » halves moved into the space
  // switcher, which lists every space of the account in one place.
  const apps = user?.role === 'admin' ? [{ key: 'admin', to: '/admin', labelKey: 'nav.admin', icon: LayoutDashboard }] : [];
  const home = app === 'shared' ? '/partage' : app === 'admin' ? '/admin' : app === 'academy' ? '/academie' : (SPACES.find((entry) => entry.key === space)?.home ?? '/app');

  return (
    <header className={`app-topbar${menu ? ' app-topbar-with-menu' : ''}`}>
      {menu && (
        <button type="button" className="app-icon-button app-menu-toggle" aria-expanded={!menu.folded} title={menu.folded ? t('nav.expandMenu') : t('nav.collapseMenu')} onClick={menu.onToggle}>
          <Menu size={20} aria-hidden="true" />
          <span className="sr-only">{menu.folded ? t('nav.expandMenu') : t('nav.collapseMenu')}</span>
        </button>
      )}
      <Link to={home} className="app-brand">
        <img src={brandMark} alt="" aria-hidden="true" width="28" height="28" />
        <span>{t('common.brand')}</span>
      </Link>

      <SpaceSwitch space={space} app={app} />

      {apps.length > 0 && (
      <nav className="app-switcher" aria-label={t('appNav.switcher')}>
        {apps.map((entry) => {
          const current = entry.key === app;
          return (
            <Link key={entry.key} to={entry.to} className={`app-switcher-link${current ? ' app-switcher-current' : ''}`} aria-current={current ? 'page' : undefined} title={t(entry.labelKey)}>
              {!current && <entry.icon size={14} aria-hidden="true" />}
              <span className={current ? undefined : 'app-switcher-text'}>{t(entry.labelKey)}</span>
            </Link>
          );
        })}
      </nav>
      )}

      <div className="app-topbar-actions">
        {/* The search and the quick add read and write the personal budget. */}
        {/* The budget application (and Gestion commune) search their screens AND the
            person's data; every other window searches the screens of its own menu (2026-12-08). */}
        {app === 'budget' || app === 'shared' ? <GlobalSearch /> : screens?.length > 0 && <ScreenSearch screens={screens} references={app !== 'admin' && app !== 'academy'} />}
        {personal && (
          <QuickAddLink className="app-icon-button" title={t('appNav.quickAdd')}>
            <Plus size={18} aria-hidden="true" />
            <span className="sr-only">{t('appNav.quickAdd')}</span>
          </QuickAddLink>
        )}
        <NotificationBell />
        <button type="button" className="app-icon-button" title={t('nav.assistant')} onClick={() => document.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT))}>
          <LifeBuoy size={18} aria-hidden="true" />
          <span className="sr-only">{t('nav.assistant')}</span>
        </button>
        {/* Language and theme in the bar itself (recette R4-02), as on the
            site; on a phone they stay in the profile menu. */}
        <div className="app-topbar-prefs">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>

        <div
          className="app-profile"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false);
          }}
        >
          <button type="button" className="app-icon-button" title={user?.name ?? t('appNav.mySpace')} aria-expanded={profileOpen} aria-controls="app-profile-menu" onClick={() => setProfileOpen((value) => !value)}>
            <span className="app-avatar" aria-hidden="true">
              {initials(user?.name)}
            </span>
            <span className="app-profile-name">{user?.name ?? t('appNav.mySpace')}</span>
          </button>
          {profileOpen && (
            <div id="app-profile-menu" className="app-profile-menu">
              <p className="app-profile-title">{t('appNav.mySpace')}</p>
              <ul>
                {settings.map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className="app-profile-link">
                      <link.icon size={16} aria-hidden="true" />
                      {t(link.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="app-profile-controls">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
              <Link to="/" className="app-profile-link">
                {t('appNav.backToSite')}
              </Link>
              <button type="button" className="app-profile-link" onClick={handleLogout}>
                <LogOut size={16} aria-hidden="true" />
                {t('nav.logout')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

// R22 (2026-11-29): which space the window is in, and the door to the
// others the account has opened — or to opening another one (premium).
// R25-03 (2026-12-01): one list for every window of the account — the
// personal space with its two halves (Gestion budgétaire, Gestion commune),
// then the business spaces. A space the account has not opened is never a
// direct link: it leads to the choice page, where opening one is Premium.
function SpaceSwitch({ space, app }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname, search } = useLocation();
  useEffect(() => setOpen(false), [pathname, search]);
  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [open]);
  // R42: the project space comes with a business space.
  const opened = openedSpaces(user);
  const current = SPACES.find((entry) => entry.key === space) ?? SPACES[0];
  // R28 (2026-12-03): each public is a window of its own, as gestion
  // budgétaire and gestion commune are: « la PME seule, la PMI seule, la
  // diaspora seule, la micro-importation seule... ». The organisations of every
  // space say which publics the person works in.
  const business = opened.some((key) => BUSINESS_SPACES.includes(key));
  const orgs = useApi(business ? '/fin/entreprise/organisations?toutes=1' : null);
  const organisations = orgs.data?.organisations ?? [];
  const [organisationId] = useOrganisation();
  // R29: the public window kept for this space (read again at each page: the key depends on the space).
  usePublicWindow();
  const kept = currentPublic();
  const currentOrg = organisations.find((org) => org.id === organisationId);
  const inSpace = (key) => Boolean(key) && (key === 'aucun' ? space === 'professionnel' : spaceOfPublicKey(key) === space);
  const asked = new URLSearchParams(search).get('public');
  const windowKey = [asked, kept, currentOrg && (currentOrg.publicKey ?? 'aucun')].find(inSpace);
  const herePublic = BUSINESS_SPACES.includes(space) ? (windowKey ? (windowKey === 'aucun' ? null : windowKey) : (publicsOfSpace(user, space, organisations)[0] ?? null)) : undefined;
  // The window the person is in: a half of the personal space, a public, or a space.
  const here = app === 'academy' ? 'academy' : app === 'shared' ? 'shared' : app === 'budget' ? 'budget' : herePublic !== undefined ? `${space}:${herePublic}` : space;
  const publicLabel = (spaceKey, publicKey) => (publicKey ? t(`workspaces.publics.${publicKey}.name`) : t(`workspaces.${spaceKey}.name`));
  const halves = [
    { key: 'budget', to: '/app', icon: Wallet, labelKey: 'appNav.budgetApp', introKey: 'workspaces.budget.intro' },
    { key: 'shared', to: '/partage', icon: Users, labelKey: 'appNav.sharedApp', introKey: 'workspaces.shared.intro' },
  ];
  const item = (key, to, Icon, label, intro, onClick) => (
    <Link to={to} className="app-space-item" aria-current={here === key ? 'true' : undefined} onClick={onClick}>
      <Icon size={18} aria-hidden="true" />
      <span className="app-space-text">
        <strong>{label}</strong>
        {intro && <small>{intro}</small>}
      </span>
      {here === key && <Check size={16} className="app-space-check" aria-hidden="true" />}
    </Link>
  );
  // R28: the windows still to open, one by one too — gestion budgétaire and
  // gestion commune, and each international solution on its own.
  const solutions = userSolutions(user);
  const notOpened = SPACES.flatMap((entry) => {
    // The firms' space opens at registration only (an accountant's account), never from here.
    if (entry.key === 'projets' || entry.key === 'cabinet') return [];
    if (entry.key === 'particulier')
      return opened.includes('particulier') ? [] : halves.map((half) => ({ key: half.key, icon: half.icon, label: t(half.labelKey) }));
    if (entry.key === 'international')
      return INTERNATIONAL_SOLUTIONS.filter((key) => !opened.includes('international') || !solutions.includes(key)).map((key) => ({ key, icon: entry.icon, label: t(`workspaces.publics.${key}.name`) }));
    return opened.includes(entry.key) ? [] : [{ key: entry.key, icon: entry.icon, label: t(`workspaces.${entry.key}.name`) }];
  });
  return (
    <div
      className="app-space-switch"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button type="button" className="app-space-button" aria-expanded={open} aria-controls="app-space-menu" title={t('workspaces.switch')} onClick={() => {
          if (!open && business) orgs.reload();
          setOpen((value) => !value);
        }}>
        {here === 'academy' ? <GraduationCap size={16} aria-hidden="true" /> : here === 'shared' ? <Users size={16} aria-hidden="true" /> : current.key === 'particulier' ? <Wallet size={16} aria-hidden="true" /> : <current.icon size={16} aria-hidden="true" />}
        <span className="app-space-label">{here === 'academy' ? t('academyHome.switchLabel') : here === 'shared' ? t('appNav.sharedApp') : current.key === 'particulier' ? t('appNav.budgetApp') : herePublic !== undefined && (herePublic || organisations.length) ? publicLabel(current.key, herePublic) : spaceName(t, current.key, user)}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id="app-space-menu" className="app-space-menu">
          <p className="app-space-heading">{t('workspaces.mine')}</p>
          <ul>
            {/* R25 (2026-12-01): the five spaces of FINCLUDIA side by side — gestion
                budgétaire and gestion commune are the two windows of the personal space. */}
            {SPACES.filter((entry) => opened.includes(entry.key)).flatMap((entry) =>
              entry.key === 'particulier'
                ? halves.map((half) => <li key={half.key}>{item(half.key, half.to, half.icon, t(half.labelKey), t(half.introKey), () => rememberSpace(entry.key))}</li>)
                : (() => {
                    const publics = publicsOfSpace(user, entry.key, organisations);
                    if (publics.length === 0) return [<li key={entry.key}>{item(entry.key, entry.home, entry.icon, spaceName(t, entry.key, user), t(`workspaces.${entry.key}.short`), () => rememberSpace(entry.key))}</li>];
                    return publics.map((publicKey) => (
                      <li key={`${entry.key}:${publicKey}`}>
                        {item(
                          `${entry.key}:${publicKey}`,
                          publicKey ? `${entry.home}?public=${publicKey}` : `${entry.home}?public=aucun`,
                          entry.icon,
                          publicLabel(entry.key, publicKey),
                          t(`workspaces.${entry.key}.short`),
                          () => rememberSpace(entry.key),
                        )}
                      </li>
                    ));
                  })(),
            )}
            {/* Académie FINCLUDIA (2026-12-07): open to every account, whatever its spaces. */}
            <li key="academy">{item('academy', '/academie', GraduationCap, t('academyHome.switchLabel'), t('academyHome.switchIntro'))}</li>
          </ul>
          {notOpened.length > 0 && (
            <div className="app-space-more">
              <p className="app-space-heading">{t('workspaces.openAnother')}</p>
              <ul>
                {notOpened.map((entry) => (
                  <li key={entry.key}>
                    <Link to="/mes-espaces" className="app-space-item app-space-locked">
                      <entry.icon size={18} aria-hidden="true" />
                      <span className="app-space-text">
                        <strong>{entry.label}</strong>
                        <small>{t('workspaces.choice.premiumBadge')}</small>
                      </span>
                      <Lock size={14} className="app-space-check" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// « Ahmed Kaci » → « AK »: the avatar of the bar, as in the client's model.
function initials(name) {
  const parts = String(name ?? '').trim().split(/s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join('');
}
