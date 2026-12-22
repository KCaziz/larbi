import { createBrowserRouter, Navigate } from 'react-router-dom';
import ScrollReset from './ScrollReset.jsx';
import RequireRole from '../components/auth/RequireRole.jsx';
import RequireAuth from '../components/auth/RequireAuth.jsx';
import MaintenanceGate from '../components/auth/MaintenanceGate.jsx';
import LocaleScope from '../layouts/LocaleScope.jsx';
import { PREFIXED_LANGUAGES } from '../i18n/localePath.js';
import AppRedirectWhenSignedIn from '../components/auth/AppRedirectWhenSignedIn.jsx';
import LegacyRedirect from '../components/auth/LegacyRedirect.jsx';
import { LEGACY_REDIRECTS } from '../config/appNavigation.js';
import HomePage from '../pages/HomePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import ErrorPage from '../pages/ErrorPage.jsx';

// Every page except the home page is loaded on demand (P12-06): a visitor
// downloads the page they open, not the whole platform — the applications,
// the CMS (rich-text editor) or the lesson reader stay out of the first load.
const lazyPage = (importer) => async () => ({ Component: (await importer()).default });
// The same page serving several screens of the client, each at its own
// address (P8-25): the route says which one.
const lazyScreen = (importer, props) => async () => {
  const Page = (await importer()).default;
  return { Component: () => <Page {...props} /> };
};


