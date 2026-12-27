import { DataStateLine } from './FreshnessMeasures.jsx';
import { StockTurnLine } from './ProductionSteer.jsx';
import { marginDetail } from '../../lib/marginDetail.js';
import { AeActivity } from './AeActivity.jsx';
import { StatusHistory } from './StatusHistory.jsx';
import { HomeCash, OwnerMoves } from './OwnerMoves.jsx';
import { AeReport } from './AeReport.jsx';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { INTERNATIONAL_SOLUTIONS, spaceByKey, userSolutions } from '../../config/spaces.js';
import { useTranslation } from 'react-i18next';
import { Building2, FilePlus2, FileText, Mail, ReceiptText, TrendingUp } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import AdultOnly from '../../components/fincludia/AdultOnly.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import { Measure } from './SalesMeasures.jsx';
import ProgressionMeasures, { DisciplineLine } from './ProgressionMeasures.jsx';
import { adultRefusalReason, isAdultRefusal } from '../../lib/adultRefusal.js';
import { useOrganisation, usePublicWindow } from '../../lib/organisation.js';
import WebhooksSection from './WebhooksSection.jsx';
import { MicroImportHolder } from './MicroImport.jsx';
import { CreateOrganisation, IdentitySection, LinkedAccountSection, ProAccountSection, JournalSection, MembersSection, OrganisationBar } from './Organisation.jsx';
import { AgingSection, InvoicingSection, invoicingError } from './Invoicing.jsx';
import { BudgetSection, CashPlanSection, SpecialisedHome, SteeringSection, StockSection } from './Pilot.jsx';
import { TradeSection } from './Trade.jsx';
import { ProductionSection } from './Production.jsx';
import { AnalyticsSection, ErpTab } from './Erp.jsx';
import { PatrimonySection } from './Diaspora.jsx';
import { InvestAlgeriaSection } from './InvestAlgeria.jsx';
import { ToolsSection } from './Tools.jsx';
import { CampaignsSection, HrSection, PartnersSection } from './LotG.jsx';
import { PassportSection, ReceivablesFinancingSection } from './Financing.jsx';
import { PayrollSection } from './Payroll.jsx';
import { StaffSection } from './Staff.jsx';
import { LedgerSection } from './Ledger.jsx';
import { CashBooks } from './Register.jsx';
import { OrgProjects } from './OrgProjects.jsx';
import { OfficialStatements } from './OfficialStatements.jsx';
import { StatementsShortcut } from './StatementsShortcut.jsx';
import { OrgTasks } from './OrgTasks.jsx';
import { SchemaLinks } from './SchemaLinks.jsx';
import { ProjectModelLinks } from './ProjectModelLinks.jsx';
import { TaxSection } from './Tax.jsx';
import { FirmsSection } from './Firms.jsx';
import AuditAppointments from './AuditAppointments.jsx';
import { WatchSection } from './Watch.jsx';
import { StartupValidationSection } from './StartupValidation.jsx';
import { StartupLabSection } from './StartupLab.jsx';
import { RecurringSection } from './Recurring.jsx';
import { CashSection } from './Cash.jsx';
import { WorkingCapitalSection } from './WorkingCapital.jsx';
import { InvestorsSection } from './Investors.jsx';
import { DocumentsSection } from './Documents.jsx';
import { ReportsSection } from './Reports.jsx';
import { ExportCenterSection } from './ExportCenter.jsx';
import { ErpCockpit, StartupCockpit, TrendsSection } from './Cockpits.jsx';
import { ProfitabilitySection } from './Profitability.jsx';
import { PracticeSetup } from './PracticeSetup.jsx';
import { ImportCashSimulation } from './ImportCashSim.jsx';
import { DebtSection } from './Debts.jsx';
import { RiskMapSection } from './RiskMap.jsx';
import { RatiosSection } from './Ratios.jsx';
import { ActionPlanSection } from './ActionPlan.jsx';
import { StartupIndicatorsSection } from './StartupIndicators.jsx';
import { LabelRequestsSection } from './LabelRequests.jsx';
import { FinancingNeedSection } from './FinancingNeed.jsx';
import { TransitionSection } from './Transition.jsx';
import { BusinessModelSection, CapTableSection, ValuePropositionSection } from './StartupModel.jsx';
import { StartupCreationPath } from './StartupCreation.jsx';
import { AeFormalitiesSection } from './AeFormalities.jsx';
import { ReferentielChecklistSection } from './ReferentielChecklist.jsx';
import { BusinessJourney } from './Journey.jsx';
import PublicPreview from './PublicPreview.jsx';
import PublicDashboards from './PublicDashboards.jsx';
import ManagementIndicators from './ManagementIndicators.jsx';
import { allowedTabs, tabLabelKey, tabOfSlug, TAB_ICONS, TAB_SLUGS } from './businessTabs.js';
import { PUBLIC_ICONS, publicOfUser, spaceOfPublicKey } from '../../config/spaces.js';
import '../../components/fincludia/Fincludia.css';
import './Business.css';

