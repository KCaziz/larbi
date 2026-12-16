import { useLocation } from 'react-router-dom';

// The tools are served twice: on the showcase (`/outils/...`) and inside the
// application (`/app/outils/...`, P8-02). A link written `/outils/...` inside
// the application took the person out of it, without its menu (found on the
// bank comparator, P8-28). Prefix every tool link with this base.
export function useToolsBase() {
  const { pathname } = useLocation();
  return pathname === '/app' || pathname.startsWith('/app/') ? '/app' : '';
}

// 2026-12-16 (test.txt A1–A2): the references every space links to (IFU, CNAS, CASNOS, activities, forms,
// publics, countries, SCF, official SCF, accounting schemes) open INSIDE the application from any space — the
// professional, international, project and firm spaces too — so the page keeps the menu of the space (spaces.js,
// COMMON_APP_PAGES) and its « Retour » leads back there. Only the showcase keeps `/outils`.
const APP_AREAS = /^\/(app|pro|international|projets|cabinet)(\/|$)/;
export function referenceBaseOf(pathname) {
  return APP_AREAS.test(pathname) ? '/app/outils' : '/outils';
}
export function useReferenceBase() {
  return referenceBaseOf(useLocation().pathname);
}

// The catalogue of formations, the same way: `/catalogue` on the showcase,
// `/app/formation` inside the application (P8-17).
export function useCatalogueBase() {
  const learn = useLearnBase();
  return learn ? `${learn}/formation` : '/catalogue';
}

// Académie FINCLUDIA (2026-12-07): the learning screens are served in the budget management (`/app/...`)
// AND in the Academy's own space (`/academie/...`). A learning link stays in the window it was opened in.
export function useLearnBase() {
  const { pathname } = useLocation();
  if (pathname === '/academie' || pathname.startsWith('/academie/')) return '/academie';
  return pathname === '/app' || pathname.startsWith('/app/') ? '/app' : '';
}