// The application (P8-02): its own window, apart from the showcase site, with
// the client's final navigation. One session serves both.
const appRoutes = {
  path: '/app',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      // The application closes with the site during maintenance: only an
      // administrator goes on. It used to sit outside the gate (P8-02), so a
      // standard account saw failing pages instead of the notice.
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AppLayout.jsx')),
          children: [
            { index: true, lazy: lazyPage(() => import('../pages/accueil/HomePage.jsx')) },
            // « Aujourd'hui » (tab 03B): what is left to do, from the Synthèse and the menu.
            { path: 'aujourdhui', lazy: lazyPage(() => import('../pages/aujourdhui/TodayPage.jsx')) },
            { path: 'comptes', lazy: lazyPage(() => import('../pages/comptes/AccountsPage.jsx')) },
            // P8-25: each screen of the client at its own address (COM-02 to COM-04).
            { path: 'comptes/nouveau', lazy: lazyPage(() => import('../pages/comptes/AccountFormPage.jsx')) },
            { path: 'comptes/transfert', lazy: lazyPage(() => import('../pages/comptes/TransferPage.jsx')) },
            { path: 'comptes/:id', lazy: lazyPage(() => import('../pages/comptes/AccountDetailPage.jsx')) },
            { path: 'comptes/:id/modifier', lazy: lazyPage(() => import('../pages/comptes/AccountFormPage.jsx')) },
            { path: 'synthese', lazy: lazyPage(() => import('../pages/synthese/SynthesisPage.jsx')) },
            // P8-25: SYN-02 and REP-01, each at its own address.
            { path: 'synthese/rapport/:mois', lazy: lazyPage(() => import('../pages/synthese/SynthesisPage.jsx')) },
            { path: 'synthese/rapports', lazy: lazyPage(() => import('../pages/synthese/ReportsPage.jsx')) },
            { path: 'mouvements', lazy: lazyPage(() => import('../pages/mouvements/MovementsPage.jsx')) },
            // P8-25: TRX-02 to TRX-04, each at its own address.
            { path: 'mouvements/nouveau', lazy: lazyPage(() => import('../pages/mouvements/MovementEntryPage.jsx')) },
            { path: 'mouvements/pointage', lazy: lazyPage(() => import('../pages/mouvements/ClearingPage.jsx')) },
            { path: 'mouvements/:id', lazy: lazyPage(() => import('../pages/mouvements/MovementDetailPage.jsx')) },
            { path: 'mouvements/:id/modifier', lazy: lazyPage(() => import('../pages/mouvements/MovementEntryPage.jsx')) },
            { path: 'budgets', lazy: lazyPage(() => import('../pages/budget/BudgetsPage.jsx')) },
            // P8-25: BUD-02 and BUD-04, each at its own address.
            // The declared incomes, the base of « reste à allouer » (P8-24).
            { path: 'budgets/revenus', lazy: lazyPage(() => import('../pages/budget/IncomesPage.jsx')) },
            { path: 'budgets/nouveau', lazy: lazyPage(() => import('../pages/budget/BudgetFormPage.jsx')) },
            { path: 'budgets/:id', lazy: lazyPage(() => import('../pages/budget/BudgetDetailPage.jsx')) },
            { path: 'budgets/:id/modifier', lazy: lazyPage(() => import('../pages/budget/BudgetFormPage.jsx')) },
            { path: 'budgets/:id/methode', lazy: lazyPage(() => import('../pages/budget/BudgetMethodPage.jsx')) },
            { path: 'calendrier', lazy: lazyPage(() => import('../pages/calendrier/CalendarPage.jsx')) },
            // P8-25: CAL-02 at its own address.
            { path: 'calendrier/regulier', lazy: lazyPage(() => import('../pages/calendrier/RecurringPage.jsx')) },
            { path: 'objectifs', lazy: lazyPage(() => import('../pages/goals/GoalsPage.jsx')) },
            { path: 'objectifs/fonds-urgence', lazy: lazyPage(() => import('../pages/reserve/ReservePage.jsx')) },
            // R31: the safety reserve (C12, all the liquid savings) apart from the emergency fund (a goal).
            { path: 'reserve', lazy: lazyPage(() => import('../pages/reserve/SafetyReservePage.jsx')) },
            // P8-25: OBJ-02 and OBJ-03, each at its own address.
            { path: 'objectifs/nouveau', lazy: lazyPage(() => import('../pages/goals/GoalFormPage.jsx')) },
            { path: 'objectifs/:id', lazy: lazyPage(() => import('../pages/goals/GoalDetailPage.jsx')) },
            { path: 'dettes', lazy: lazyPage(() => import('../pages/debts/DebtsPage.jsx')) },
            // P8-25: DET-02 to DET-05, each at its own address.
            { path: 'dettes/pret', lazy: lazyScreen(() => import('../pages/debts/DebtFormPage.jsx'), { screen: 'pret' }) },
            { path: 'dettes/emprunt', lazy: lazyScreen(() => import('../pages/debts/DebtFormPage.jsx'), { screen: 'emprunt' }) },
            { path: 'dettes/nouvelle', lazy: lazyScreen(() => import('../pages/debts/DebtFormPage.jsx'), { screen: 'nouvelle' }) },
            { path: 'dettes/strategies', lazy: lazyPage(() => import('../pages/debts/DebtStrategiesPage.jsx')) },
            { path: 'patrimoine', lazy: lazyPage(() => import('../pages/patrimoine/WealthPage.jsx')) },
            // P8-25: PAT-02 at its own address.
            { path: 'patrimoine/:id', lazy: lazyPage(() => import('../pages/patrimoine/AssetDetailPage.jsx')) },
            { path: 'financement', lazy: lazyPage(() => import('../pages/funding/FundingReadinessPage.jsx')) },
            { path: 'portefeuille', lazy: lazyPage(() => import('../pages/portefeuille/PaperPortfolioPage.jsx')) },
            // EP06, the pedagogical market (recette R8-12).
            { path: 'portefeuille/marche', lazy: lazyPage(() => import('../pages/portefeuille/MarketPage.jsx')) },
            { path: 'investlab', lazy: lazyPage(() => import('../pages/portefeuille/InvestLabPage.jsx')) },
            // The single catalogue of the Tools (P8-15); the showcase keeps its presentation page.
            { path: 'outils', lazy: lazyPage(() => import('../pages/outils/ToolsCataloguePage.jsx')) },
            { path: 'outils/comparateur', lazy: lazyPage(() => import('../pages/outils/ComparatorPage.jsx')) },
            { path: 'outils/comparateur/adequation', lazy: lazyPage(() => import('../pages/outils/UsageFitPage.jsx')) },
            { path: 'outils/comparateur/segments/:segment', lazy: lazyPage(() => import('../pages/outils/ComparatorSegmentPage.jsx')) },
            { path: 'outils/comparateur/:theme', lazy: lazyPage(() => import('../pages/outils/ComparatorThemePage.jsx')) },
            { path: 'outils/simulateurs', lazy: lazyPage(() => import('../pages/outils/SimulatorsPage.jsx')) },
            { path: 'outils/simulateurs/:key', lazy: lazyPage(() => import('../pages/outils/SimulatorPage.jsx')) },
            { path: 'outils/offres-emploi', lazy: lazyPage(() => import('../pages/outils/JobOffersPage.jsx')) },
            { path: 'outils/atelier', lazy: lazyPage(() => import('../pages/outils/WorkshopPage.jsx')) },
            { path: 'outils/postal', lazy: lazyPage(() => import('../pages/outils/PostalReferencePage.jsx')) },
            // IFU, CNAS, CASNOS and the official activity lists (2026-12-12).
            { path: 'outils/ifu', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'ifu' }) },
            { path: 'outils/cnas', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'cnas' }) },
            { path: 'outils/casnos', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'casnos' }) },
            { path: 'outils/activites', lazy: lazyPage(() => import('../pages/outils/ActivitiesPage.jsx')) },
            // R44-07: the « Référentiel Algérie 2026 » — legal forms, publics and checklists, international circuits.
            { path: 'outils/formes', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'formes' }) },
            { path: 'outils/publics', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'publics' }) },
            { path: 'outils/international', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'international' }) },
            // R45-A: high-risk countries and Algeria's trade agreements; the SCF nomenclature.
            { path: 'outils/pays', lazy: lazyPage(() => import('../pages/outils/CountriesPage.jsx')) },
            { path: 'outils/scf', lazy: lazyPage(() => import('../pages/outils/ScfPage.jsx')) },
            // R45-D: the SCF texts and models published by the State; the accounting schemes of the manual.
            { path: 'outils/scf-officiel', lazy: lazyPage(() => import('../pages/outils/ScfOfficialPage.jsx')) },
            { path: 'outils/schemas-comptables', lazy: lazyPage(() => import('../pages/outils/SchemasPage.jsx')) },
            { path: 'outils/credit', lazy: lazyPage(() => import('../pages/outils/CreditSimulatorPage.jsx')) },
            { path: 'outils/fiche-de-paie', lazy: lazyPage(() => import('../pages/outils/PayslipPage.jsx')) },
            { path: 'outils/comparer', lazy: lazyPage(() => import('../pages/outils/ComparePage.jsx')) },
            { path: 'outils/facture', lazy: lazyPage(() => import('../pages/outils/InvoicePage.jsx')) },
            { path: 'outils/explorateur', lazy: lazyPage(() => import('../pages/outils/ExplorerPage.jsx')) },
            { path: 'sante', lazy: lazyPage(() => import('../pages/sante/HealthPage.jsx')) },
            { path: 'formation', lazy: lazyPage(() => import('../pages/learn/CatalogPage.jsx')) },
            { path: 'formation/:slug', lazy: lazyPage(() => import('../pages/learn/FormationPage.jsx')) },
            { path: 'formation/:slug/quiz/:quizId', lazy: lazyPage(() => import('../pages/learn/QuizPage.jsx')) },
            { path: 'formation/:slug/cours/:courseId', lazy: lazyPage(() => import('../pages/learn/CoursePage.jsx')) },
            { path: 'formation/:slug/certificat', lazy: lazyPage(() => import('../pages/learn/CertificatePage.jsx')) },
            { path: 'apprendre', lazy: lazyPage(() => import('../pages/apprendre/ApprendrePage.jsx')) },
            { path: 'apprendre/termes/:slug', lazy: lazyPage(() => import('../pages/apprendre/TermPage.jsx')) },
            { path: 'apprendre/guides/:slug', lazy: lazyPage(() => import('../pages/apprendre/GuidePage.jsx')) },
            { path: 'apprendre/missions', lazy: lazyPage(() => import('../pages/apprendre/MissionsPage.jsx')) },
            { path: 'apprendre/missions/:slug', lazy: lazyPage(() => import('../pages/apprendre/MissionPlayPage.jsx')) },
            { path: 'budget-lab', lazy: lazyPage(() => import('../pages/academie/BudgetLabPage.jsx')) },
            { path: 'progression', lazy: lazyPage(() => import('../pages/apprendre/PassportPage.jsx')) },
            { path: 'certificats', lazy: lazyPage(() => import('../pages/account/MyCertificatesPage.jsx')) },
            { path: 'notifications', lazy: lazyPage(() => import('../pages/notifications/NotificationsPage.jsx')) },
            // Gestion commune lives at `/partage` since P9-02.
            { path: 'espaces', element: <Navigate to="/partage" replace /> },
            // R22: the business space is a space of its own (/pro, /international).
            { path: 'entreprise', element: <Navigate to="/pro" replace /> },
            { path: 'forum', element: <Navigate to="/pro/forum" replace /> },
            { path: 'bulletins', lazy: lazyPage(() => import('../pages/payslips/MyPayslipsPage.jsx')) },
            { path: 'mes-cohortes', lazy: lazyPage(() => import('../pages/partner/MyCohortsPage.jsx')) },
            { path: 'partenaire', lazy: lazyPage(() => import('../pages/partner/PartnerPortalPage.jsx')) },
            { path: 'parametres', lazy: lazyPage(() => import('../pages/parametres/SettingsPage.jsx')) },
            { path: 'parametres/profil', lazy: lazyPage(() => import('../pages/account/ProfilePage.jsx')) },
            { path: 'parametres/fincludia', lazy: lazyPage(() => import('../pages/account/FinProfilePage.jsx')) },
            { path: 'parametres/categories', lazy: lazyPage(() => import('../pages/account/FinCategoriesPage.jsx')) },
            // « Premiers pas » (P8-23): the client's eight steps. The estimate
            // questions of P6-03 stay available, apart, for whoever wants them.
            { path: 'parametres/premiers-pas', lazy: lazyPage(() => import('../pages/premiersPas/FirstStepsPage.jsx')) },
            { path: 'parametres/premiers-pas/profil', lazy: lazyScreen(() => import('../pages/premiersPas/FirstStepPage.jsx'), { screen: 'profil' }) },
            { path: 'parametres/premiers-pas/premier-revenu', lazy: lazyScreen(() => import('../pages/premiersPas/FirstStepPage.jsx'), { screen: 'premier-revenu' }) },
            { path: 'parametres/premiers-pas/estimations', lazy: lazyPage(() => import('../pages/account/FinOnboardingPage.jsx')) },
            { path: 'parametres/securite', lazy: lazyPage(() => import('../pages/parametres/SecurityPage.jsx')) },
            { path: 'parametres/confiance', lazy: lazyPage(() => import('../pages/trust/TrustCenterPage.jsx')) },
            { path: 'parametres/formations', lazy: lazyPage(() => import('../pages/account/MyFormationsPage.jsx')) },
            { path: 'parametres/paiements', lazy: lazyPage(() => import('../pages/account/MyPaymentsPage.jsx')) },
            { path: 'parametres/premium', lazy: lazyPage(() => import('../pages/account/PremiumAccessPage.jsx')) },
            { path: 'parametres/type', lazy: lazyPage(() => import('../pages/account/AccountTypePage.jsx')) },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
};

