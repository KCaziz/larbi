import { useContext } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { backFor } from '../../config/appNavigation.js';
import { isSharedReference, rememberedSpace, spaceByKey, spaceName, spaceOfPublicKey } from '../../config/spaces.js';
import { AuthContext } from '../../auth/auth-context.js';
import BackLink from '../fincludia/BackLink.jsx';
import './PageHeader.css';

// Banner at the top of every inner page. `icon` is a lucide-react component.
//
// `maxWidth` lines its text up with the page's own content column below it —
// pages do not all share one width (FINCLUDIA's tool pages sit at 1040px,
// others at 760/920/1100...), and a banner stuck at one fixed width regardless
// looks like it belongs to a different, narrower or wider page than the one
// under it. Omit it only on a page whose content really is 1200px wide.
// Inside the application, one width holds for every page (AppLayout.css).
//
// `back` ({ to, label }) is the way back (recette R3-04), always at the same
// place: the top of the banner. Inside the application a page that does not
// give one goes back to the page above it (`backFor`); `back={false}` says
// there is none.
// The public window kept for a business space (lib/organisation.js), or the one the link asked (?public=), so the
// way back names « Micro-entreprise » rather than the account's default public.
function keptPublic(space, search) {
  const asked = new URLSearchParams(search).get('public');
  let kept = null;
  try {
    kept = window.localStorage.getItem(space === 'international' ? 'fincludia.public.international' : 'fincludia.public');
  } catch {
    kept = null;
  }
  return [asked, kept].find((key) => key && key !== 'aucun' && spaceOfPublicKey(key) === space) ?? null;
}

export default function PageHeader({ icon: Icon, title, subtitle, maxWidth, back, children }) {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const user = useContext(AuthContext)?.user ?? null;
  // A reference every space links to (IFU, SCF, schemes, countries…) goes back to the space it was opened from.
  const space = back === undefined && user && isSharedReference(pathname) ? rememberedSpace(user) : null;
  const fromSpace = space && space !== 'particulier' ? { to: spaceByKey(space).home, label: t('appNav.backTo', { page: spaceName(t, space, user, keptPublic(space, search)) }) } : null;
  const auto = back === undefined && !fromSpace ? backFor(pathname) : null;
  const link = back || fromSpace || (auto && { to: auto.to, label: t('appNav.backTo', { page: t(auto.labelKey) }) });

  return (
    <header className="page-header">
      <div className="page-header-inner" style={maxWidth ? { '--ph-max-width': `${maxWidth}px` } : undefined}>
        {link && <BackLink to={link.to}>{link.label}</BackLink>}
        <div className="page-header-title">
          {Icon && (
            <span className="page-header-icon" aria-hidden="true">
              <Icon size={22} strokeWidth={1.6} />
            </span>
          )}
          <h1>{title}</h1>
        </div>
        {subtitle && <p>{subtitle}</p>}
        {children}
      </div>
    </header>
  );
}
