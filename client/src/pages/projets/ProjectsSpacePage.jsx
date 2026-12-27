import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, CheckCircle2, FolderKanban, Plus, Printer } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey, useOrganisation } from '../../lib/organisation.js';
import { useAuth } from '../../auth/useAuth.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { CurrencySelect } from '../../components/fincludia/BusinessFields.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { Expense, FundingPlan, Milestone, NewExpense, NewMilestone, ProjectReport, Shares } from '../entreprise/Diaspora.jsx';
import ProjectGuests from '../entreprise/ProjectGuests.jsx';
import { ProjectFx } from '../entreprise/ProjectFx.jsx';
import { ProjectRisksSection } from '../entreprise/ProjectRisks.jsx';
import { invoicingError } from '../entreprise/Invoicing.jsx';
import { PROJECT_VIEWS, viewOfSlug } from './projectViews.js';
import { ProjectDossier, ProjectExportButton } from './ProjectDossier.jsx';
import { ProjectGuide } from './ProjectGuide.jsx';
import { ProjectMission } from './ProjectMission.jsx';
import '../entreprise/Business.css';

// R42 (2026-12-09, the client: « Pour la gestion de projet il faut qu'il y ait un espace dédié spécialement avec
// des fonctionnalités appropriées pour chaque public cible »). The project space: the six screens of the project
// management (ECR-0177 to ECR-0182), on the organisations of every space of the person. What a public's projects
// are — their types, their models of milestones, their functions (client and margin, gain and payback, funding,
// currencies, a project followed from abroad) — the server says (constants/finProjects.js).

const STATUSES = ['planned', 'active', 'done', 'cancelled'];
const iso = (date) => new Date(`${date}T00:00:00.000Z`).toISOString();

export default function ProjectsSpacePage() {
  const { t, i18n } = useTranslation();
  const { vue } = useParams();
  const view = viewOfSlug(vue ?? '') ?? PROJECT_VIEWS[0];
  const [params, setParams] = useSearchParams();
  const [organisationId, setOrganisationId] = useOrganisation();
  const [message, setMessage] = useState(null);

  const orgs = useApi('/fin/entreprise/organisations?toutes=1');
  const organisations = orgs.data?.organisations ?? [];
  const space = useApi(organisations.length > 0 ? `/fin/entreprise/projets?o=${organisationId ?? ''}` : null);
  const business = useApi(organisations.length > 0 ? `/fin/entreprise?o=${organisationId ?? ''}&s=projets` : null);
  const permissions = business.data?.permissions ?? [];
  const can = (action) => permissions.includes(action);
  const members = useApi(can('members.manage') ? `/fin/entreprise/membres?o=${organisationId ?? ''}` : null);

  const run = async (action, okKey) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      space.reload();
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: invoicingError(t, err) });
      return false;
    }
  };

  const head = <PageHeader icon={FolderKanban} title={t('projectsSpace.title')} subtitle={t('projectsSpace.intro')} maxWidth={1100} />;
  if (orgs.status === 'loading' && !orgs.data) return (<>{head}<LoadingState /></>);
  if (organisations.length === 0) {
    return (
      <>
        {head}
        <div className="business-page">
          <section className="business-solution-closed">
            <h2>{t('projectsSpace.noOrganisation.title')}</h2>
            <p>{t('projectsSpace.noOrganisation.text')}</p>
            {/* R60-68 (24/12): the spaces are closed to one another — no button into the pro space; the space switcher of the top bar is the way. */}
          </section>
        </div>
      </>
    );
  }

  const data = space.data;
  const frame = data?.cadre ?? { types: [], fonctions: [] };
  const org = data?.organisation;
  const has = (fn) => frame.fonctions.includes(fn);
  const projects = data?.projets ?? [];
  const asked = params.get('projet');
  const project = projects.find((p) => p.id === asked) ?? projects[0] ?? null;
  const choose = (id) => setParams(id ? { projet: id } : {}, { replace: true });
  const needsProject = ['dashboard', 'milestones', 'costs', 'dossier'].includes(view.key);

  return (
    <>
      {head}
      <div className="business-page">
        <section className="org-bar" aria-label={t('projectsSpace.organisation')}>
          <div className="org-bar-row">
            <Building2 size={18} aria-hidden="true" />
            <label htmlFor="project-org" className="org-bar-label">{fieldLabel(t('projectsSpace.organisation'))}</label>
            <select id="project-org" value={org?.id ?? organisationId ?? ''} onChange={(event) => { setOrganisationId(event.target.value); choose(null); }}>
              {organisations.map((o) => (
                <option key={o.id} value={o.id}>
                  {(o.tradeName || o.name) + (o.publicKey ? ` — ${t(`business.org.publics.${o.publicKey}`)}` : '')}
                </option>
              ))}
            </select>
          </div>
          {needsProject && projects.length > 0 && (
            <div className="org-bar-row">
              <FolderKanban size={18} aria-hidden="true" />
              <label htmlFor="project-pick" className="org-bar-label">{fieldLabel(t('projectsSpace.project'))}</label>
              <select id="project-pick" value={project?.id ?? ''} onChange={(event) => choose(event.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code ? `${p.code} · ${p.name}` : p.name}</option>
                ))}
              </select>
            </div>
          )}
        </section>

        <h2 className="business-current">
          <view.icon size={22} aria-hidden="true" /> {t(`projectsSpace.nav.${view.key}`)}
        </h2>
        {message && (
          <p className={message.kind === 'ok' ? 'form-status business-message' : 'form-error business-message'} role="status">{message.text}</p>
        )}

        {!data ? (
          space.status === 'error' ? <Notice variant="info">{t('projectsSpace.noAccess')}</Notice> : <LoadingState />
        ) : view.key === 'portfolio' ? (
          <Portfolio projects={projects} can={can} organisationId={org?.id ?? organisationId} />
        ) : view.key === 'create' ? (
          can('project.manage') ? <NewProject frame={frame} org={org} has={has} run={run} /> : <Notice variant="info">{t('projectsSpace.createForbidden')}</Notice>
        ) : view.key === 'risks' ? (
          <ProjectRisksSection can={can} run={run} />
        ) : view.key === 'guide' ? (
          <ProjectGuide publicKey={org?.publicKey ?? null} />
        ) : !project ? (
          <p className="business-empty">
            {t('projectsSpace.noProject')} {can('project.manage') && <Link to="/projets/nouveau">{t('projectsSpace.nav.create')}</Link>}
          </p>
        ) : view.key === 'dashboard' ? (
          <Dashboard project={project} org={org} has={has} run={run} members={(members.data?.membres ?? []).filter((m) => m.status === 'active')} lang={i18n.language} />
        ) : view.key === 'dossier' ? (
          <ProjectDossier project={project} frame={frame} run={run} publicKey={org?.publicKey ?? null} />
        ) : view.key === 'milestones' ? (
          <Milestones project={project} run={run} validation={['PUB-03', 'PUB-04'].includes(org?.publicKey)} />
        ) : (
          <Costs project={project} has={has} run={run} />
        )}
      </div>
    </>
  );
}