// R22 (2026-11-29): the two business spaces — Professionnels and Diaspora &
// commerce international — each in the application's window with its own
// sidebar (the parts of the organisation), closed to the personal space.
const businessRoutes = (path, space) => ({
  path,
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AppLayout.jsx')),
          children: [
            { index: true, lazy: lazyScreen(() => import('../pages/entreprise/BusinessPage.jsx'), { space }) },
            { path: 'forum', lazy: lazyPage(() => import('../pages/forum/ForumPage.jsx')) },
            { path: ':onglet', lazy: lazyScreen(() => import('../pages/entreprise/BusinessPage.jsx'), { space }) },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
});

// R42 (2026-12-09): the project space — its six screens, on the organisations of every space.
const projectRoutes = {
  path: '/projets',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AppLayout.jsx')),
          children: [
            { index: true, lazy: lazyPage(() => import('../pages/projets/ProjectsSpacePage.jsx')) },
            { path: ':vue', lazy: lazyPage(() => import('../pages/projets/ProjectsSpacePage.jsx')) },
          ],
        },
      ],
    },
  ],
};

// 2026-12-12 (the client): the accounting firms' space — the firm's screens, one address each.
const cabinetRoutes = {
  path: '/cabinet',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AppLayout.jsx')),
          children: [
            { index: true, lazy: lazyPage(() => import('../pages/cabinet/CabinetSpacePage.jsx')) },
            { path: 'forum', lazy: lazyPage(() => import('../pages/forum/ForumPage.jsx')) },
            { path: ':vue', lazy: lazyPage(() => import('../pages/cabinet/CabinetSpacePage.jsx')) },
          ],
        },
      ],
    },
  ],
};

