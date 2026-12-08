import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Award, BadgeCheck, BookOpen, BookOpenCheck, GraduationCap, LayoutGrid, LifeBuoy, Target } from 'lucide-react';
import AppTopBar from '../components/layout/AppTopBar.jsx';
import SideNav, { useSidebarFold } from '../components/layout/SideNav.jsx';
import { screensFromSections } from '../lib/screenSearch.js';

// Everyday words for the screen search (2026-12-08).
const ACADEMY_KEYWORDS = {
  home: ['accueil', 'parcours'],
  catalogue: ['catalogue', 'formation', 'cours', 'module'],
  mine: ['mes formations', 'inscription', 'en cours', 'reprendre'],
  missions: ['mission', 'jeu', 'defi', 'badge'],
  learnHub: ['glossaire', 'definition', 'terme', 'guide', 'mot'],
  progress: ['progression', 'competence', 'passeport', 'niveau'],
  certificates: ['certificat', 'attestation', 'diplome', 'imprimer'],
};
import { useRevealOnAction } from '../lib/useRevealOnAction.js';
import { ASSISTANT_OPEN_EVENT } from '../lib/finControls.js';
import ChatbotWidget from '../components/assistant/ChatbotWidget.jsx';
import { AnalyticsTracker } from '../components/analytics/Analytics.jsx';
import './AppLayout.css';
import './SharedLayout.css';

// Académie FINCLUDIA (2026-12-07, the client: « il lui faut un espace à part pour y aller directement sans
// entrer à la gestion budgétaire, en plus de celle qui existe pour le budget »). A window of its own, open to
// every account whatever its spaces, with the same top bar as the other windows. The screens are the
// e-learning's, the same ones the budget management serves.
export default function AcademyLayout() {
  const { t } = useTranslation();
  useRevealOnAction();
  const { toggled, folded, toggle } = useSidebarFold('fincludia.academy-sidebar');
  const sections = [
    {
      key: 'learn',
      title: t('academyHome.nav.title'),
      entries: [
        { key: 'home', to: '/academie', end: true, label: t('academyHome.nav.home'), icon: LayoutGrid },
        { key: 'catalogue', to: '/academie/formation', label: t('appNav.learning'), icon: GraduationCap },
        { key: 'mine', to: '/academie/mes-formations', label: t('academyHome.nav.mine'), icon: BookOpenCheck },
        { key: 'missions', to: '/academie/apprendre/missions', label: t('academyHome.nav.missions'), icon: Target },
        { key: 'learnHub', to: '/academie/apprendre', end: true, label: t('nav.apprendre'), icon: BookOpen },
      ],
    },
    {
      key: 'progress',
      title: t('academyHome.nav.progressTitle'),
      entries: [
        { key: 'progress', to: '/academie/progression', label: t('appNav.progress'), icon: Award },
        { key: 'certificates', to: '/academie/certificats', label: t('appNav.certificates'), icon: BadgeCheck },
      ],
    },
  ];
  return (
    <div className="app-shell shared-shell">
      <a href="#academy-main" className="skip-link">
        {t('appNav.skipToContent')}
      </a>
      <div className="app-body">
        <SideNav
          label={t('academyHome.nav.label')}
          home="/academie"
          sections={sections}
          toggled={toggled}
          foot={[{ key: 'help', label: t('appNav.helpSupport'), icon: LifeBuoy, onClick: () => document.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT)) }]}
        />
        <div className="app-column">
          <AppTopBar app="academy" menu={{ folded, onToggle: toggle }} screens={screensFromSections(sections, { keywords: ACADEMY_KEYWORDS })} />
          <main id="academy-main" className="shared-main">
            <Outlet />
          </main>
        </div>
      </div>
      <ChatbotWidget />
      <AnalyticsTracker />
    </div>
  );
}