// Espace entreprise (P7-02), le socle de l'ERP annoncé par l'annexe 1 du
// contrat.
//
// Cette page montre des FAITS DE TRÉSORERIE : ce qui est entré, ce qui est
// sorti, ce qui reste dû. Elle ne montre ni bilan, ni compte de résultat, ni
// TVA — et elle le dit à hauteur des chiffres plutôt qu'en note de bas de
// page, parce que la confusion entre « ma trésorerie » et « mon résultat » est
// exactement ce qui coûte cher à une entreprise.
//
// Chaque chiffre arrive enveloppé dans le contrat du moteur : rien n'est
// recalculé ici, et « non calculé » reste visiblement différent de zéro.
//
// P13-05, lot A (2026-11-23): the organisations of the client's référentiel.
// The bar on top chooses the organisation (and shows the invitations
// received); everything under it is that organisation, read again from
// scratch when the choice changes, and shown according to the person's role.
export default function BusinessPage({ space = 'professionnel' }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [organisationId, setOrganisationId] = useOrganisation();
  // R26: /diaspora, /micro-importation, /commerce-international arrive with
  // the public of their solution: its organisation is opened, or created.
  const [query] = useSearchParams();
  // R28: « ?public=aucun » is the window of the organisations created before the publics.
  // R29: the window is kept (lib/organisation.js) for the pages without « ?public= ».
  const [storedPublic, setStoredPublic] = usePublicWindow();
  const navigate = useNavigate();
  const askedRaw = query.get('public');
  const [creating, setCreating] = useState(false);
  const mine = useApi('/fin/entreprise/organisations');
  const organisations = mine.data?.organisations ?? [];
  const invitations = mine.data?.invitations ?? [];
  const windowOf = (org) => org.publicKey ?? 'aucun';
  const inThisSpace = (key) => key && (key === 'aucun' ? space === 'professionnel' : spaceOfPublicKey(key) === space);
  // The window: the one asked in the address, else the one kept, else the one
  // of the organisation chosen, else the account's own public.
  const kept = organisations.find((org) => org.id === organisationId);
  const windowKey = [askedRaw, storedPublic, kept && windowOf(kept), publicOfUser(user, space)].find(inThisSpace) ?? null;
  const askedPublic = windowKey === 'aucun' ? null : windowKey;
  const asking = Boolean(windowKey);
  // A choice kept from another session that is no longer one of mine: the
  // server would answer « not found »; fall back to my own organisation.
  const known = organisations.some((org) => org.id === organisationId);
  // R28: the organisation already chosen when it is of the window, else the first one of it.
  const ofWindow = organisations.filter((org) => !windowKey || windowOf(org) === windowKey);
  const ofAsked = asking ? (ofWindow.find((org) => org.id === organisationId) ?? ofWindow[0] ?? null) : null;
  // R27: /diaspora, /micro-importation... for a solution the account has not opened.
  const askedClosed = space === 'international' && INTERNATIONAL_SOLUTIONS.includes(askedPublic) && !userSolutions(user).includes(askedPublic);
  const current = asking ? (ofAsked?.id ?? null) : known ? organisationId : ((organisations.find((org) => org.role === 'owner') ?? organisations[0])?.id ?? null);
  // Kept choices brought in line AFTER the render: changing them during it
  // updated the space switch of the top bar in the middle of this render.
  const loaded = Boolean(mine.data);
  const askedId = ofAsked?.id ?? null;
  useEffect(() => {
    if (!loaded) return;
    if (windowKey && windowKey !== storedPublic) setStoredPublic(windowKey);
    if (askedId && organisationId !== askedId) setOrganisationId(askedId);
    else if (!askedId && organisationId && !known) setOrganisationId(null);
  }, [loaded, windowKey, storedPublic, askedId, organisationId, known, setStoredPublic, setOrganisationId]);
  const currentRole = organisations.find((org) => org.id === current)?.role ?? null;
  // R25-01: the space is named after the public of the window (or, before one
  // exists, of the account): « Espace Diaspora », « Espace PME »...
  const currentOrg = organisations.find((org) => org.id === current);
  const ownPublic = asking ? askedPublic : (currentOrg?.publicKey ?? publicOfUser(user, space));
  // R28 (2026-12-03): each public is a space of its own (« la PME seule, la PMI
  // seule, la diaspora seule... »): the bar offers only the organisations of
  // the window the person is in; the others are in the space switcher.
  const samePublic = asking ? ofWindow : organisations;
  const head = ownPublic ? { title: t(`workspaces.publics.${ownPublic}.title`), intro: t(`workspaces.publics.${ownPublic}.intro`) } : { title: t(`workspaces.${space}.title`), intro: t(`workspaces.${space}.intro`) };
  useDocumentMeta(head.title, head.intro);

  if (isAdultRefusal(mine.error)) {
    return (
      <>
        <PageHeader icon={(ownPublic && PUBLIC_ICONS[ownPublic]) || Building2} title={head.title} subtitle={head.intro} maxWidth={1100} />
        <div className="business-page">
          <AdultOnly reason={adultRefusalReason(mine.error)} />
        </div>
      </>
    );
  }
  if (mine.status === 'loading' && !mine.data) return <LoadingState />;
  if (mine.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={mine.reload} />;

  // R29: an organisation created or joined in another window opens that window.
  const chosen = (id, publicKey) => {
    if (publicKey !== undefined) {
      const key = publicKey ?? 'aucun';
      if (inThisSpace(key)) {
        setStoredPublic(key);
        if (askedRaw && askedRaw !== key) navigate(`?public=${key}`, { replace: true });
      }
    }
    setOrganisationId(id);
    setCreating(false);
    mine.reload();
  };

  return (
    <>
      <PageHeader icon={(ownPublic && PUBLIC_ICONS[ownPublic]) || Building2} title={head.title} subtitle={head.intro} maxWidth={1100} />
      <div className="business-page">
        <OrganisationBar
          organisations={samePublic}
          invitations={invitations}
          current={current}
          role={currentRole}
          onSwitch={chosen}
          onNew={() => setCreating(true)}
          onAnswered={(id, publicKey) => (id ? chosen(id, publicKey) : mine.reload())}
        />
        {askedClosed ? (
          <section className="business-solution-closed" aria-labelledby="solution-closed-title">
            <h2 id="solution-closed-title">{t('workspaces.solutionClosed.title', { name: t(`business.org.publics.${askedPublic}`) })}</h2>
            <p>{t(user?.accessLevel === 'premium' ? 'workspaces.solutionClosed.premium' : 'workspaces.solutionClosed.standard')}</p>
            <Button to="/mes-espaces" arrow>
              {t('workspaces.solutionClosed.open')}
            </Button>
          </section>
        ) : creating || organisations.length === 0 || (asking && mine.data && !ofAsked) ? (
          <>
            <CreateOrganisation key={ownPublic ?? 'none'} space={space} solutions={space === 'international' ? userSolutions(user) : null} ownPublic={ownPublic} currency={user?.finCurrency ?? 'DZD'} onCreated={chosen} onCancel={samePublic.length > 0 ? () => setCreating(false) : null} />
            {/* R29: a window not started yet shows what it is, under the creation form (remark of 27/12: create first). */}
            {samePublic.length === 0 && <PublicPreview publicKey={ownPublic} />}
          </>
        ) : (
          <BusinessSpace key={current} space={space} />
        )}
      </div>
    </>
  );
}

// One organisation: what the person's role lets them see and do.
// R22 (2026-11-29): its parts are the menu of the space's sidebar
// (businessTabs.js), each at its own address (/pro/ventes...).
function FirmInvitationBanner({ onOpen }) {
  const { t } = useTranslation();
  const list = useApi('/fin/entreprise/cabinets/invitations').data?.invitations ?? [];
  if (list.length === 0) return null;
  return (
    // 27/12: the message and its button on one line, the button a real button.
    <div className="firm-invite-banner" role="status">
      <span className="firm-invite-banner-icon" aria-hidden="true">
        <Mail size={20} />
      </span>
      <p>{t('business.firmInviteBanner', { count: list.length, cabinet: list[0].cabinet?.name ?? '' })}</p>
      <Button variant="primary" className="firm-invite-banner-btn" onClick={onOpen} arrow>
        {t('business.firmInviteBannerOpen')}
      </Button>
    </div>
  );
}

function BusinessSpace({ space }) {
  const { t, i18n } = useTranslation();
  const [message, setMessage] = useState(null);
  const [params] = useSearchParams();
  const { onglet } = useParams();
  // The part in the address (/pro/ventes); the former `?onglet=` still arrives.
  const tab = tabOfSlug(onglet) ?? params.get('onglet');
  const navigate = useNavigate();
  const setTab = (key) => {
    setMessage(null);
    navigate(TAB_SLUGS[key] ? `${spaceByKey(space).home}/${TAB_SLUGS[key]}` : spaceByKey(space).home);
  };
  const business = useApi('/fin/entreprise');
  const can = (action) => (business.data?.permissions ?? []).includes(action);
  // Only once the organisation is known, and only what the role may read
  // (P13-05): a refused request would only show an error.
  const hasBusiness = Boolean(business.data?.entreprise);
  const readsFinance = hasBusiness && can('finance.read');
  const dashboard = useApi(readsFinance ? '/fin/entreprise/tableau-de-bord' : null);
  const documents = useApi(readsFinance ? '/fin/entreprise/documents' : null);

  if (business.status === 'loading' && !business.data) return <LoadingState />;
  if (business.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={business.reload} />;

  const entreprise = business.data?.entreprise ?? null;

  async function run(action, okKey) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      business.reload();
      if (readsFinance) {
        dashboard.reload();
        documents.reload();
      }
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: invoicingError(t, err) });
      return false;
    }
  }

  const tabs = allowedTabs(space, business.data?.permissions ?? [], hasBusiness, business.data?.modules ?? null);
  const current = tabs.includes(tab) ? tab : tabs[0];

  const notice = message && (
    <p className={message.kind === 'ok' ? 'form-status business-message' : 'form-error business-message'} role="status">
      {message.text}
    </p>
  );

  return (
    <>
      {!entreprise && notice}

      {entreprise && (
        <>
          {!readsFinance && <Notice variant="info">{t('business.org.noFigures')}</Notice>}
          {tabs.length > 1 && (
            <h2 className="business-current">
              {(() => {
                const Icon = TAB_ICONS[current];
                return <Icon size={22} aria-hidden="true" />;
              })()}
              {t(tabLabelKey(current, business.data?.entreprise?.publicKey))}
            </h2>
          )}
          {notice}
          {/* 27/12: an accounting firm's invitation is seen on arriving, with a way to its answer (« Équipe »). */}
          {current !== 'team' && tabs.includes('team') && entreprise.publicKey !== 'PUB-02' && <FirmInvitationBanner onOpen={() => setTab('team')} />}

          {/* R27: a startup being created starts with its creation steps; the
              management dashboard comes once it is created. */}
          {current === 'home' && entreprise.publicKey === 'PUB-03' && (
            <StartupCreationPath can={can} run={run} tabs={tabs} onOpen={setTab} onCreated={() => window.location.assign(spaceByKey(space).home)} />
          )}
          {/* R22-03: the start guide of the public (tab 09_PARCOURS), at the head of its home. */}
          {current === 'home' && entreprise.publicKey && entreprise.publicKey !== 'PUB-03' && (
            <BusinessJourney can={can} run={run} tabs={tabs} publicKey={entreprise.publicKey} onOpen={setTab} />
          )}
          {/* ECR-0073 (2026-12-07): the cash register, at the top of the Micro-entreprise's home. */}
          {current === 'home' && can('cashbook.read') && <CashSection business={entreprise} can={can} run={run} />}
          {current === 'home' && can('ledger.read') && <DataStateLine />}
          {/* R56-14 (ECR-0052, ECR-0264): the cockpit of the startup, the steering board of the ERP publics. */}
          {current === 'home' && ['PUB-03', 'PUB-04'].includes(entreprise.publicKey) && can('finance.read') && (
            <StartupCockpit currency={entreprise.currency} can={can} run={run} onOpen={(key) => tabs.includes(key) && setTab(key)} />
          )}
          {/* R57-2 (ECR-0020): the profile of the practice of a liberal profession, in five steps. */}
          {current === 'home' && entreprise.publicKey === 'PUB-01' && can('tax.read') && (
            <PracticeSetup business={entreprise} can={can} run={run} onOpen={(key) => tabs.includes(key) && setTab(key)} />
          )}
          {current === 'home' && ['PUB-05', 'PUB-06', 'PUB-07'].includes(entreprise.publicKey) && can('finance.read') && (
            <ErpCockpit currency={entreprise.currency} onOpen={(key) => tabs.includes(key) && setTab(key)} />
          )}
          {current === 'home' && entreprise.publicKey !== 'PUB-03' && (
            <>
              {/* La phrase qui cadre tout le reste, au-dessus des chiffres et
                  non en dessous. */}
              {dashboard.data && <Notice variant="info">{dashboard.data.avertissement}</Notice>}
              {dashboard.status === 'loading' && !dashboard.data ? (
                <LoadingState />
              ) : (
                <>
                  {/* R25 (2026-12-01): invoicing one click away from the home. */}
                  {/* R25-01: each public's first action, one click away. */}
                  {(tabs.includes('trade') || tabs.includes('projects') || tabs.includes('validation')) && (
                    <nav className="business-quick" aria-label={t('business.quick.title')}>
                      {tabs.includes('validation') && (
                        <Button to={`${spaceByKey(space).home}/${TAB_SLUGS.validation}`} className="btn-lg">
                          <FilePlus2 size={18} aria-hidden="true" /> {t('business.quick.validation')}
                        </Button>
                      )}
                      {tabs.includes('trade') && (
                        <Button to={`${spaceByKey(space).home}/${TAB_SLUGS.trade}`} className="btn-lg">
                          <FilePlus2 size={18} aria-hidden="true" /> {t('business.quick.operation')}
                        </Button>
                      )}
                      {tabs.includes('projects') && business.data?.entreprise?.publicKey === 'PUB-10' && (
                        <Button to={`${spaceByKey(space).home}/${TAB_SLUGS.projects}`} className="btn-lg">
                          <FilePlus2 size={18} aria-hidden="true" /> {t('business.quick.projects')}
                        </Button>
                      )}
                    </nav>
                  )}
                  {can('documents.write') && tabs.includes('sales') && (
                    <nav className="business-quick" aria-label={t('business.quick.title')}>
                      <Button to={`${spaceByKey(space).home}/ventes?nouveau=invoice`} className="btn-lg">
                        <FilePlus2 size={18} aria-hidden="true" /> {t('business.quick.invoice')}
                      </Button>
                      <Button to={`${spaceByKey(space).home}/ventes?nouveau=quote`} variant="secondary">
                        <FileText size={18} aria-hidden="true" /> {t('business.quick.quote')}
                      </Button>
                      <Button to={`${spaceByKey(space).home}/ventes?nouveau=purchase`} variant="secondary">
                        <ReceiptText size={18} aria-hidden="true" /> {t('business.quick.purchase')}
                      </Button>
                    </nav>
                  )}
                  <StatementsShortcut can={can} tabs={tabs} home={spaceByKey(space).home} />
                  <OrgTasks
                    canWrite={can('journey.write')}
                    canChecklist={can('org.update')}
                    companyHref={tabs.includes('company') ? `${spaceByKey(space).home}/${TAB_SLUGS.company}` : null}
                    taxHref={tabs.includes('accounting') && can('tax.read') ? `${spaceByKey(space).home}/${TAB_SLUGS.accounting}` : null}
                  />
                  {/* R30: the public's own dashboards (référentiel, 10_TABLEAUX), not a standard one. */}
                  {/* GP-F01 (2026-12-23): « Nouveau projet » from the public's dashboard. */}
                  {/* R60-67 (24/12, the client: the spaces are closed to one another): « Nouveau projet » opens the
                      space's own Projects tab, never the project space. */}
                  {can('project.manage') && tabs.includes('projects') && (
                    <p className="business-dashboard-action">
                      <Link to={`${spaceByKey(space).home}/${TAB_SLUGS.projects}`} id="dashboard-new-project">{t('projectsSpace.nav.create')}</Link>
                    </p>
                  )}
                  {/* REC-063 / REC-079 (24/12): a search field on the home; it opens the organisation's search with the words typed. */}
                  {tabs.includes('tools') && (
                    <form className="business-home-search" role="search" onSubmit={(e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q')?.toString().trim(); if (q && q.length >= 2) navigate(`${spaceByKey(space).home}/${TAB_SLUGS.tools}?q=${encodeURIComponent(q)}`); }}>
                      <input name="q" id="business-home-search" maxLength={80} placeholder={t('business.homeSearch.placeholder')} aria-label={t('business.homeSearch.label')} />
                      <button type="submit" className="btn btn-secondary">{t('business.homeSearch.submit')}</button>
                    </form>
                  )}
                  {entreprise.publicKey ? <PublicDashboards canEnter={can('indicators.write')} /> : <SpecialisedHome publicKey={null} dashboard={dashboard.data} />}
                  {entreprise.publicKey && <ManagementIndicators />}

                  {/* 2026-12-20 (the client: « le besoin d'un public cible n'est pas le besoin d'un autre »): the auto-entrepreneur
                      reads its own dashboards above; the standard cash, sales and ageing blocks are not repeated for it. */}
                  {entreprise.publicKey === 'PUB-02' && can('smallbooks.read') && <AeActivity business={entreprise} onOpen={(key) => tabs.includes(key) && setTab(key)} />}
                  {entreprise.publicKey === 'PUB-02' && can('smallbooks.read') && <HomeCash business={entreprise} />}
                  {entreprise.publicKey !== 'PUB-02' && (
                  <section aria-labelledby="business-cash">
                    <h2 id="business-cash">{t('business.cashTitle')}</h2>
                    <div className="fin-figure-grid">
                      <FigureCard label={t('business.cashIn')} answer={dashboard.data?.encaissements} />
                      <FigureCard label={t('business.cashOut')} answer={dashboard.data?.decaissements} />
                      <FigureCard label={t('business.balance')} answer={dashboard.data?.tresorerie} />
                      {tabs.includes('sales') && <FigureCard label={t('business.receivables')} answer={dashboard.data?.creances} />}
                      <FigureCard label={t('business.payables')} answer={dashboard.data?.dettes} />
                      <FigureCard label={t('business.overdue')} answer={dashboard.data?.echu} />
                    </div>
                    {/* R61-4 (MES-0064; CAL-0099): payments received on invoices, refunds on credit notes deducted. */}
                    {tabs.includes('sales') && (
                      <ul className="customers-figures">
                        {/* R60-45 (MES-0161, 0232, 0272; CAL-0080): the net turnover of the period, credit notes deducted; and what remains due (MES-0233, CAL-0086). */}
                        <Measure id="caNet" label={t('salesMeasures.labels.caNet')} answer={dashboard.data?.mesuresVentes?.caNet} />
                        <Measure id="creancesOuvertes" label={t('salesMeasures.labels.creancesOuvertes')} answer={dashboard.data?.mesuresVentes?.creancesOuvertes} />
                        <Measure id="encaissements" label={t('salesMeasures.labels.encaissements')} answer={dashboard.data?.mesuresVentes?.encaissements} />
                      </ul>
                    )}
                  </section>

                  )}
                  {/* P13-05, lot B: what was sold and what is promised, excluding tax. */}
                  {dashboard.data && entreprise.publicKey !== 'PUB-02' && (
                    <section aria-labelledby="business-sales">
                      <h2 id="business-sales">
                        <TrendingUp size={18} aria-hidden="true" /> {t('business.inv.salesTitle')}
                      </h2>
                      <div className="fin-figure-grid">
                        <FigureCard label={t('business.inv.invoiced')} answer={dashboard.data.caFacture} />
                        <FigureCard label={t('business.inv.margin')} answer={dashboard.data.marge} detail={marginDetail(dashboard.data.marge, t, i18n.language)} />
                        <FigureCard label={t('business.inv.openQuotes')} answer={dashboard.data.devisEnCours} />
                        {dashboard.data.aRembourser?.resultat > 0 && <FigureCard label={t('business.inv.refundDue')} answer={dashboard.data.aRembourser} />}
                      </div>
                    </section>
                  )}

                  {entreprise.publicKey !== 'PUB-02' && <AgingSection aging={dashboard.data?.balanceAgee} currency={entreprise.currency} />}

                  {dashboard.data?.enRetard?.length > 0 && (
                    <section aria-labelledby="business-late">
                      <h2 id="business-late">{t('business.lateTitle')}</h2>
                      <ul className="business-late">
                        {dashboard.data.enRetard.map((row) => (
                          <li key={row.id}>
                            <span className="business-late-label">
                              {row.numero} · {row.libelle}
                            </span>
                            <span className="business-late-due">{formatDate(i18n.language, row.echeance)}</span>
                            <span className="business-late-amount">{formatAmount(i18n.language, row.resteDu, entreprise.currency)}</span>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </>
          )}

          {/* P13-05, lot B (19_CYCLE_FACTURE): clients, quotes, invoices,
              credit notes, reminders, export. */}
          {current === 'sales' && <InvoicingSection business={entreprise} documents={documents.data?.documents ?? []} can={can} run={run} measures={dashboard.data?.mesuresVentes} />}
          {/* ECR-0253 (2026-12-07): recurring invoicing, under the invoices. */}
          {current === 'sales' && can('recurring.read') && <RecurringSection business={entreprise} can={can} run={run} />}

          {/* P13-05, lot D: micro-import and international trade. */}
          {current === 'trade' && <TradeSection business={entreprise} can={can} run={run} />}
          {/* R57-5 (ECR-0358): the cash an import needs, as a scenario apart from the real operations. */}
          {current === 'trade' && can('trade.read') && <ImportCashSimulation currency={entreprise.currency} />}

          {/* R42 (2026-12-09): the projects are a space of their own (/projets); the former address leads there. */}
          {/* test.txt B1 (2026-12-16): the Projects tab is the project file itself, no longer a door to the project space. */}
          {current === 'projects' && <OrgProjects business={entreprise} can={can} run={run} />}
          {/* P13-05, lot E: the diaspora's patrimony — a part of its own since R42. */}
          {current === 'patrimony' && <PatrimonySection business={entreprise} canWrite={can('patrimony.write')} run={run} />}
          {/* test.txt D1 (2026-12-20): ECR-0379 « Investir en Algérie ». */}
          {current === 'invest' && <InvestAlgeriaSection business={entreprise} canWrite={can('org.update')} run={run} checklistHref={tabs.includes('company') ? `${spaceByKey(space).home}/${TAB_SLUGS.company}` : null} />}

          {current === 'funding' && (
            <>
              {/* test.txt E5 (2026-12-22): the diagnosis of the financial need (startups, PME and, R60-23, the liberal professions: ECR-0200). */}
              {['PUB-01', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06'].includes(entreprise.publicKey) && can('financingneed.read') && <FinancingNeedSection currency={entreprise.currency} />}
              <PartnersSection business={entreprise} can={can} run={run} />
              {/* Lot F bis: the financial passport (FAC-010) and the receivables to finance (FAC-011). */}
              {can('finance.read') && <PassportSection can={can} run={run} />}
              {can('finance.read') && entreprise.publicKey === 'PUB-02' && <DisciplineLine measures={dashboard.data?.mesuresProgression} />}
              {/* R42: the receivables to finance and crowdfunding, for the publics that have them. */}
              {can('factoring.read') && <ReceivablesFinancingSection business={entreprise} can={can} run={run} />}
              {can('crowdfunding.read') && <CampaignsSection business={entreprise} can={can} run={run} />}
              {/* Lot S (2026-12-07): ECR-0069, the shareholders' register. */}
              {can('captable.read') && <CapTableSection business={entreprise} can={can} run={run} />}
              {/* 2026-12-07: valuation and dilution, data room, investor pack (ECR-0068, ECR-0218, ECR-0220, ECR-0070). */}
              {can('investors.read') && <InvestorsSection business={entreprise} can={can} run={run} />}
            </>
          )}
          {current === 'hr' && (
            <>
              <HrSection business={entreprise} can={can} run={run} />
              <StaffSection business={entreprise} can={can} run={run} />
            </>
          )}
          {current === 'payroll' && <PayrollSection business={entreprise} can={can} run={run} />}
          {/* R42: the books for the publics that keep them (ledger module); the tax obligations for every one. */}
          {current === 'accounting' && can('ledger.read') && <LedgerSection business={entreprise} can={can} run={run} />}
          {/* R24: the tax calendar and the annual return, under the books. */}
          {current === 'accounting' && can('tax.read') && <TaxSection can={can} run={run} currency={entreprise.currency} />}
          {/* test.txt C1 / C2 (2026-12-16): the cash accounting of the small entities (PE01 to PE04) — under Comptabilité,
              or under the reports of a public without it (micro-importer). */}
          {can('smallbooks.read') && (current === 'accounting' || (current === 'reports' && entreprise.publicKey !== 'PUB-02')) && <CashBooks business={entreprise} can={can} run={run} />}
          {/* 2026-12-20: the owner's own money and the real cash of the activity, apart from its turnover. */}
          {current === 'accounting' && can('smallbooks.read') && <OwnerMoves business={entreprise} can={can} run={run} />}
          {/* 2026-12-15: the project model of the organisation's public, on its home. */}
          {current === 'home' && dashboard.data?.statutAVerifier && (
            <p role="status" className="business-hint">
              {t('business.statusToVerify')}
            </p>
          )}
          {current === 'home' && <ProjectModelLinks publicKey={entreprise.publicKey} href={tabs.includes('projects') ? `${spaceByKey(space).home}/${TAB_SLUGS.projects}` : null} />}

          {current === 'tools' && <ToolsSection business={entreprise} can={can} onOpen={(key) => key && setTab(key)} />}
          {current === 'validation' && (
            <>
              <StartupValidationSection can={can} run={run} />
              {/* R56-11: ECR-0054, ECR-0056, ECR-0065, ECR-0071. */}
              <StartupLabSection can={can} run={run} currency={entreprise.currency} />
              {/* Lot S (2026-12-07): ECR-0057, ECR-0058, ECR-0209. */}
              <ValuePropositionSection can={can} run={run} />
              {/* test.txt B3: the 9-block canvas is the project file's, which takes up this value proposition. */}
              {tabs.includes('projects') && (
                <p className="inv-muted">
                  {t('business.validationCanvas')} <Link to={`${spaceByKey(space).home}/${TAB_SLUGS.projects}`}>{t('business.validationCanvasLink')}</Link>
                </p>
              )}
              <BusinessModelSection business={entreprise} can={can} run={run} />
            </>
          )}
          {current === 'watch' && <WatchSection onOpenCompany={can('org.update') ? () => setTab('company') : null} />}

          {current === 'stock' && <StockSection currency={entreprise.currency} canWrite={can('stock.write')} canInvoice={can('documents.write')} showValues={readsFinance} run={run} />}
          {current === 'stock' && entreprise.publicKey === 'PUB-07' && can('production.read') && readsFinance && <StockTurnLine />}
          {/* Lot Q (2026-12-06, public_cible 05/06/07): the purchasing chain. */}
          {current === 'purchasing' && <ErpTab currency={entreprise.currency} can={can} showValues={readsFinance} run={run} />}
          {/* Lot Q, 2nd part (2026-12-06, public_cible 04/06/07): cost centres. */}
          {current === 'analytics' && <AnalyticsSection currency={entreprise.currency} can={can} run={run} />}
          {/* test.txt E4 (2026-12-22): the performance ratios of the PME and the PMI. */}
          {current === 'analytics' && ['PUB-06', 'PUB-07'].includes(entreprise.publicKey) && can('ratios.read') && <RatiosSection can={can} run={run} />}
          {/* Lot P (2026-12-06, public_cible 07_PMI): the PMI's production. */}
          {current === 'production' && <ProductionSection currency={entreprise.currency} canWrite={can('production.write')} showValues={readsFinance} run={run} />}

          {current === 'steer' && (
            <>
              {/* test.txt E6 (2026-12-22): the plan of actions. */}
              {can('actions.read') && <ActionPlanSection can={can} run={run} onOpen={(key) => tabs.includes(key) && setTab(key)} />}
              {entreprise.publicKey === 'PUB-03' && can('finance.read') && <StartupIndicatorsSection can={can} run={run} />}
              {entreprise.publicKey === 'PUB-03' && can('org.read') && <LabelRequestsSection can={can} run={run} />}
              <StatementsShortcut can={can} tabs={tabs} home={spaceByKey(space).home} />
              <CashPlanSection currency={entreprise.currency} canWrite={can('cash.write')} run={run} industrial={entreprise.publicKey === 'PUB-07'} />
              {/* ECR-0084 / ECR-0122 (2026-12-07): the working capital. */}
              {can('workingcap.read') && <WorkingCapitalSection business={entreprise} can={can} run={run} />}
              <SteeringSection dashboard={dashboard.data} currency={entreprise.currency} modules={business.data?.modules ?? null} />
              <BudgetSection currency={entreprise.currency} canWrite={can('budget.write')} run={run} />
              <ProgressionMeasures measures={dashboard.data?.mesuresProgression} />

              {/* Les états que le contrat annonce et que nous ne produisons pas,
                  avec ce qui leur manque. Les taire les ferait passer pour
                  oubliés ; les annoncer « bientôt » serait une promesse que rien
                  ne permet de tenir. */}
              <section aria-labelledby="business-blocked">
                <h2 id="business-blocked">{t('business.blockedTitle')}</h2>
                <p className="business-blocked-intro">{t('business.blockedIntro')}</p>
                <ul className="business-blocked">
                  {(dashboard.data?.etatsNonProduits ?? []).map((row) => (
                    <li key={row.key}>
                      <strong>{row.label}</strong>
                      <span>{row.needs}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}

          {/* ECR-0006 / ECR-0004 / ECR-0313 / ECR-0330 / ECR-0347 (2026-12-07). */}
          {/* 2026-12-20 (the client): the auto-entrepreneur's own management report, from its register and its calendar. */}
          {current === 'reports' && entreprise.publicKey === 'PUB-02' && <AeReport business={entreprise} can={can} onOpen={(key) => tabs.includes(key) && setTab(key)} />}
          {current === 'reports' && entreprise.publicKey !== 'PUB-02' && <ReportsSection business={entreprise} can={can} run={run} />}
          {/* R56-13: ECR-0016, ECR-0189, ECR-0322, ECR-0349. */}
          {current === 'reports' && entreprise.publicKey !== 'PUB-02' && can('finance.read') && <TrendsSection currency={entreprise.currency} />}
          {/* R57-1 (ECR-0026, ECR-0197): the profitability of each service of a liberal profession. */}
          {/* R60-46 (MES-0305, 0321): « Rentabilité » for the liberal profession and, at the user's request (23/12), the micro-enterprise. */}
          {current === 'reports' && ['PUB-01', 'PUB-05'].includes(entreprise.publicKey) && can('reports.read') && <ProfitabilitySection currency={entreprise.currency} can={can} run={run} />}
          {current === 'reports' && entreprise.publicKey !== 'PUB-02' && <ExportCenterSection business={entreprise} />}
          {/* test.txt C4 (2026-12-16): the official statements also from the reports, not only Comptabilité → États officiels. */}
          {current === 'reports' && can('ledger.read') && (
            <section aria-labelledby="reports-official">
              <h2 id="reports-official">{t('business.reportsOfficial')}</h2>
              <OfficialStatements business={entreprise} />
            </section>
          )}
          {/* ECR-0103 (2026-12-09): the financial debts and their coverage. The risks of the projects
              (ECR-0182) are in the project space since R42. */}
          {current === 'risks' && (
            <>
              {can('riskmap.read') && <RiskMapSection business={entreprise} can={can} run={run} />}
              <DebtSection business={entreprise} can={can} run={run} />
            </>
          )}
          {/* ECR-0051 (2026-12-07): the move to a larger structure (Auto-entrepreneurs, Micro-importation). */}
          {current === 'transition' && <TransitionSection business={entreprise} can={can} run={run} />}
          {current === 'documents' && <DocumentsSection business={entreprise} can={can} run={run} />}

          {current === 'company' && can('formalities.read') && <AeFormalitiesSection can={can} run={run} tabs={tabs} onOpen={setTab} />}
          {/* 2026-12-20 (the client: « l'identité de l'entreprise n'a rien à faire au niveau de l'espace auto-entrepreneur »):
              its registration, status and card are its file. */}
          {/* MI-02: the micro-importer is a person — its own file, no capital, no partners, no trade register asked. */}
          {current === 'company' && entreprise.publicKey === 'PUB-08' && <MicroImportHolder write={can('trade.write')} />}
          {current === 'company' && !['PUB-02', 'PUB-08'].includes(entreprise.publicKey) && <IdentitySection key={entreprise.version} business={entreprise} canWrite={can('org.update')} onSaved={business.reload} />}
          {current === 'company' && <ProAccountSection key={`pro-${entreprise.version}`} business={entreprise} canWrite={can('org.update')} onSaved={business.reload} />}
          {current === 'company' && business.data?.statuts?.length > 0 && <StatusHistory statuts={business.data.statuts} />}
          {current === 'company' && <LinkedAccountSection key={`linked-${entreprise.version}`} business={entreprise} isOwner={business.data?.role === 'owner'} onSaved={business.reload} />}
          {/* R44-07: the checklists of the « Référentiel Algérie 2026 », after the file they rely on. */}
          {current === 'company' && <ReferentielChecklistSection locked={!!entreprise.publicKey} canWrite={can('org.update')} taxHref={tabs.includes('accounting') && can('tax.read') ? `${spaceByKey(space).home}/${TAB_SLUGS.accounting}` : null} />}

          {/* P13-05, lot A: who works here, with which rights, and what was done. */}
          {current === 'team' && (
            <>
              {can('members.manage') && <MembersSection publicKey={entreprise.publicKey} />}
              {/* R23: the accounting firm, under a mandate (PRT-001, DRT-020). 2026-12-20 (the client): « sans habilitation
                  de comptable ni de cabinet » for the auto-entrepreneur. */}
              {entreprise.publicKey !== 'PUB-02' && <FirmsSection canManage={can('mandates.manage')} canAnswer={can('documents.write')} currency={entreprise.currency} />}
              {/* F2: the statutory auditor (CAC) — appointed for three financial years, read-only access. */}
              {entreprise.publicKey !== 'PUB-02' && <AuditAppointments canManage={can('mandates.manage')} />}
              {can('journal.read') && <JournalSection />}
              {can('members.manage') && <WebhooksSection />}
            </>
          )}
          {/* R45-D: the accounting schemes of the compartment's operations, under everything else of the tab. */}
          {entreprise.publicKey !== 'PUB-02' && <SchemaLinks tab={current} publicKey={entreprise.publicKey} />}
        </>
      )}
    </>
  );
}

// R42 (2026-12-09): /pro/projets (a bookmark, a former link) opens the project space on this organisation.
