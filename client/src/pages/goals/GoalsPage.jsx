import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Archive, ArchiveRestore, ChevronRight, Flag, LifeBuoy, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import LineChart from '../../components/fincludia/charts/LineChart.jsx';
import BarList from '../../components/fincludia/charts/BarList.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import RateField from '../../components/fincludia/RateField.jsx';
import { yearlyFraction } from '../../lib/ratePeriods.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import CategoryIcon from '../../components/fincludia/CategoryIcon.jsx';
import GoalYears, { yearByYear } from './GoalYears.jsx';
import GoalPlanner from './GoalPlanner.jsx';
import '../../components/fincludia/Fincludia.css';
import './Goals.css';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// Financial goals (P6-08), screens C09-C11. The client's catalogue of
// templates only ever supplies a label — never a suggested amount, which the
// client explicitly forbids as a preselected recommendation.
//
// P8-25: creating a goal (OBJ-02) and one goal's detail (OBJ-03) have their
// own addresses, `/app/objectifs/nouveau` and `/app/objectifs/:id`; this page
// lists the goals and leads to them.
// The icons offered for a goal of one's own; what is stored is the key of the icon.
const GOAL_ICONS = ['🎯', '🏠', '🚗', '✈️', '🎓', '💍', '👶', '💻', '🎁', '🏥', '🌱', '🚀'];

