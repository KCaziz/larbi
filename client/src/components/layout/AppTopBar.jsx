import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeftRight, ChevronDown, LayoutDashboard, LifeBuoy, LogOut, Menu, Plus } from 'lucide-react';
import { SPACES, rememberedSpace, rememberSpace, userSpaces } from '../../config/spaces.js';
import '../../pages/espaces/SpaceChoice.css';
import { useAuth } from '../../auth/useAuth.js';
import { useApi } from '../../lib/useApi.js';
import { ASSISTANT_OPEN_EVENT } from '../../lib/finControls.js';
import { SETTINGS_LINKS, visibleEntries } from '../../config/appNavigation.js';
import GlobalSearch from './GlobalSearch.jsx';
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
export default function AppTopBar({ app = 'budget', menu = null, space: spaceProp = null }) {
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

  // « Gestion budgétaire / Gestion commune » (P9-01 point 1), and
  // « Administration » for an administrator (recette R8-09): the one door
  // between the windows, always at the same place.
  // R22: « Gestion budgétaire / Gestion commune » belong to the personal space.
  const apps = [
    ...(personal && app !== 'admin'
      ? [
          { key: 'budget', to: '/app', labelKey: 'appNav.budgetApp', icon: ArrowLeftRight },
          { key: 'shared', to: '/partage', labelKey: 'appNav.sharedApp', icon: ArrowLeftRight },
        ]
      : []),
    ...(user?.role === 'admin' ? [{ key: 'admin', to: '/admin', labelKey: 'nav.admin', icon: LayoutDashboard }] : []),
  ];
  const home = apps.find((entry) => entry.key === app)?.to ?? SPACES.find((entry) => entry.key === space)?.home ?? '/app';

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

      <SpaceSwitch space={space} />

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
        {personal && <GlobalSearch />}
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
function SpaceSwitch({ space }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  const opened = userSpaces(user);
  const current = SPACES.find((entry) => entry.key === space) ?? SPACES[0];
  return (
    <div
      className="app-space-switch"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button type="button" className="app-space-button" aria-expanded={open} aria-controls="app-space-menu" title={t('workspaces.switch')} onClick={() => setOpen((value) => !value)}>
        <current.icon size={16} aria-hidden="true" />
        <span className="app-space-label">{t(`workspaces.${current.key}.name`)}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id="app-space-menu" className="app-space-menu">
          <ul>
            {SPACES.filter((entry) => opened.includes(entry.key)).map((entry) => (
              <li key={entry.key}>
                <Link to={entry.home} className="app-space-item" aria-current={entry.key === space ? 'true' : undefined} onClick={() => rememberSpace(entry.key)}>
                  <entry.icon size={16} aria-hidden="true" />
                  {t(`workspaces.${entry.key}.name`)}
                </Link>
              </li>
            ))}
          </ul>
          {opened.length < SPACES.length && (
            <div className="app-space-more">
              <Link to="/mes-espaces" className="app-space-item">
                <Plus size={16} aria-hidden="true" />
                {t('workspaces.openAnother')}
              </Link>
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