// 2026-12-12: the identity an account gives once before entering its space (AppLayout sends it here).
const identityRoute = {
  path: '/identite',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [{ element: <MaintenanceGate />, children: [{ index: true, lazy: lazyPage(() => import('../pages/account/IdentityPage.jsx')) }] }],
};

// R22: the choice of the space, after signing in, for an account that has
// opened several — and where another one is opened (premium).
const spaceChoiceRoute = {
  path: '/mes-espaces',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [{ element: <MaintenanceGate />, children: [{ index: true, lazy: lazyPage(() => import('../pages/espaces/SpaceChoicePage.jsx')) }] }],
};

// Gestion commune (P9-02): a solution of its own, with its own window. Same
// session, same gates; reached only through the switcher of the top bar.
const sharedRoutes = {
  path: '/partage',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/SharedLayout.jsx')),
          children: [
            { index: true, lazy: lazyPage(() => import('../pages/espaces/SpacesListPage.jsx')) },
            { path: ':id', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'dashboard' }) },
            { path: ':id/depenses', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'expenses' }) },
            { path: ':id/calendrier', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'calendar' }) },
            { path: ':id/rapport', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'report' }) },
            { path: ':id/ressources', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'pot' }) },
            { path: ':id/taches', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'tasks' }) },
            { path: ':id/budgets', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'budgets' }) },
            { path: ':id/objectifs', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'goals' }) },
            { path: ':id/foyer', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'household' }) },
            { path: ':id/membres', lazy: lazyScreen(() => import('../pages/espaces/SpaceSection.jsx'), { section: 'members' }) },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
};