export default function GoalsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const [showArchived, setShowArchived] = useState(false);
  const [message, setMessage] = useState(location.state?.message ? { kind: 'ok', text: t(location.state.message) } : null);
  useDocumentMeta(t('goals.title'), t('goals.intro'));

  const goals = useApi(`/fin/goals${showArchived ? '?includeArchived=true' : ''}`);
  const references = useApi('/fin/goals/references');
  // The 17 models since P8-12 (GO-01 to GO-11 and six kept models).
  const templates = references.data?.catalogue ?? references.data?.templates ?? [];
  // « Objectifs & sécurité »: the emergency fund heads the page (P8-12).
  const reserve = useApi(`/fin/reserve?currency=${user?.finCurrency ?? 'DZD'}`);
  // 2026-12-05: the safety reserve (months of salary) beside the emergency fund (months of spending).
  const safety = useApi(`/fin/reserve/securite?currency=${user?.finCurrency ?? 'DZD'}`);

  async function run(action, okKey) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      goals.reload();
      return { ok: true };
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 422: 'goals.errors.refused' })) });
      return { ok: false };
    }
  }

  if (goals.status === 'loading' && !goals.data) return <LoadingState />;
  if (goals.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={goals.reload} />;

  const list = goals.data.goals;

  return (
    <>
      <PageHeader icon={Flag} title={t('goals.title')} subtitle={t('goals.intro')} maxWidth={1040} />
      <div className="goals-page">
        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        {reserve.data && (
          <section className="goals-emergency" aria-labelledby="goals-emergency-title">
            <h2 id="goals-emergency-title">
              <LifeBuoy size={18} aria-hidden="true" /> {t('goals.emergencyTitle')}
            </h2>
            <div className="fin-figure-grid">
              <FigureCard label={t('reserve.months')} answer={reserve.data.moisReserve} />
              <FigureCard label={t('reserve.targetAmount')} answer={reserve.data.cibleMontant} />
              <FigureCard label={t('reserve.gap')} answer={reserve.data.manque} />
            </div>
            {reserve.data.cibleParDefaut && <p className="fin-hint">{t('goals.defaultTarget', { count: reserve.data.cibleMois })}</p>}
            <Link to="/app/objectifs/fonds-urgence">{t('goals.emergencyDetail')}</Link>
          </section>
        )}

        {safety.data && (
          <section className="goals-emergency" aria-labelledby="goals-safety-title">
            <h2 id="goals-safety-title">
              <ShieldCheck size={18} aria-hidden="true" /> {t('safetyReserve.title')}
            </h2>
            {safety.data.hasReserve ? (
              <div className="fin-figure-grid">
                <FigureCard label={t('safetyReserve.monthsCovered')} answer={safety.data.moisReserve} />
                <FigureCard label={t('reserve.targetAmount')} answer={safety.data.cibleMontant} />
                <FigureCard label={t('reserve.gap')} answer={safety.data.manque} />
              </div>
            ) : (
              <p className="fin-hint">{t('safetyReserve.noneYet')}</p>
            )}
            <Link to="/app/reserve">{t(safety.data.hasReserve ? 'safetyReserve.open' : 'safetyReserve.setUp')}</Link>
          </section>
        )}

        <div className="goals-toolbar">
          <label className="goals-check" htmlFor="goals-archived">
            <input id="goals-archived" type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
            {fieldLabel(t('goals.showArchived'))}
          </label>
          <Button to="/app/objectifs/nouveau">
            <Plus size={16} aria-hidden="true" /> {t('goals.create')}
          </Button>
        </div>

        {/* The goals against each other: progress on one scale, 100 % being the target (F025). */}
        {list.filter((goal) => !goal.archivedAt).length >= 2 && (
          <BarList
            caption={t('goals.compareChart')}
            max={1}
            rows={list.filter((goal) => !goal.archivedAt).map((goal) => ({ key: goal.id, label: goal.label, value: goal.vue.progres.resultat === null ? null : Math.min(1, goal.vue.progres.resultat) }))}
            format={(value) => formatRatio(i18n.language, value, { digits: 0 })}
          />
        )}
        {list.length === 0 ? (
          <Notice variant="info">{t('goals.none')}</Notice>
        ) : (
          <ul className="goals-list">
            {list.map((goal) => (
              <GoalRow key={goal.id} goal={goal} model={templates.find((tpl) => tpl.key === goal.templateKey)} run={run} />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

// One goal in the list: it leads to its own screen (OBJ-03, P8-25).
function GoalRow({ goal, model, run }) {
  const { t, i18n } = useTranslation();
  const progress = Math.min(1, goal.vue.progres.resultat ?? 0);

  return (
    <li className={goal.archivedAt ? 'goals-row goals-row-archived' : 'goals-row'}>
      <Link className="goals-row-head" to={`/app/objectifs/${goal.id}`}>
        <span className="goals-row-title">
          {/* The goal's own icon and colour (« Autre objectif », answer D1), else its model's. */}
          {(goal.icon ?? model?.icon) && (
            <span className="goals-row-icon" style={{ background: goal.color ?? model?.color ?? undefined }} aria-hidden="true">
              <CategoryIcon emoji={goal.icon ?? model?.icon} size={16} />
            </span>
          )}
          <strong>{goal.label}</strong>
          {goal.status === 'fictional' && <span className="fin-badge-simulation">{t('fincludia.simulationBadge')}</span>}
          {goal.progressStatus && goal.progressStatus !== 'active' && <span className="goals-row-tag">{t(`goals.statuses.${goal.progressStatus}`)}</span>}
          {goal.targetDate && <span className="goals-row-tag">{formatDate(i18n.language, goal.targetDate)}</span>}
        </span>
        <span className="goals-progress-track" aria-hidden="true">
          <span className="goals-progress-fill" style={{ width: `${progress * 100}%` }} />
        </span>
        <ChevronRight className="icon-dir" size={16} aria-hidden="true" />
      </Link>
      {/* Recette R18: archive or delete straight from the list. */}
      <GoalActions goal={goal} run={run} compact />
    </li>
  );
}

// One goal's detail (OBJ-03): the ring, the figures, its correction, its
// contributions, the scenario, its status, archiving and deleting.
export function GoalDetail({ goal, formulas, statuses, accounts, contributions, run }) {
  const { t, i18n } = useTranslation();
  return (
    <div className="goals-row-body goals-detail">
      {/* Recette R18 (2026-11-18): « pour supprimer un objectif il faut aller
          au détail, descendre et trouver deux petites icônes » — the two
          actions are now named buttons, at the top of the goal. */}
      <GoalActions goal={goal} run={run} />
      {/* Tab 10B: the progress ring, % at the centre, capital over target. */}
      <div className="goals-detail-head">
        <ProgressRing value={goal.vue.progres.resultat} />
        <p className="goals-capital">
          {t('goals.capitalOverTarget', { capital: formatAmount(i18n.language, goal.allocated, goal.currency), target: formatAmount(i18n.language, goal.target, goal.currency) })}
          {goal.vue.excedent > 0 && <span className="goals-row-tag">{t('goals.excess', { amount: formatAmount(i18n.language, goal.vue.excedent, goal.currency) })}</span>}
          {goal.capitalSource === 'account' && <span className="fin-hint"> {t('goals.capitalFromAccount')}</span>}
        </p>
        <label className="goals-status" htmlFor={`goal-status-${goal.id}`}>
          {fieldLabel(t('goals.status'))}
          <select
            id={`goal-status-${goal.id}`}
            value={goal.progressStatus ?? 'active'}
            onChange={(event) => run(() => api.patch(`/fin/goals/${goal.id}`, { progressStatus: event.target.value }), 'goals.updated')}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {t(`goals.statuses.${status}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="fin-figure-grid">
        <FigureCard label={t('goals.progress')} answer={goal.vue.progres} formula={formulas.get('F025')} />
        <FigureCard label={t('goals.remaining')} answer={goal.vue.reste} formula={formulas.get('F026')} />
        <FigureCard label={t('goals.minimumMonths')} answer={goal.vue.moisMinimum} />
        {goal.vue.contributionRequise && (
          <FigureCard label={t('goals.requiredContribution')} answer={goal.vue.contributionRequise} formula={formulas.get('F028')} />
        )}
      </div>

      {goal.vue.trajectoire.atteignable === true && goal.vue.trajectoire.dateEstimee && (
        <p className="goals-estimate">{t('goals.estimatedDate', { date: formatDate(i18n.language, goal.vue.trajectoire.dateEstimee) })}</p>
      )}
      {/* Recette R9-12: the simulation year by year, always visible. */}
      {goal.vue.reste?.resultat > 0 && (
        <section className="goals-action" aria-labelledby={`goal-years-${goal.id}`}>
          <h3 id={`goal-years-${goal.id}`}>{t('goals.years.title')}</h3>
          <GoalYears rows={yearByYear({ capital: goal.allocated ?? 0, monthly: goal.monthlyContribution ?? 0, rate: goal.rate ?? 0, target: goal.target })} currency={goal.currency} target={goal.target} />
        </section>
      )}
      {/* P11-03: how much a month for a date, or how long at a monthly amount. */}
      {goal.vue.reste?.resultat > 0 && goal.status !== 'fictional' && (
        <section className="goals-action" aria-labelledby={`goal-plan-${goal.id}`}>
          <h3 id={`goal-plan-${goal.id}`}>{t('goals.planner.title')}</h3>
          <GoalPlanner goal={goal} run={run} />
        </section>
      )}
      {goal.vue.avertissements.map((warning, index) => (
        <p key={index} className="fin-hint">
          {warning}
        </p>
      ))}

      {/* Two different things, said apart: moving money, and correcting the figures. */}
      {goal.status !== 'fictional' && (
        <section className="goals-action" aria-labelledby={`goal-pay-${goal.id}`}>
          <h3 id={`goal-pay-${goal.id}`}>{t('goals.contributeTitle')}</h3>
          <p className="fin-hint">{t('goals.contributeHelp')}</p>
          <ContributionForm goal={goal} accounts={accounts} run={run} />
        </section>
      )}

      <section className="goals-action" aria-labelledby={`goal-fix-${goal.id}`}>
        <h3 id={`goal-fix-${goal.id}`}>{t('goals.editTitle')}</h3>
        <p className="fin-hint">{goal.capitalSource === 'account' ? t('goals.editHelpAccount') : t('goals.editHelp')}</p>
        <EditGoalForm goal={goal} run={run} />
      </section>
      {contributions.length > 0 && (
        <section className="goals-contributions">
          <h3>{t('goals.contributions')}</h3>
          <ul>
            {contributions.map((row) => (
              <li key={row.id}>
                <span>{formatDate(i18n.language, row.occurredAt)}</span>
                <span>{row.fromAccount ? t('goals.fromAccount', { account: row.fromAccount.label }) : ''}</span>
                <strong>{formatAmount(i18n.language, row.value, row.currency)}</strong>
                {/* 2026-12-05: a contribution made by mistake (a double click) is removed here, on the spot —
                    the transfer is undone on both accounts. */}
                {row.transferId && (
                  <button
                    type="button"
                    className="accounts-link-button accounts-danger"
                    onClick={async () => {
                      if (await askConfirm(t('goals.contributionDeleteConfirm', { amount: formatAmount(i18n.language, row.value, row.currency) }))) {
                        run(() => api.delete(`/fin/transferts/${row.transferId}`, { body: { reason: t('goals.contributionDeleteReason') } }), 'goals.contributionDeleted');
                      }
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" /> {t('goals.contributionDelete')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <ScenarioForm goal={goal} />
    </div>
  );
}

// Archive (or restore) and delete a goal: named buttons, the delete one red.
// `compact` (the list) keeps the words for screen readers and wide screens.
function GoalActions({ goal, run, compact = false }) {
  const { t } = useTranslation();
  return (
    <div className={compact ? 'goals-actions goals-actions-compact' : 'goals-actions'}>
      <button
        type="button"
        className="goals-action"
        title={goal.archivedAt ? t('goals.restore') : t('goals.archive')}
        onClick={() => run(() => api.put(`/fin/goals/${goal.id}/archive`, { archived: !goal.archivedAt }), goal.archivedAt ? 'goals.restored' : 'goals.archived')}
      >
        {goal.archivedAt ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}
        <span className="goals-action-text">{goal.archivedAt ? t('goals.restore') : t('goals.archive')}</span>
      </button>
      <button
        type="button"
        className="goals-action goals-action-delete"
        title={t('goals.delete')}
        onClick={async () => {
          if (await askConfirm(t('goals.deleteConfirm', { label: goal.label }))) run(() => api.delete(`/fin/goals/${goal.id}`), 'goals.deleted');
        }}
      >
        <Trash2 size={16} aria-hidden="true" />
        <span className="goals-action-text">{t('goals.delete')}</span>
      </button>
    </div>
  );
}

// The progress ring of tab 10B: % at the centre, never a colour alone.
function ProgressRing({ value }) {
  const ratio = Math.max(0, Math.min(1, value ?? 0));
  const circumference = 2 * Math.PI * 40;
  return (
    <svg viewBox="0 0 100 100" className="goals-ring" role="img" aria-label={value === null ? '—' : `${Math.round(ratio * 100)} %`}>
      <circle cx="50" cy="50" r="40" fill="none" stroke="var(--bg-alt)" strokeWidth="12" />
      <circle cx="50" cy="50" r="40" fill="none" stroke="var(--accent)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${ratio * circumference} ${circumference}`} transform="rotate(-90 50 50)" />
      <text x="50" y="55" textAnchor="middle" className="goals-ring-text">
        {value === null ? '—' : `${Math.round(ratio * 100)} %`}
      </text>
    </svg>
  );
}

// A real contribution (ARC-04): a transfer from one of the person's accounts
// to the goal's own account, created on the first contribution.
function ContributionForm({ goal, accounts, run }) {
  const { t } = useTranslation();
  const sources = accounts.filter((account) => !account.archivedAt && !account.liability && account.currency === goal.currency && account.id !== goal.accountId);
  // P11-04: `planned` — a contribution for a later day (like a planned payment).
  const [state, setState] = useState({ from: sources[0]?.id ?? '', amount: '', date: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10), planned: false });
  // 2026-12-05: one key per contribution typed, kept while it is being sent; the button waits.
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  if (sources.length === 0) return <p className="fin-hint">{t('goals.noSourceAccount')}</p>;
  const submit = (event) => {
    event.preventDefault();
    if (busy) return;
    const value = toMinorUnits(state.amount, goal.currency);
    if (value === null) return;
    // Today at noon UTC is still ahead in the morning, and a past-dated movement
    // dated ahead is refused (same cause as recette R9-11): never after now.
    const noon = new Date(`${state.date}T12:00:00.000Z`);
    const occurredAt = state.planned || noon <= new Date() ? noon : new Date();
    setBusy(true);
    run(
      () => api.post(`/fin/goals/${goal.id}/contributions`, { fromAccountId: state.from, value, occurredAt: occurredAt.toISOString(), ...(state.planned ? { planned: true } : {}) }, { idempotencyKey: key }),
      state.planned ? 'goals.contributionPlanned' : 'goals.contributed',
    )
      .then((res) => {
        if (res?.ok) {
          setState({ ...state, amount: '' });
          setKey(crypto.randomUUID());
        }
      })
      .finally(() => setBusy(false));
  };
  return (
    <form className="goals-edit-form" onSubmit={submit}>
      <div className="fin-field">
        <label htmlFor={`goal-from-${goal.id}`}>{fieldLabel(t('goals.contributeFrom'))}</label>
        <select id={`goal-from-${goal.id}`} value={state.from} onChange={(event) => setState({ ...state, from: event.target.value })}>
          {sources.map((account) => (
            <option key={account.id} value={account.id}>
              {account.label}
            </option>
          ))}
        </select>
      </div>
      <AmountField id={`goal-contribute-${goal.id}`} label={t('goals.contribution')} value={state.amount} currency={goal.currency} onChange={(amount) => setState({ ...state, amount })} required />
      <div className="fin-field">
        <label htmlFor={`goal-date-${goal.id}`}>{fieldLabel(t('myMoney.date'))}</label>
        <DateInput
          id={`goal-date-${goal.id}`}
          value={state.date}
          {...(state.planned ? { min: today } : { max: today })}
          onChange={(event) => setState({ ...state, date: event.target.value })}
        />
      </div>
      <label htmlFor={`goal-planned-${goal.id}`}>
        <input
          id={`goal-planned-${goal.id}`}
          type="checkbox"
          checked={state.planned}
          onChange={(event) => setState({ ...state, planned: event.target.checked, date: event.target.checked && state.date <= today ? new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) : today })}
        />
        {fieldLabel(t('goals.plannedContribution'))}
      </label>
      {state.planned && <p className="fin-hint">{t('goals.plannedContributionHint')}</p>}
      <Button type="submit" variant="secondary" disabled={busy}>
        {t(state.planned ? 'goals.planContribution' : 'goals.contribute')}
      </Button>
    </form>
  );
}

// Scenarios (C11, in red): contribution, horizon, inflation, hypothetical
// return and yearly raise — typed by the person, computed by the server,
// never saved.
function ScenarioForm({ goal }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState({ contribution: goal.monthlyContribution ? String(goal.monthlyContribution / 100) : '', months: '', inflation: '', rate: '', raise: '' });
  const [result, setResult] = useState(null);
  const percent = (text) => (text === '' ? undefined : Number(String(text).replace(',', '.')) / 100);
  const submit = async (event) => {
    event.preventDefault();
    const contribution = state.contribution ? toMinorUnits(state.contribution, goal.currency, { allowZero: true }) : undefined;
    const body = {
      ...(contribution !== undefined && contribution !== null ? { monthlyContribution: contribution } : {}),
      ...(state.months ? { months: Number(state.months) } : {}),
      ...(state.inflation !== '' ? { inflation: percent(state.inflation) } : {}),
      ...(state.rate !== '' ? { rate: percent(state.rate) } : {}),
      ...(state.raise !== '' ? { annualIncrease: percent(state.raise) } : {}),
    };
    try {
      setResult((await api.post(`/fin/goals/${goal.id}/scenario`, body)).scenario);
    } catch {
      setResult(null);
    }
  };
  const field = (name, label, props = {}) => (
    <div className="fin-field">
      <label htmlFor={`scenario-${name}-${goal.id}`}>{fieldLabel(label)}</label>
      <input id={`scenario-${name}-${goal.id}`} inputMode="decimal" value={state[name]} onChange={(event) => setState({ ...state, [name]: event.target.value })} {...props} />
    </div>
  );
  return (
    <details className="goals-scenario">
      <summary>{t('goals.scenario.title')}</summary>
      <form className="goals-edit-form" onSubmit={submit}>
        <AmountField id={`scenario-contribution-${goal.id}`} label={t('goals.monthlyContribution')} value={state.contribution} currency={goal.currency} onChange={(contribution) => setState({ ...state, contribution })} />
        {field('months', t('goals.scenario.months'))}
        {field('inflation', t('goals.scenario.inflation'))}
        {field('rate', t('goals.scenario.rate'))}
        {field('raise', t('goals.scenario.raise'))}
        <Button type="submit" variant="secondary">
          {t('goals.scenario.run')}
        </Button>
      </form>
      {result && (
        <div className="goals-scenario-result">
          <FigureCard label={t('goals.scenario.monthsToReach')} answer={result.moisPourAtteindre} />
          {result.dateAtteinte && <p>{t('goals.estimatedDate', { date: formatDate(i18n.language, result.dateAtteinte) })}</p>}
          {/* In one sentence: ahead of the target date, behind it, or on it. */}
          {result.dateAtteinte && goal.targetDate && <ScenarioVerdict t={t} reached={result.dateAtteinte} target={goal.targetDate} />}
          {!result.dateAtteinte && <p>{t('goals.scenario.neverReached')}</p>}
          {result.capitalFinHorizon !== null && (
            <p>
              {t('goals.scenario.atHorizon', {
                capital: formatAmount(i18n.language, result.capitalFinHorizon, goal.currency),
                target: formatAmount(i18n.language, result.cibleFinHorizon, goal.currency),
              })}
            </p>
          )}
          {/* The projection: the capital month by month against the target, which inflation raises. */}
          {result.trajectoire?.length > 1 && (
            <LineChart
              currency={goal.currency}
              caption={t('goals.scenario.chart')}
              xLabel={t('debts.curveMonthHead')}
              series={[
                { key: 'capital', label: t('goals.scenario.chartCapital'), tone: 0, points: result.trajectoire.map((point) => ({ month: `m${String(point.mois).padStart(4, '0')}`, label: t('debts.curveMonth', { month: point.mois }), value: point.capital })) },
                { key: 'target', label: t('goals.scenario.chartTarget'), tone: 2, points: result.trajectoire.map((point) => ({ month: `m${String(point.mois).padStart(4, '0')}`, label: t('debts.curveMonth', { month: point.mois }), value: point.cible })) },
              ]}
            />
          )}
          <p className="fin-hint">{t('goals.scenario.disclaimer')}</p>
        </div>
      )}
    </details>
  );
}

function ScenarioVerdict({ t, reached, target }) {
  const a = new Date(reached);
  const b = new Date(target);
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
  if (months === 0) return <p className="goals-verdict">{t('goals.scenario.onTime')}</p>;
  return <p className="goals-verdict">{t(months > 0 ? 'goals.scenario.ahead' : 'goals.scenario.behind', { months: Math.abs(months) })}</p>;
}

function EditGoalForm({ goal, run }) {
  const { t } = useTranslation();
  const [allocated, setAllocated] = useState(String((goal.allocated / 100).toFixed(2)));
  const [contribution, setContribution] = useState(goal.monthlyContribution ? String((goal.monthlyContribution / 100).toFixed(2)) : '');

  const submit = (event) => {
    event.preventDefault();
    const allocatedValue = toMinorUnits(allocated, goal.currency, { allowZero: true });
    const contributionValue = contribution ? toMinorUnits(contribution, goal.currency, { allowZero: true }) : null;
    if (allocatedValue === null) return;
    run(() => api.patch(`/fin/goals/${goal.id}`, { ...(goal.capitalSource !== 'account' ? { allocated: allocatedValue } : {}), monthlyContribution: contributionValue }), 'goals.updated');
  };

  return (
    <form className="goals-edit-form" onSubmit={submit}>
      {/* On its own account, the capital IS the account's balance: it is
          moved by contributions, never typed (« jamais déduite deux fois »). */}
      {goal.capitalSource !== 'account' && (
        <AmountField id={`goal-allocated-${goal.id}`} label={t('goals.allocated')} value={allocated} currency={goal.currency} onChange={setAllocated} required />
      )}
      <AmountField id={`goal-contribution-${goal.id}`} label={t('goals.monthlyContribution')} value={contribution} currency={goal.currency} onChange={setContribution} />
      <Button type="submit" variant="secondary">
        {t('goals.save')}
      </Button>
    </form>
  );
}

export function CreateGoalForm({ templates, defaultCurrency, onDone, onCancel }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ label: '', templateKey: '', icon: '', color: '#0F766E', target: '', targetDate: '', rate: '', ratePeriod: 'annuel' });
  const [error, setError] = useState(null);
  // 2026-12-05: « Réserve de sécurité » = 2 to 6 months of the declared monthly salary.
  const isReserve = form.templateKey === 'safety_reserve';
  const reserve = useApi(isReserve ? '/fin/reserve/securite' : null);
  const salary = reserve.data?.salaireMensuel ?? null;
  const [reserveMonths, setReserveMonths] = useState(3);
  const fromSalary = (n) => (salary ? fromMinorUnits(Math.round(salary * n), defaultCurrency) : '');

  const submit = async (event) => {
    event.preventDefault();
    setError(null);
    const target = toMinorUnits(isReserve && !form.target && salary ? fromSalary(reserveMonths) : form.target, defaultCurrency);
    if (target === null) return;
    try {
      const created = await api.post('/fin/goals', {
        label: form.label.trim(),
        templateKey: form.templateKey || null,
        // « Autre objectif » (answer D1): its own icon and colour.
        icon: form.templateKey ? null : form.icon.trim() || null,
        color: form.templateKey ? null : form.color,
        target,
        currency: defaultCurrency,
        targetDate: form.targetDate ? new Date(form.targetDate).toISOString() : null,
        // R11-14: typed per month, quarter, half-year or year; stored per year.
        rate: yearlyFraction(form.rate, form.ratePeriod),
      });
      onDone(created.goal);
    } catch (err) {
      setError(t(errorKey(err, { 422: 'goals.errors.refused' })));
    }
  };

  return (
    <form className="goals-create-form" onSubmit={submit}>
      <h2>{t('goals.createTitle')}</h2>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="goals-create-grid">
        <div className="fin-field">
          <label htmlFor="new-goal-template">{fieldLabel(t('goals.template'))}</label>
          <select
            id="new-goal-template"
            value={form.templateKey}
            onChange={(event) => {
              const chosen = templates.find((tpl) => tpl.key === event.target.value);
              setForm({ ...form, templateKey: event.target.value, label: form.label || chosen?.label || '', ...(event.target.value === 'safety_reserve' && salary ? { target: fromSalary(reserveMonths) } : {}) });
            }}
          >
            <option value="">{t('goals.customTemplate')}</option>
            {templates.map((tpl) => (
              <option key={tpl.key} value={tpl.key}>
                {tpl.label}
              </option>
            ))}
          </select>
        </div>
        {!form.templateKey && (
          <>
            <div className="fin-field">
              <span id="new-goal-icon-label">{t('goals.icon')}</span>
              <div className="goals-icon-picker" role="radiogroup" aria-labelledby="new-goal-icon-label">
                {GOAL_ICONS.map((emoji) => (
                  <button key={emoji} type="button" role="radio" aria-checked={form.icon === emoji} aria-label={emoji} className={form.icon === emoji ? 'is-selected' : ''} onClick={() => setForm({ ...form, icon: form.icon === emoji ? '' : emoji })}>
                    <CategoryIcon emoji={emoji} size={18} />
                  </button>
                ))}
              </div>
            </div>
            <div className="fin-field">
              <label htmlFor="new-goal-color">{fieldLabel(t('goals.color'))}</label>
              <input id="new-goal-color" type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} />
            </div>
          </>
        )}
        <div className="fin-field">
          <label htmlFor="new-goal-label">{fieldLabel(t('goals.label'))}</label>
          <input id="new-goal-label" value={form.label} maxLength={80} required onChange={(event) => setForm({ ...form, label: event.target.value })} />
        </div>
        {isReserve && (
          <div className="fin-field">
            <label htmlFor="new-goal-reserve-months">{fieldLabel(t('safetyReserve.monthsChoice'))}</label>
            <select
              id="new-goal-reserve-months"
              value={reserveMonths}
              onChange={(event) => {
                const n = Number(event.target.value);
                setReserveMonths(n);
                if (salary) setForm({ ...form, target: fromSalary(n) });
              }}
            >
              {[2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {t('safetyReserve.monthsOption', { count: n })}
                </option>
              ))}
            </select>
            <p className="fin-hint">
              {salary
                ? t('safetyReserve.formHint', { amount: formatAmount(i18n.language, salary, defaultCurrency), months: reserveMonths })
                : t('safetyReserve.noSalary')}
            </p>
          </div>
        )}
        <AmountField id="new-goal-target" label={t('goals.target')} value={isReserve && !form.target && salary ? fromSalary(reserveMonths) : form.target} currency={defaultCurrency} onChange={(target) => setForm({ ...form, target })} required />
        <div className="fin-field">
          <label htmlFor="new-goal-date">{fieldLabel(t('goals.targetDate'))}</label>
          {/* Optional, as its label says (recette R1-07): without a date the
              goal is kept and followed; what needs a horizon says « non
              calculé » until one is given. */}
          <DateInput id="new-goal-date" value={form.targetDate} min={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} onChange={(event) => setForm({ ...form, targetDate: event.target.value })} />
        </div>
        <RateField id="new-goal-rate" label={t('rate.returnLabel')} value={form.rate} period={form.ratePeriod} onChange={(rate) => setForm({ ...form, rate })} onPeriodChange={(ratePeriod) => setForm({ ...form, ratePeriod })} hint={t('goals.rateHint')} />
      </div>
      <div className="goals-create-actions">
        <Button type="submit">{t('goals.save')}</Button>
        <button type="button" className="goals-plain" onClick={onCancel}>
          {t('goals.cancel')}
        </button>
      </div>
    </form>
  );
}
