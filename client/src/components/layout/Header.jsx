import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, LogOut, Menu, UserRound, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/useAuth.js';
import Navigation from './Navigation.jsx';
import Button from '../ui/Button.jsx';
import ThemeToggle from '../ui/ThemeToggle.jsx';
import LanguageSwitcher from '../ui/LanguageSwitcher.jsx';
import { mainNavLinks } from '../../config/navigation.js';
import { stripLanguage } from '../../i18n/localePath.js';
import { useLocalePath } from '../../i18n/useLocalePath.js';
import brandMark from '../../assets/brand/fincludia-mark.png';
import './Header.css';

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const { t } = useTranslation();
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const localePath = useLocalePath();

  const closeMenu = () => setMenuOpen(false);

  // The auth pages (login, register, forgot password) are themselves the
  // destination of "Se connecter" / "Créer un compte" — the full bar (every
  // public link, search, notifications, an admin shortcut) has nothing to
  // offer there and only competes with the one thing the page asks for. A
  // minimal bar — the brand, and a way to leave — reads instead of crowding.
  const isAuthPage = ['/connexion', '/inscription', '/mot-de-passe-oublie', '/reinitialiser-mot-de-passe'].includes(stripLanguage(pathname));

  if (isAuthPage) {
    return (
      <header className="site-header site-header-auth">
        <div className="site-header-inner">
          <Link to={localePath('/')} className="brand">
            <img src={brandMark} className="brand-mark" alt="" aria-hidden="true" width="32" height="32" />
            {t('common.brand')}
          </Link>
          <div className="header-controls">
            <LanguageSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </header>
    );
  }

  const handleLogout = async () => {
    setLogoutFailed(false);
    try {
      await logout();
      closeMenu();
      navigate('/');
    } catch {
      setLogoutFailed(true);
    }
  };

  return (
    <header className="site-header">
      <div className="site-header-inner">
        {/* La marque officielle de la charte (P1-13), à la place de la lettre
            « L » héritée de l'ancien nom. L'image est décorative : le nom est
            déjà écrit à côté en texte, donc un `alt` le répéterait pour un
            lecteur d'écran. */}
        <Link to={localePath('/')} className="brand" onClick={closeMenu}>
          <img src={brandMark} className="brand-mark" alt="" aria-hidden="true" width="32" height="32" />
          {t('common.brand')}
        </Link>

        <button
          type="button"
          className="menu-toggle"
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          aria-label={menuOpen ? t('nav.menuClose') : t('nav.menuOpen')}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={20} strokeWidth={1.75} /> : <Menu size={20} strokeWidth={1.75} />}
        </button>

        <div id="primary-navigation" className={`nav-panel ${menuOpen ? 'open' : ''}`}>
          {/* R35 (2026-12-06): signed in, the links stay IN the bar, as for a visitor — the « Plus »
              button that hid them behind a toggle is gone (« je veux qu'elle reste une vraie top bar »). */}
          <Navigation links={mainNavLinks} onLinkClick={closeMenu} />
          <div className="header-controls">
            <LanguageSwitcher />
            <ThemeToggle />
            {/* Signed in, the showcase only leads back to the windows where the
                work is done — the application and, for an administrator, the
                back office, both reached from « Mon espace » (recette R8-09,
                R8-10). Search, notifications and help live in their bar. */}
            {status === 'authenticated' && (
              <div className="auth-actions">
                {/* An administrator's way to the back office, kept on the
                    showcase (asked on 2026-11-05): the bar has room for it
                    now that search, notifications and help live in the
                    application's bar. */}
                {user?.role === 'admin' && (
                  <Button to="/admin" variant="secondary" onClick={closeMenu}>
                    <LayoutDashboard size={16} strokeWidth={1.75} aria-hidden="true" />
                    {t('nav.admin')}
                  </Button>
                )}
                {/* « Accéder à mon espace » (P8-02): the showcase opens the
                    application, in the same tab. */}
                <Button
                  to="/app"
                  variant="secondary"
                  className="btn-icon-only"
                  aria-label={t('appNav.openApp')}
                  title={t('appNav.openApp')}
                  onClick={closeMenu}
                >
                  <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span className="btn-label">{t('appNav.openApp')}</span>
                </Button>
                <Button variant="primary" onClick={handleLogout}>
                  <LogOut size={16} strokeWidth={1.75} aria-hidden="true" />
                  {t('nav.logout')}
                </Button>
              </div>
            )}
            {(status === 'anonymous' || status === 'error') && (
              <div className="auth-actions">
                <Button to={localePath('/connexion')} variant="secondary" onClick={closeMenu}>
                  {t('nav.login')}
                </Button>
                <Button to={localePath('/inscription')} variant="primary" onClick={closeMenu}>
                  {t('nav.register')}
                </Button>
              </div>
            )}
            {logoutFailed && (
              <span className="header-error" role="alert">
                {t('errors.generic')}
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