// Académie FINCLUDIA (2026-12-07): the learning in a window of its own, reached directly — the same screens
// as the budget management's « Apprendre », open to every signed-in account.
const academyRoutes = {
  path: '/academie',
  element: <RequireAuth />,
  errorElement: <ErrorPage />,
  children: [
    {
      element: <MaintenanceGate />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AcademyLayout.jsx')),
          children: [
            { index: true, lazy: lazyPage(() => import('../pages/academie/AcademyHomePage.jsx')) },
            { path: 'formation', lazy: lazyPage(() => import('../pages/learn/CatalogPage.jsx')) },
            { path: 'formation/:slug', lazy: lazyPage(() => import('../pages/learn/FormationPage.jsx')) },
            { path: 'formation/:slug/quiz/:quizId', lazy: lazyPage(() => import('../pages/learn/QuizPage.jsx')) },
            { path: 'formation/:slug/cours/:courseId', lazy: lazyPage(() => import('../pages/learn/CoursePage.jsx')) },
            { path: 'formation/:slug/certificat', lazy: lazyPage(() => import('../pages/learn/CertificatePage.jsx')) },
            { path: 'mes-formations', lazy: lazyPage(() => import('../pages/account/MyFormationsPage.jsx')) },
            { path: 'apprendre', lazy: lazyPage(() => import('../pages/apprendre/ApprendrePage.jsx')) },
            { path: 'apprendre/termes/:slug', lazy: lazyPage(() => import('../pages/apprendre/TermPage.jsx')) },
            { path: 'apprendre/guides/:slug', lazy: lazyPage(() => import('../pages/apprendre/GuidePage.jsx')) },
            { path: 'apprendre/missions', lazy: lazyPage(() => import('../pages/apprendre/MissionsPage.jsx')) },
            { path: 'apprendre/missions/:slug', lazy: lazyPage(() => import('../pages/apprendre/MissionPlayPage.jsx')) },
            { path: 'progression', lazy: lazyPage(() => import('../pages/apprendre/PassportPage.jsx')) },
            { path: 'certificats', lazy: lazyPage(() => import('../pages/account/MyCertificatesPage.jsx')) },
            { path: '*', element: <NotFoundPage /> },
          ],
        },
      ],
    },
  ],
};