const access = (project) => ({ manage: project.acces === 'manage', contribute: project.acces === 'manage' || project.acces === 'contribute' });
const typeLabel = (t, project) => t(`projectsSpace.types.${project.kind ?? project.nature ?? 'autre'}`);

// ECR-0177, GP-F07, SOC-F008 (2026-12-23): the steering view of the projects — a card per project (progress, milestones,
// budget, alerts, indicators, each one a link to its screen), or the table. The server lists only what the person may read
// and computes every figure; this screen filters and sorts. The filters live in the address and in the session, and the
// position in the page is kept: coming back finds the view as it was left.
const FILTER_KEYS = ['statut', 'type', 'q', 'alerte', 'retard', 'tri', 'vue'];
const FILTERS_STORE = 'fincludia.projets.filtres';
const SCROLL_STORE = 'fincludia.projets.position';
const SORTS = ['echeance', 'nom', 'avancement', 'alertes'];
const fold = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function usePortfolioFilters() {
  const [params, setParams] = useSearchParams();
  // Arriving without filters in the address (from the menu): the last ones of the session come back.
  useEffect(() => {
    if (FILTER_KEYS.some((key) => params.has(key))) return;
    try {
      const kept = JSON.parse(sessionStorage.getItem(FILTERS_STORE) ?? 'null');
      if (kept && Object.keys(kept).length > 0) setParams(kept, { replace: true });
    } catch {
      /* nothing kept */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const value = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? '']));
  const set = (patch) => {
    const next = Object.fromEntries(Object.entries({ ...value, ...patch }).filter(([, v]) => v !== '' && v !== null && v !== undefined));
    sessionStorage.setItem(FILTERS_STORE, JSON.stringify(next));
    setParams(next, { replace: true });
  };
  return [value, set];
}