// Administration (recette R8-09): a window of its own, like the two
// applications, with the same top bar — its switcher offers « Administration »
// to administrators only. It used to sit inside the showcase site's layout,
// whose bar had no room for it.
const adminRoutes = {
  path: '/admin',
  errorElement: <ErrorPage />,
  element: <RequireAuth />,
  children: [
    {
      element: <RequireRole role="admin" />,
      children: [
        {
          lazy: lazyPage(() => import('../layouts/AdminShell.jsx')),
          children: [
            {
              lazy: lazyPage(() => import('../pages/admin/AdminLayout.jsx')),
              children: [
                { index: true, lazy: lazyPage(() => import('../pages/admin/AdminDashboardPage.jsx')) },
                {
                  path: 'formations',
                  lazy: lazyPage(() => import('../pages/admin/formations/FormationsListPage.jsx')),
                },
                {
                  path: 'formations/:id',
                  lazy: lazyPage(() => import('../pages/admin/formations/FormationEditorPage.jsx')),
                },
                {
                  path: 'articles',
                  lazy: lazyPage(() => import('../pages/admin/articles/ArticlesListPage.jsx')),
                },
                {
                  path: 'articles/:id',
                  lazy: lazyPage(() => import('../pages/admin/articles/ArticleEditorPage.jsx')),
                },
                {
                  path: 'newsletter',
                  lazy: lazyPage(() => import('../pages/admin/newsletter/NewsletterPage.jsx')),
                },
                {
                  path: 'media',
                  lazy: lazyPage(() => import('../pages/admin/platform/MediaLibraryPage.jsx')),
                },
                {
                  path: 'certificates',
                  lazy: lazyPage(() => import('../pages/admin/platform/CertificatesAdminPage.jsx')),
                },
                {
                  path: 'apprendre',
                  lazy: lazyPage(() => import('../pages/admin/apprendre/GlossaryAdminPage.jsx')),
                },
                {
                  path: 'assistant',
                  lazy: lazyPage(() => import('../pages/admin/finAssistant/FinAssistantAdminPage.jsx')),
                },
                {
                  path: 'missions-fincludia',
                  lazy: lazyPage(() => import('../pages/admin/finMissions/FinMissionsAdminPage.jsx')),
                },
                {
                  path: 'assistant-fincludia',
                  lazy: lazyPage(() => import('../pages/admin/finAssistant/FinAssistantAdminPage.jsx')),
                },
                {
                  path: 'paiements',
                  lazy: lazyPage(() => import('../pages/admin/payments/PaymentsAdminPage.jsx')),
                },
                {
                  path: 'comparateur',
                  lazy: lazyPage(() => import('../pages/admin/comparator/ComparatorAdminPage.jsx')),
                },
                {
                  path: 'partenaires',
                  lazy: lazyPage(() => import('../pages/admin/partners/PartnersAdminPage.jsx')),
                },
                {
                  path: 'forum',
                  lazy: lazyPage(() => import('../pages/admin/forum/ForumModerationPage.jsx')),
                },
                {
                  // R25-06: les demandes sur ses données (loi 18-07).
                  path: 'donnees',
                  lazy: lazyPage(() => import('../pages/admin/dataRequests/DataRequestsAdminPage.jsx')),
                },
                {
                  // R25: la veille réglementaire (sources, validation, bulletin).
                  path: 'veille',
                  lazy: lazyPage(() => import('../pages/admin/veille/RegWatchAdminPage.jsx')),
                },
                {
                  // R60-5: the regulatory values as dated versions, through four steps.
                  path: 'baremes',
                  lazy: lazyPage(() => import('../pages/admin/baremes/RegulatoryVersionsPage.jsx')),
                },
                {
                  path: 'cours-devises',
                  lazy: lazyPage(() => import('../pages/admin/currencies/CurrencyRatesAdminPage.jsx')),
                },
                {
                  // R45-A: the register of countries (FATF, EU, agreements of Algeria).
                  path: 'pays',
                  lazy: lazyPage(() => import('../pages/admin/countries/CountriesAdminPage.jsx')),
                },
                {
                  path: 'users',
                  lazy: lazyPage(() => import('../pages/admin/platform/UsersPage.jsx')),
                },
                {
                  path: 'incidents',
                  lazy: lazyPage(() => import('../pages/admin/platform/IncidentsAdminPage.jsx')),
                },
                {
                  path: 'settings',
                  lazy: lazyPage(() => import('../pages/admin/platform/SettingsPage.jsx')),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

// The public site (P12-06): the same pages in French at their historical
// addresses, and in English and Arabic under /en and /ar. A function, called
// once per language: each tree must be its own set of route objects.
const publicPages = () => [
  // Outside the maintenance gate: an administrator needs a way in even
  // while the rest of the site is closed.
  { path: 'connexion', lazy: lazyPage(() => import('../pages/auth/LoginPage.jsx')) },
  {
    element: <MaintenanceGate />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'formations', lazy: lazyPage(() => import('../pages/formations/FormationsPresentationPage.jsx')) },
      { path: 'outils', lazy: lazyPage(() => import('../pages/outils/ToolsPresentationPage.jsx')) },
      { path: 'blog', lazy: lazyPage(() => import('../pages/blog/BlogListPage.jsx')) },
      { path: 'blog/:slug', lazy: lazyPage(() => import('../pages/blog/ArticlePage.jsx')) },
      { path: 'newsletter/confirmer', lazy: lazyScreen(() => import('../pages/newsletter/NewsletterLinkPage.jsx'), { mode: 'confirm' }) },
      { path: 'newsletter/desinscription', lazy: lazyScreen(() => import('../pages/newsletter/NewsletterLinkPage.jsx'), { mode: 'unsubscribe' }) },
      { path: 'a-propos', lazy: lazyPage(() => import('../pages/AboutPage.jsx')) },
      { path: 'services', lazy: lazyPage(() => import('../pages/ServicesPage.jsx')) },
      { path: 'faq', lazy: lazyPage(() => import('../pages/FaqPage.jsx')) },
      { path: 'fonctionnalites', lazy: lazyPage(() => import('../pages/FeaturesOverviewPage.jsx')) },
      { path: 'contact', lazy: lazyPage(() => import('../pages/ContactPage.jsx')) },
      { path: 'mentions-legales', lazy: lazyPage(() => import('../pages/legal/LegalNoticePage.jsx')) },
      { path: 'confidentialite', lazy: lazyPage(() => import('../pages/legal/PrivacyPolicyPage.jsx')) },
      { path: 'conditions-utilisation', lazy: lazyPage(() => import('../pages/legal/TermsPage.jsx')) },
      { path: 'cookies', lazy: lazyPage(() => import('../pages/legal/CookiesPage.jsx')) },
      // R25-06: les demandes sur ses données (loi 18-07), signed in or not.
      { path: 'mes-donnees', lazy: lazyPage(() => import('../pages/legal/DataRequestPage.jsx')) },
      // R25: the public page of the regulatory watch.
      { path: 'veille-reglementaire', lazy: lazyPage(() => import('../pages/legal/RegWatchPublicPage.jsx')) },
      { path: 'inscription', lazy: lazyPage(() => import('../pages/auth/RegisterPage.jsx')) },
      { path: 'mot-de-passe-oublie', lazy: lazyPage(() => import('../pages/auth/ForgotPasswordPage.jsx')) },
      { path: 'reinitialiser-mot-de-passe', lazy: lazyPage(() => import('../pages/auth/ResetPasswordPage.jsx')) },
      // Public: anyone holding a certificate number can check it.
      { path: 'verification', lazy: lazyPage(() => import('../pages/certificates/VerifyCertificatePage.jsx')) },
      // ECR-0070 (2026-12-07): an investor pack, opened by its recipient through its link.
      { path: 'dossier-investisseur/:secret', lazy: lazyPage(() => import('../pages/investisseurs/InvestorPackPage.jsx')) },
      // test.txt D9 (2026-12-22): a project opened by its guest — the independent controller or the financer.
      { path: 'invitation-projet/:secret', lazy: lazyPage(() => import('../pages/investisseurs/ProjectGuestPage.jsx')) },
      { path: 'invitation-expedition/:secret', lazy: lazyPage(() => import('../pages/investisseurs/CarrierGuestPage.jsx')) },
      // ECR-0151 (2026-12-07): a report shared by a short link.
      { path: 'rapport-partage/:secret', lazy: lazyPage(() => import('../pages/rapports/SharedReportPage.jsx')) },
      { path: 'verification/:number', lazy: lazyPage(() => import('../pages/certificates/VerifyCertificatePage.jsx')) },
      // 2026-12-19: a simple electronic signature, checked by its identifier.
      { path: 'signature/:id', lazy: lazyPage(() => import('../pages/signatures/VerifySignaturePage.jsx')) },
      // Public tools and learning pages (P8-02): a visitor reads them here,
      // a signed-in person is sent to the same page inside the application.
      {
        element: <AppRedirectWhenSignedIn />,
        children: [
          { path: 'apprendre', lazy: lazyPage(() => import('../pages/apprendre/ApprendrePage.jsx')) },
          { path: 'apprendre/termes/:slug', lazy: lazyPage(() => import('../pages/apprendre/TermPage.jsx')) },
          { path: 'apprendre/guides/:slug', lazy: lazyPage(() => import('../pages/apprendre/GuidePage.jsx')) },
          { path: 'outils/comparateur', lazy: lazyPage(() => import('../pages/outils/ComparatorPage.jsx')) },
          { path: 'outils/comparateur/adequation', lazy: lazyPage(() => import('../pages/outils/UsageFitPage.jsx')) },
          { path: 'outils/comparateur/segments/:segment', lazy: lazyPage(() => import('../pages/outils/ComparatorSegmentPage.jsx')) },
          { path: 'outils/comparateur/:theme', lazy: lazyPage(() => import('../pages/outils/ComparatorThemePage.jsx')) },
          { path: 'outils/simulateurs', lazy: lazyPage(() => import('../pages/outils/SimulatorsPage.jsx')) },
          { path: 'outils/simulateurs/:key', lazy: lazyPage(() => import('../pages/outils/SimulatorPage.jsx')) },
          { path: 'outils/offres-emploi', lazy: lazyPage(() => import('../pages/outils/JobOffersPage.jsx')) },
          { path: 'outils/atelier', lazy: lazyPage(() => import('../pages/outils/WorkshopPage.jsx')) },
          { path: 'outils/postal', lazy: lazyPage(() => import('../pages/outils/PostalReferencePage.jsx')) },
          // IFU, CNAS, CASNOS and the official activity lists (2026-12-12).
          { path: 'outils/ifu', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'ifu' }) },
          { path: 'outils/cnas', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'cnas' }) },
          { path: 'outils/casnos', lazy: lazyScreen(() => import('../pages/outils/FiscalSocialPage.jsx'), { screen: 'casnos' }) },
          { path: 'outils/activites', lazy: lazyPage(() => import('../pages/outils/ActivitiesPage.jsx')) },
          // R44-07: the « Référentiel Algérie 2026 » — legal forms, publics and checklists, international circuits.
          { path: 'outils/formes', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'formes' }) },
          { path: 'outils/publics', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'publics' }) },
          { path: 'outils/international', lazy: lazyScreen(() => import('../pages/outils/ReferentielPage.jsx'), { screen: 'international' }) },
          // R45-A: high-risk countries and Algeria's trade agreements; the SCF nomenclature.
          { path: 'outils/pays', lazy: lazyPage(() => import('../pages/outils/CountriesPage.jsx')) },
          { path: 'outils/scf', lazy: lazyPage(() => import('../pages/outils/ScfPage.jsx')) },
          // R45-D: the SCF texts and models published by the State; the accounting schemes of the manual.
          { path: 'outils/scf-officiel', lazy: lazyPage(() => import('../pages/outils/ScfOfficialPage.jsx')) },
          { path: 'outils/schemas-comptables', lazy: lazyPage(() => import('../pages/outils/SchemasPage.jsx')) },
        ],
      },
      {
        element: <RequireAuth />,
        children: [{ path: 'paiement/retour', lazy: lazyPage(() => import('../pages/payments/PaymentReturnPage.jsx')) }],
      },
      // The former connected space: every address now lives under /app.
      ...LEGACY_REDIRECTS.map((redirect) => ({
        path: redirect.prefix ? `${redirect.from}/*` : redirect.from,
        element: <LegacyRedirect to={redirect.to} prefix={redirect.prefix} />,
      })),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export const router = createBrowserRouter([
  {
    // Every screen opens at its top (ScrollReset.jsx).
    element: <ScrollReset />,
    children: [
      appRoutes,
      businessRoutes('/pro', 'professionnel'),
      businessRoutes('/international', 'international'),
      projectRoutes,
      cabinetRoutes,
      identityRoute,
      // R26 (2026-12-02): each international solution has its own address — it
      // opens its organisation in the international space (or its creation).
      { path: '/diaspora', element: <Navigate to="/international?public=PUB-10" replace /> },
      { path: '/micro-importation', element: <Navigate to="/international?public=PUB-08" replace /> },
      { path: '/commerce-international', element: <Navigate to="/international?public=PUB-09" replace /> },
      spaceChoiceRoute,
      sharedRoutes,
      academyRoutes,
      adminRoutes,
      { path: '/espaces', element: <Navigate to="/partage" replace /> },
      {
        path: '/',
        element: <LocaleScope />,
        errorElement: <ErrorPage />,
        children: publicPages(),
      },
      ...PREFIXED_LANGUAGES.map((lang) => ({
        path: `/${lang}`,
        element: <LocaleScope lang={lang} />,
        errorElement: <ErrorPage />,
        children: publicPages(),
      })),
    ],
  },
]);