function Portfolio({ projects, can, organisationId }) {
  const { t, i18n } = useTranslation();
  const steering = useApi(`/fin/entreprise/projets/pilotage?o=${organisationId ?? ''}`);
  const [f, setF] = usePortfolioFilters();
  const status = f.statut || 'live';
  const sort = SORTS.includes(f.tri) ? f.tri : 'echeance';
  const cards = steering.data?.projets ?? [];
  // The position in the page: kept on leaving, given back once the cards are there.
  useEffect(() => {
    const keep = () => sessionStorage.setItem(SCROLL_STORE, String(window.scrollY));
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, []);
  useEffect(() => {
    if (!steering.data) return;
    const y = Number(sessionStorage.getItem(SCROLL_STORE));
    if (y > 0) window.scrollTo(0, y);
  }, [steering.data]);
  const money = (value, currency) => (value === null || value === undefined ? t('projectsSpace.steering.notCalculated') : formatAmount(i18n.language, value, currency));
  const pct = (value) => (value === null || value === undefined ? t('projectsSpace.steering.notCalculated') : `${Math.round(value * 100)} %`);
  const types = [...new Set(cards.map((c) => c.type).filter(Boolean))];
  const query = fold(f.q);
  const shown = cards
    .filter((c) => (status === 'live' ? ['planned', 'active'].includes(c.statut) : status === 'all' || c.statut === status))
    .filter((c) => !f.type || c.type === f.type)
    .filter((c) => !query || fold(`${c.code ?? ''} ${c.nom} ${c.responsable ?? ''}`).includes(query))
    .filter((c) => !f.alerte || c.alertes.actives > 0)
    .filter((c) => !f.retard || c.jalons.enRetard > 0)
    .sort((a, b) => {
      if (sort === 'nom') return a.nom.localeCompare(b.nom, i18n.language);
      if (sort === 'avancement') return (b.avancement ?? -1) - (a.avancement ?? -1);
      if (sort === 'alertes') return b.alertes.actives - a.alertes.actives || b.alertes.hautes - a.alertes.hautes;
      return (a.echeance ? new Date(a.echeance).getTime() : Infinity) - (b.echeance ? new Date(b.echeance).getTime() : Infinity);
    });
  const legacy = new Map(projects.map((p) => [p.id, p]));
  const filtered = Boolean(f.type || f.q || f.alerte || f.retard || (f.statut && f.statut !== 'live'));
  const to = (slug, id) => `/projets/${slug}?projet=${id}`;
  return (
    <section data-steering>
      <div className="portfolio-filters">
        <label className="portfolio-field">
          {fieldLabel(t('projectsSpace.filter'))}
          <select value={status} onChange={(e) => setF({ statut: e.target.value === 'live' ? '' : e.target.value })}>
            {['live', ...STATUSES, 'all'].map((s) => (
              <option key={s} value={s}>{s === 'live' ? t('projectsSpace.live') : s === 'all' ? t('projectsSpace.all') : t(`business.dia.statuses.${s}`)}</option>
            ))}
          </select>
        </label>
        {types.length > 1 && (
          <label className="portfolio-field">
            {fieldLabel(t('projectsSpace.fields.kind'))}
            <select value={f.type} onChange={(e) => setF({ type: e.target.value })}>
              <option value="">{t('projectsSpace.all')}</option>
              {types.map((type) => <option key={type} value={type}>{t(`projectsSpace.types.${type}`)}</option>)}
            </select>
          </label>
        )}
        <label className="portfolio-field">
          {fieldLabel(t('projectsSpace.steering.search'))}
          <input type="search" value={f.q} onChange={(e) => setF({ q: e.target.value })} />
        </label>
        <div className="portfolio-checks">
        <label className="portfolio-check">
          <input type="checkbox" checked={Boolean(f.alerte)} onChange={(e) => setF({ alerte: e.target.checked ? '1' : '' })} /> {t('projectsSpace.steering.withAlerts')}
        </label>
        <label className="portfolio-check">
          <input type="checkbox" checked={Boolean(f.retard)} onChange={(e) => setF({ retard: e.target.checked ? '1' : '' })} /> {t('projectsSpace.steering.withLate')}
        </label>
        </div>
        <label className="portfolio-field">
          {fieldLabel(t('projectsSpace.steering.sort'))}
          <select value={sort} onChange={(e) => setF({ tri: e.target.value === 'echeance' ? '' : e.target.value })}>
            {SORTS.map((key) => <option key={key} value={key}>{t(`projectsSpace.steering.sorts.${key}`)}</option>)}
          </select>
        </label>
        <label className="portfolio-field">
          {fieldLabel(t('projectsSpace.steering.view'))}
          <select value={f.vue === 'tableau' ? 'tableau' : 'cartes'} onChange={(e) => setF({ vue: e.target.value === 'cartes' ? '' : e.target.value })}>
            <option value="cartes">{t('projectsSpace.steering.cards')}</option>
            <option value="tableau">{t('projectsSpace.steering.table')}</option>
          </select>
        </label>
        {can('project.manage') && (
          <Button to="/projets/nouveau"><Plus size={16} aria-hidden="true" /> {t('projectsSpace.nav.create')}</Button>
        )}
      </div>
      {!steering.data ? (
        steering.status === 'error' ? <Notice variant="info">{t('projectsSpace.noAccess')}</Notice> : <LoadingState />
      ) : shown.length === 0 ? (
        <div className="business-empty" data-steering-empty={cards.length === 0 ? 'none' : 'filter'}>
          <p>{cards.length === 0 ? t('projectsSpace.emptyPortfolio') : t('projectsSpace.emptyFilter')}</p>
          {cards.length === 0 && can('project.manage') && <Link to="/projets/nouveau">{t('projectsSpace.nav.create')}</Link>}
          {cards.length > 0 && filtered && <Button type="button" variant="ghost" onClick={() => setF({ statut: '', type: '', q: '', alerte: '', retard: '' })}>{t('projectsSpace.steering.reset')}</Button>}
        </div>
      ) : f.vue === 'tableau' ? (
        <div className="table-scroll">
          <table className="inv-table">
            <thead>
              <tr>
                <th scope="col">{t('projectsSpace.fields.name')}</th>
                <th scope="col">{t('projectsSpace.fields.kind')}</th>
                <th scope="col">{t('projectsSpace.fields.budget')}</th>
                <th scope="col">{t('projectsSpace.figures.actualCost')}</th>
                <th scope="col">{t('projectsSpace.figures.progress')}</th>
                <th scope="col">{t('projectsSpace.figures.cpi')}</th>
                <th scope="col">{t('projectsSpace.late')}</th>
                <th scope="col">{t('projectsSpace.steering.alerts')}</th>
                <th scope="col">{t('business.trade.status')}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    <Link to={to('tableau-de-bord', c.id)}>{c.code ? `${c.code} · ${c.nom}` : c.nom}</Link>
                    {legacy.get(c.id)?.clientName && <span className="inv-muted"> · {legacy.get(c.id).clientName}</span>}
                  </th>
                  <td>{c.type ? t(`projectsSpace.types.${c.type}`) : '—'}</td>
                  <td>{money(c.budget.reference, c.devise)} {c.budget.approuve && <CheckCircle2 size={14} aria-label={t('projectsSpace.approved')} />}</td>
                  <td><Link to={to('couts', c.id)}>{money(c.budget.realise, c.devise)}</Link></td>
                  <td>{pct(c.avancement)}</td>
                  <td>{c.indicateurs.cpi ?? t('projectsSpace.steering.notCalculated')}</td>
                  <td><Link to={to('jalons', c.id)}>{c.jalons.enRetard}</Link></td>
                  <td>{c.alertes.actives}</td>
                  <td>{t(`business.dia.statuses.${c.statut}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <ul className={shown.length === 1 ? 'project-cards project-cards-single' : 'project-cards'}>
          {shown.map((c) => (
            <li key={c.id} className="project-card" data-project-card={c.id}>
              <h3>
                <Link to={to('tableau-de-bord', c.id)}>{c.code ? `${c.code} · ${c.nom}` : c.nom}</Link>
              </h3>
              <p className="inv-muted">
                {c.type ? t(`projectsSpace.types.${c.type}`) : '—'} · {c.jalon ? `${c.jalon} — ` : ''}{t(`business.dia.statuses.${c.statut}`)}
                {c.echeance && ` · ${t('projectsSpace.steering.due', { date: formatDate(i18n.language, c.echeance) })}`}
              </p>
              <div className="project-card-figures">
              <Link to={to('tableau-de-bord', c.id)} className="project-card-figure">
                <span>{t('projectsSpace.figures.progress')}</span>
                <strong>{pct(c.avancement)}</strong>
                {c.avancement !== null && <progress max="100" value={Math.round(c.avancement * 100)} aria-label={t('projectsSpace.figures.progress')} />}
              </Link>
              <Link to={to('jalons', c.id)} className="project-card-figure">
                <span>{t('projectsSpace.steering.milestones')}</span>
                {/* SOC-F009: no milestone is « sans objet », not « 0 sur 0 ». */}
                <strong data-empty-state={c.jalons.total === 0 ? 'none' : undefined}>{c.jalons.total === 0 ? t('projectsSpace.steering.noMilestone') : t('projectsSpace.steering.milestonesCount', { done: c.jalons.acceptes, total: c.jalons.total })}</strong>
                {c.jalons.enRetard > 0 && <span className="business-document-warning">{t('projectsSpace.steering.lateCount', { count: c.jalons.enRetard })}</span>}
                {c.jalons.prochain && <span className="inv-muted">{t('projectsSpace.steering.next', { label: c.jalons.prochain.libelle, date: formatDate(i18n.language, c.jalons.prochain.echeance) })}</span>}
              </Link>
              <Link to={to('couts', c.id)} className="project-card-figure">
                <span>{t('projectsSpace.fields.budget')}</span>
                {/* SOC-F009: a budget not entered is a missing datum; a spending of 0 against a budget is a confirmed 0. */}
                {!c.budget.reference ? (
                  <strong data-empty-state="missing">{t('projectsSpace.steering.noBudget')}</strong>
                ) : (
                  <>
                    <strong>{money(c.budget.realise, c.devise)} / {money(c.budget.reference, c.devise)}</strong>
                    <span className="inv-muted">{c.budget.approuve ? t('projectsSpace.approved') : t('projectsSpace.notApproved')} · {pct(c.budget.part)}</span>
                  </>
                )}
              </Link>
              <Link to={to('tableau-de-bord', c.id)} className="project-card-figure" data-alerts={c.alertes.actives}>
                <span>{t('projectsSpace.steering.alerts')}</span>
                <strong>{c.alertes.actives}</strong>
                {c.alertes.hautes > 0 && <span className="business-document-warning">{t('projectsSpace.steering.highCount', { count: c.alertes.hautes })}</span>}
              </Link>
              <Link to={to('tableau-de-bord', c.id)} className="project-card-figure">
                <span>{t('projectsSpace.steering.indicators')}</span>
                {c.indicateurs.cpi === null && c.indicateurs.spi === null ? (
                  <strong data-empty-state="missing">{t('projectsSpace.steering.notCalculated')}</strong>
                ) : (
                  <strong>{t('projectsSpace.steering.cpiSpi', { cpi: c.indicateurs.cpi ?? t('projectsSpace.steering.notCalculated'), spi: c.indicateurs.spi ?? t('projectsSpace.steering.notCalculated') })}</strong>
                )}
                {c.indicateurs.cpi === null && c.indicateurs.spi === null && <span className="inv-muted">{t('projectsSpace.steering.indicatorsMissing')}</span>}
              </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ECR-0178: a project and its reference budget, from the model of its type.
export function NewProject({ frame, org, has, run }) {
  const { t, i18n } = useTranslation();
  const first = frame.types[0]?.key ?? 'autre';
  // GP-F01, SOC-F001 (2026-12-23): the profile is taken over — the organisation's currency and types, the connected
  // member as the manager, today as T0 — and the project is previewed before it is created.
  const { user } = useAuth();
  const today = new Date().toISOString().slice(0, 10);
  const empty = { name: '', kind: first, code: '', budget: '', currency: org?.currency ?? 'DZD', startAt: today, targetAt: '', clientName: '', expectedRevenue: '', annualGain: '', fundsConfirmed: '', location: '', managerName: (user?.name ?? '').slice(0, 160), note: '', model: true };
  const [form, setForm] = useState(empty);
  const [previewing, setPreviewing] = useState(false);
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const type = frame.types.find((k) => k.key === form.kind) ?? { jalons: [], client: false, investissement: false };
  const currency = (has('fx') ? form.currency : org?.currency) || 'DZD';
  const showClient = has('client') && type.client;
  const showGain = has('gain') && type.investissement;

  // The model's milestones, their due dates spread between the start and the end when both are given.
  const milestones = () => {
    const steps = type.jalons;
    const start = form.startAt ? new Date(form.startAt).getTime() : null;
    const end = form.targetAt ? new Date(form.targetAt).getTime() : null;
    let done = 0;
    return steps.map((m) => {
      done += m.weight;
      const due = start !== null && end !== null && end >= start ? new Date(start + ((end - start) * done) / 100).toISOString().slice(0, 10) : null;
      return { label: t(`projectsSpace.templates.${form.kind}.${m.step}`), weight: m.weight, ...(due ? { dueAt: iso(due) } : {}) };
    });
  };

  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!previewing) {
          setPreviewing(true);
          return;
        }
        const amount = (value) => toMinorUnits(value, currency, { allowZero: true });
        const body = {
          name: form.name.trim(),
          kind: form.kind,
          budget: amount(form.budget),
          currency,
          ...(form.code.trim() ? { code: form.code.trim() } : {}),
          ...(form.startAt ? { startAt: iso(form.startAt) } : {}),
          ...(form.targetAt ? { targetAt: iso(form.targetAt) } : {}),
          ...(showClient && form.clientName.trim() ? { clientName: form.clientName.trim() } : {}),
          ...(showClient && form.expectedRevenue ? { expectedRevenue: amount(form.expectedRevenue) } : {}),
          ...(showGain && form.annualGain ? { annualGain: amount(form.annualGain) } : {}),
          ...(has('funding') && form.fundsConfirmed ? { fundsConfirmed: amount(form.fundsConfirmed) } : {}),
          ...(has('remote') && form.location.trim() ? { location: form.location.trim() } : {}),
          ...(form.managerName.trim() ? { managerName: form.managerName.trim() } : {}),
          ...(form.note.trim() ? { note: form.note.trim() } : {}),
          ...(form.model && type.jalons.length > 0 ? { milestones: milestones() } : {}),
        };
        if (await run(() => api.post('/fin/entreprise/projets', body, { idempotencyKey: key }), 'business.dia.projectCreated')) {
          setKey(newIdempotencyKey());
          setForm(empty);
          setPreviewing(false);
        }
      }}
    >
      <p className="business-blocked-intro">{t('projectsSpace.createIntro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.fields.name'))}
          <input id="project-name" value={form.name} onChange={set('name')} maxLength={160} required />
        </label>
        <label>
          {fieldLabel(t('projectsSpace.fields.kind'))}
          <select id="project-kind" value={form.kind} onChange={set('kind')}>
            {frame.types.map((k) => (
              <option key={k.key} value={k.key}>{t(`projectsSpace.types.${k.key}`)}</option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(`${t('projectsSpace.fields.code')} (${t('business.prod.optional')})`)}
          <input value={form.code} onChange={set('code')} maxLength={40} />
        </label>
      </div>
      <div className="business-form-row">
        {has('fx') && (
          <label>
            {fieldLabel(t('business.trade.currency'))}
            <CurrencySelect value={form.currency} onChange={(v) => setForm((p) => ({ ...p, currency: v }))} />
          </label>
        )}
        <AmountField id="project-budget" label={t('projectsSpace.fields.budget')} currency={currency} value={form.budget} onChange={(v) => setForm((p) => ({ ...p, budget: v }))} required />
        <label>
          {fieldLabel(t('projectsSpace.fields.startAt'))}
          <DateInput value={form.startAt} onChange={set('startAt')} />
        </label>
        <label>
          {fieldLabel(t('projectsSpace.fields.targetAt'))}
          <DateInput value={form.targetAt} onChange={set('targetAt')} />
        </label>
      </div>
      {(showClient || showGain || has('funding')) && (
        <div className="business-form-row">
          {showClient && (
            <label>
              {fieldLabel(t('projectsSpace.fields.clientName'))}
              <input value={form.clientName} onChange={set('clientName')} maxLength={160} />
            </label>
          )}
          {showClient && <AmountField id="project-revenue" label={t('projectsSpace.fields.expectedRevenue')} currency={currency} value={form.expectedRevenue} onChange={(v) => setForm((p) => ({ ...p, expectedRevenue: v }))} />}
          {showGain && <AmountField id="project-gain" label={t('projectsSpace.fields.annualGain')} currency={currency} value={form.annualGain} onChange={(v) => setForm((p) => ({ ...p, annualGain: v }))} />}
          {has('funding') && <AmountField id="project-funds" label={t('projectsSpace.fields.fundsConfirmed')} currency={currency} value={form.fundsConfirmed} onChange={(v) => setForm((p) => ({ ...p, fundsConfirmed: v }))} />}
        </div>
      )}
      <div className="business-form-row">
        {has('remote') && (
          <label>
            {fieldLabel(t('business.dia.location'))}
            <input value={form.location} onChange={set('location')} maxLength={160} placeholder={t('business.dia.locationHint')} />
          </label>
        )}
        <label>
          {fieldLabel(t(has('remote') ? 'projectsSpace.fields.managerOnSite' : 'projectsSpace.fields.manager'))}
          <input value={form.managerName} onChange={set('managerName')} maxLength={160} />
        </label>
        <label>
          {fieldLabel(`${t('projectsSpace.fields.note')} (${t('business.prod.optional')})`)}
          <input value={form.note} onChange={set('note')} maxLength={300} />
        </label>
      </div>
      {type.jalons.length > 0 && (
        // Remark of 27/12: the title and its switch on one line, the milestones as numbered rows with their weight.
        <fieldset className="project-model project-model-new" data-model-on={form.model ? 'yes' : 'no'}>
          <legend className="sr-only">{t('projectsSpace.model')}</legend>
          <div className="project-model-head">
            <span className="project-model-title" aria-hidden="true">{t('projectsSpace.model')}</span>
            <label className="project-model-toggle">
              <input type="checkbox" checked={form.model} onChange={(e) => setForm((p) => ({ ...p, model: e.target.checked }))} /> {t('projectsSpace.useModel')}
            </label>
          </div>
          <ol className="project-model-steps">
            {type.jalons.map((m, i) => (
              <li key={m.step}>
                <span className="project-model-step-n" aria-hidden="true">{i + 1}</span>
                <span className="project-model-step-name">{t(`projectsSpace.templates.${form.kind}.${m.step}`)}</span>
                <span className="project-model-step-weight">{t('business.dia.weight', { n: m.weight })}</span>
              </li>
            ))}
          </ol>
        </fieldset>
      )}
      {previewing && (
        <div className="project-model" id="project-create-preview" aria-live="polite">
          <h4 className="pilot-subtitle">{t('projectsSpace.createPreview.title')}</h4>
          <ul className="trade-pieces">
            <li>{t('projectsSpace.fields.name')} : {form.name || '—'}</li>
            <li>{t('projectsSpace.fields.kind')} : {t(`projectsSpace.types.${form.kind}`)}</li>
            <li>{t('projectsSpace.createPreview.t0')} : {form.startAt ? formatDate(i18n.language, form.startAt) : t('projectsSpace.createPreview.noT0')}{form.targetAt ? ` → ${formatDate(i18n.language, form.targetAt)}` : ''}</li>
            <li>{t('projectsSpace.fields.budget')} : {form.budget || '0'} {currency}</li>
            <li>{t('projectsSpace.createPreview.milestones', { count: form.model ? type.jalons.length : 0 })}</li>
            <li>{t('projectsSpace.createPreview.model', { model: frame.modeleParDefaut })}</li>
          </ul>
          <p className="inv-muted">{t('projectsSpace.createPreview.next')}</p>
        </div>
      )}
      <div className="business-form-row">
        <Button type="submit">
          <Plus size={16} aria-hidden="true" /> {previewing ? t('projectsSpace.createButton') : t('projectsSpace.createPreview.show')}
        </Button>
        {previewing && (
          <Button type="button" variant="secondary" onClick={() => setPreviewing(false)}>
            {t('projectsSpace.createPreview.edit')}
          </Button>
        )}
      </div>
    </form>
  );
}

// ECR-0179: the dashboard of a project — its reference budget, its earned value, its indices; and, by public,
// its margin, its payback, what remains to finance, its currencies, its shares.
function Dashboard({ project, org, has, run, members, lang }) {
  const { t } = useTranslation();
  const [printing, setPrinting] = useState(false);
  const view = project.calcul;
  const { manage, contribute } = access(project);
  const base = `/fin/entreprise/projets/${project.id}`;
  const money = (value) => formatAmount(lang, value, project.currency);
  return (
    <section>
      <div className="business-document-head">
        <span className="inv-badge">{typeLabel(t, project)}</span>
        <strong>{project.name}</strong>
        {project.clientName && <span className="inv-muted">· {project.clientName}</span>}
        {project.location && <span className="inv-muted">· {project.location}</span>}
        {project.managerName && <span className="inv-muted">· {project.managerName}</span>}
      </div>
      <p className="inv-muted inv-note">
        {t('projectsSpace.budgetLine', { budget: money(project.budget) })}
        {project.startAt ? ` · ${t('projectsSpace.fromDate', { date: formatDate(lang, project.startAt) })}` : ''}
        {project.targetAt ? ` · ${t('business.dia.targetLine', { date: formatDate(lang, project.targetAt) })}` : ''}
      </p>
      {view.budgetApprouve ? (
        <Notice variant="info">{t('projectsSpace.approvedOn', { date: formatDate(lang, project.budgetApprovedAt) })}</Notice>
      ) : (
        <Notice variant="info">
          {t('projectsSpace.notApproved')}{' '}
          {manage && (
            <Button type="button" variant="secondary" onClick={() => run(() => api.post(`${base}/budget/approuver`, undefined, { ifMatch: project.version, idempotencyKey: newIdempotencyKey() }), 'projectsSpace.approvedOk')}>
              <CheckCircle2 size={16} aria-hidden="true" /> {t('projectsSpace.approve')}
            </Button>
          )}
        </Notice>
      )}

      <h3 className="pilot-subtitle">{t('projectsSpace.evTitle')}</h3>
      <div className="fin-figure-grid trade-figures">
        <FigureCard label={t('projectsSpace.figures.earnedValue')} answer={view.valeurAcquise} />
        <FigureCard label={t('projectsSpace.figures.plannedValue')} answer={view.valeurPlanifiee} />
        <FigureCard label={t('projectsSpace.figures.actualCost')} answer={view.realise} />
        <FigureCard label={t('projectsSpace.figures.cpi')} answer={view.cpi} />
        <FigureCard label={t('projectsSpace.figures.spi')} answer={view.spi} />
        <FigureCard label={t('projectsSpace.figures.eac')} answer={view.eac} />
        <FigureCard label={t('projectsSpace.figures.progress')} answer={view.avancement} />
        <FigureCard label={t('business.dia.remaining')} answer={view.reste} />
        <FigureCard label={t('projectsSpace.figures.milestonesOnTime')} answer={view.jalonsATemps} />
        <FigureCard label={t('projectsSpace.figures.executionDelay')} answer={view.indiceRetard} />
      </div>

      {(has('client') || has('gain') || has('funding')) && (
        <>
          <h3 className="pilot-subtitle">{t('projectsSpace.publicTitle')}</h3>
          <div className="fin-figure-grid trade-figures">
            {has('client') && project.expectedRevenue !== null && project.expectedRevenue !== undefined && (
              <>
                <FigureCard label={t('projectsSpace.figures.plannedMargin')} answer={view.margePrevue} />
                <FigureCard label={t('projectsSpace.figures.margin')} answer={view.marge} />
              </>
            )}
            {has('gain') && project.annualGain ? <FigureCard label={t('projectsSpace.figures.payback')} answer={view.retour} /> : null}
            {has('funding') && <FigureCard label={t('business.dia.toFinance')} answer={view.aFinancer} />}
          </div>
        </>
      )}

      <div className="inv-actions">
        <Button type="button" variant="ghost" onClick={() => setPrinting(true)}>
          <Printer size={16} aria-hidden="true" /> {t('business.dia.report')}
        </Button>
        <ProjectExportButton project={project} />
        {manage && (
          <label className="pilot-inline">
            {fieldLabel(t('business.trade.status'))}
            <select value={project.status} onChange={(e) => run(() => api.put(base, { status: e.target.value }, { ifMatch: project.version }), 'business.dia.updated')}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>{t(`business.dia.statuses.${s}`)}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {['done', 'cancelled'].includes(project.status) && (
        <Notice variant="info">
          <span id="project-closed-note">{t('projectsSpace.closedNote')}</span>
        </Notice>
      )}
      {printing && <ProjectReport project={project} business={org ?? {}} onDone={() => setPrinting(false)} />}
      <ProjectLinks links={project.rattachements} money={money} lang={lang} />
      {/* test.txt D2 (2026-12-20): the financing plan — sources, gap, mix, calendar. */}
      {has('client') && <ProjectMission project={project} base={base} manage={manage} run={run} />}
      {has('funding') && <FundingPlan project={project} base={base} manage={manage} run={run} />}
      {has('fx') && <ProjectFx project={project} base={base} contribute={contribute} run={run} />}
      {manage && <Shares project={project} members={members} base={base} run={run} />}
      {manage && <ProjectGuests base={base} />}
    </section>
  );
}

// test.txt B5: the purchase orders and validated entries that name the project, beside its costs, never added to them.
function ProjectLinks({ links, money, lang }) {
  const { t } = useTranslation();
  if (!links) return null;
  const empty = links.commandes.length === 0 && links.ecritures.length === 0;
  return (
    <section className="project-links" aria-labelledby="project-links-title" id="project-links">
      <h3 id="project-links-title" className="pilot-subtitle">
        {t('projectsSpace.links.title')}
      </h3>
      <p className="inv-muted">{t('projectsSpace.links.intro')}</p>
      {empty ? (
        <p className="business-empty">{t('projectsSpace.links.none')}</p>
      ) : (
        <>
          {links.commandes.length > 0 && (
            <>
              <h4>{t('projectsSpace.links.orders')}</h4>
              <p>{t('projectsSpace.links.openOrders', { amount: money(links.commandesOuvertes) })}</p>
              <ul className="dossier-rows">
                {links.commandes.map((o) => (
                  <li key={o.id} data-order={o.numero}>
                    {o.numero} · {formatDate(lang, o.commandeLe)} · {t(`business.pur.statuses.${o.statut}`)} · {money(o.total)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {links.ecritures.length > 0 && (
            <>
              <h4>{t('projectsSpace.links.entries')}</h4>
              <p>
                {t('projectsSpace.links.charges', { amount: money(links.chargesComptables) })} · {t('projectsSpace.links.products', { amount: money(links.produitsComptables) })}
              </p>
              <ul className="dossier-rows">
                {links.ecritures.map((e) => (
                  <li key={e.id} data-entry={e.numero}>
                    {e.journal} {e.numero} · {formatDate(lang, e.date)} · {e.libelle}
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}

// ECR-0180: milestones, deliverables and their validation — the only progress that counts.
function Milestones({ project, run, validation = false }) {
  const { t } = useTranslation();
  const { manage, contribute } = access(project);
  // GP-T08: the hypotheses of the validation workshop a milestone can rest on.
  const board = useApi(validation ? '/fin/entreprise/validation' : null);
  const hypotheses = board.data?.hypotheses ?? [];
  const base = `/fin/entreprise/projets/${project.id}`;
  const step = (path, body, okKey) => run(() => api.post(path, body, { idempotencyKey: newIdempotencyKey() }), okKey);
  return (
    <section>
      <p className="business-blocked-intro">{t('projectsSpace.milestonesIntro')}</p>
      {project.milestones.length === 0 ? (
        <p className="business-empty">{t('business.dia.noMilestone')}</p>
      ) : (
        <ul className="trade-pieces">
          {project.milestones.map((m) => (
            <Milestone key={m.id} m={m} manage={manage} contribute={contribute} onStep={(name, body, okKey) => step(`${base}/jalons/${m.id}/${name}`, body, okKey)} />
          ))}
        </ul>
      )}
      {manage && <NewMilestone base={base} run={run} hypotheses={hypotheses} />}
    </section>
  );
}

// ECR-0181: costs committed, invoiced, incurred, paid — four states kept apart.
function Costs({ project, has, run }) {
  const { t, i18n } = useTranslation();
  const { manage, contribute } = access(project);
  const view = project.calcul;
  const base = `/fin/entreprise/projets/${project.id}`;
  const money = (value) => (value === null ? t('fincludia.notComputed') : formatAmount(i18n.language, value, project.currency));
  const step = (path, body, okKey) => run(() => api.post(path, body, { idempotencyKey: newIdempotencyKey() }), okKey);
  return (
    <section>
      <p className="business-blocked-intro">{t('projectsSpace.costsIntro')}</p>
      <div className="fin-figure-grid trade-figures">
        <FigureCard label={t('projectsSpace.figures.remainingCommitted')} answer={view.resteEngage} />
        <FigureCard label={t('projectsSpace.figures.actualCost')} answer={view.realise} />
        <FigureCard label={t('projectsSpace.figures.available')} answer={view.disponibleAEngager} />
        <FigureCard label={t('projectsSpace.figures.budgetVariation')} answer={view.variationBudget} />
      </div>
      <p className="inv-muted inv-note">
        {t('projectsSpace.fourStates', { committed: money(view.engage), invoiced: money(view.facture), incurred: money(view.realise.resultat), paid: money(view.paye) })}
        {view.aJustifier > 0 && ` · ${t('business.dia.toJustifyCount', { n: view.aJustifier })}`}
        {view.enAttente > 0 && ` · ${t('business.dia.waitingCount', { n: view.enAttente })}`}
      </p>
      {project.expenses.length === 0 ? (
        <p className="business-empty">{t('business.dia.noExpense')}</p>
      ) : (
        <ul className="trade-pieces">
          {project.expenses.map((e) => (
            <Expense key={e.id} e={e} project={project} manage={manage} contribute={contribute} onStep={(name, body, okKey) => step(`${base}/depenses/${e.id}/${name}`, body, okKey)} />
          ))}
        </ul>
      )}
      {contribute && project.status !== 'cancelled' && <NewExpense project={project} base={base} run={run} fx={has('fx')} stages />}
      <FinalCost project={project} manage={manage} run={run} />
    </section>
  );
}

/**
 * test.txt B5 (référentiel de gestion de projet, partie 07): « coût final estimé = réalisé + engagé restant + reste
 * à faire non engagé ; écart = coût final − budget de référence » (GP-T06), and the analytic key — a cost centre of
 * the organisation — that ties its invoices and their payments to the project.
 */
function FinalCost({ project, manage, run }) {
  const { t, i18n } = useTranslation();
  const view = project.calcul;
  const centres = useApi(manage ? '/fin/entreprise/analytique' : null);
  const [rest, setRest] = useState(project.remainingToDo === null || project.remainingToDo === undefined ? '' : fromMinorUnits(project.remainingToDo, project.currency));
  const [centre, setCentre] = useState(project.costCenterId ?? '');
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, project.currency));
  const a = view.analytique;
  const list = centres.data?.centres ?? [];
  const save = () => {
    const minor = rest === '' ? null : toMinorUnits(rest, project.currency, { allowZero: true });
    run(() => api.put(`/fin/entreprise/projets/${project.id}`, { remainingToDo: minor, ...(list.length > 0 || project.costCenterId ? { costCenterId: centre || null } : {}) }, { ifMatch: project.version }), 'business.dia.updated');
  };
  return (
    <section className="project-final-cost" aria-labelledby="project-final-cost">
      <h3 id="project-final-cost" className="pilot-subtitle">
        {t('projectsSpace.finalCost.title')}
      </h3>
      <p className="inv-muted">{t('projectsSpace.finalCost.intro')}</p>
      <div className="fin-figure-grid trade-figures">
        <FigureCard label={t('projectsSpace.finalCost.figure')} answer={view.coutFinal} />
        <FigureCard label={t('projectsSpace.finalCost.variance')} answer={view.ecartBudget.taux} />
        <FigureCard label={t('projectsSpace.figures.marginAtCompletion')} answer={view.margeATerminaison} />
      </div>
      {view.ecartBudget.montant !== null && <p id="project-final-variance">{t('projectsSpace.finalCost.varianceLine', { amount: money(view.ecartBudget.montant), budget: money(project.budget) })}</p>}
      {manage && (
        <div className="business-form-row">
          <AmountField id="project-remaining" label={t('projectsSpace.finalCost.remaining')} currency={project.currency} value={rest} onChange={setRest} hint={t('projectsSpace.finalCost.remainingHint')} />
          {(list.length > 0 || project.costCenterId) && (
            <label>
              {fieldLabel(t('projectsSpace.finalCost.key'))}
              <select id="project-cost-centre" value={centre} onChange={(e) => setCentre(e.target.value)}>
                <option value="">{t('projectsSpace.finalCost.noKey')}</option>
                {list.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code ? `${c.code} · ${c.nom}` : c.nom}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button type="button" variant="secondary" onClick={save}>
            {t('projectsSpace.finalCost.save')}
          </Button>
        </div>
      )}
      {a ? (
        <div id="project-analytic">
          <p>{t('projectsSpace.finalCost.keyLine', { centre: a.centre?.nom ?? '' })}</p>
          <ul className="inv-line-list">
            <li>
              <span>{t('projectsSpace.finalCost.sales')}</span>
              <span>{money(a.ventesHT)}</span>
            </li>
            <li>
              <span>{t('projectsSpace.finalCost.purchases')}</span>
              <span>{money(a.achatsHT)}</span>
            </li>
            <li>
              <span>{t('projectsSpace.finalCost.received')}</span>
              <span>{money(a.encaisse)}</span>
            </li>
            <li>
              <span>{t('projectsSpace.finalCost.paid')}</span>
              <span>{money(a.decaisse)}</span>
            </li>
          </ul>
          {a.autresDevises > 0 && <p className="inv-muted">{t('projectsSpace.finalCost.otherCurrencies', { n: a.autresDevises })}</p>}
          <p className="inv-muted">{t('projectsSpace.finalCost.keyNote')}</p>
        </div>
      ) : (
        <p className="inv-muted">{t('projectsSpace.finalCost.noKeyYet')}</p>
      )}
    </section>
  );
}
