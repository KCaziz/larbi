import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, CalendarPlus, Check, ExternalLink, History, Mail, Radar, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import './Watch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { RuleSourceAge } from './FreshnessMeasures.jsx';

// R25 (2026-12-01, the client insists): la veille réglementaire of the
// organisation — ECR-0144 (the radar), ECR-0295 (the search), ECR-0296 (the
// changes), ECR-0148 (the history and the reading receipt), ECR-0298 (the
// bulletin). Only rules published after a double human review reach this
// screen; reading one is not complying with it, and the screen says so.

const VIEWS = [
  { key: 'radar', icon: Radar },
  { key: 'changes', icon: Sparkles },
  { key: 'history', icon: History },
  { key: 'subscription', icon: BellRing },
];

// « Créer rappel » : a calendar file for the date of effect, opened by any agenda.
function downloadReminder(rule, t) {
  const date = rule.effectiveFrom.replaceAll('-', '');
  const text = (value) => String(value).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FINCLUDIA//Veille//FR',
    'BEGIN:VEVENT',
    `UID:${rule.id}@fincludia`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${date}`,
    `SUMMARY:${text(t('regWatch.reminderTitle', { title: rule.title }))}`,
    `DESCRIPTION:${text(`${rule.reference} — ${rule.summary}\n${rule.sourceUrl ?? ''}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${rule.ruleKey}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

export function WatchSection({ onOpenCompany }) {
  const { t } = useTranslation();
  const watch = useApi('/fin/entreprise/veille');
  const [view, setView] = useState('radar');
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState('');
  const [state, setState] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  // R60-17 (ECR-0320, 0345): by activity (the public a rule is written for) and by period (when it is in force).
  const [activity, setActivity] = useState('');
  const [period, setPeriod] = useState({ from: '', to: '' });
  const [error, setError] = useState(null);
  const data = watch.data;

  const rules = useMemo(() => {
    const all = data?.rules ?? [];
    const q = query.trim().toLocaleLowerCase();
    const has = (value) => typeof value === 'string' && value.toLocaleLowerCase().includes(q);
    return all.filter((rule) => {
      if (view === 'radar' && rule.state === 'expired') return false;
      if (view === 'changes' && rule.changes.length === 0) return false;
      if (theme && rule.theme !== theme) return false;
      if (state && rule.state !== state) return false;
      if (onlyUnread && rule.readAt) return false;
      const publics = rule.publics ?? [];
      if (activity === 'all' && publics.length > 0) return false;
      if (activity && activity !== 'all' && publics.length > 0 && !publics.includes(activity)) return false;
      // The period asked overlaps the days the rule is in force (no end date: still in force).
      if (period.from && rule.effectiveTo && rule.effectiveTo < period.from) return false;
      if (period.to && rule.effectiveFrom && rule.effectiveFrom > period.to) return false;
      return !q || [rule.title, rule.summary, rule.reference, rule.article, rule.source?.authority, rule.source?.name].some(has);
    });
  }, [data, view, query, theme, state, onlyUnread, activity, period]);
  const activities = [...new Set((data?.rules ?? []).flatMap((rule) => rule.publics ?? []))].sort();

  if (watch.status === 'loading' && !data) return <LoadingState />;
  if (watch.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={watch.reload} />;

  const read = async (rule) => {
    setError(null);
    try {
      await api.post(`/fin/entreprise/veille/${rule.id}/lu`);
      watch.reload();
    } catch (err) {
      setError(t(errorKey(err)));
    }
  };

  return (
    <section className="watch" aria-label={t('regWatch.title')}>
      {/* The page already says « Veille réglementaire » above: no second title. */}
      <header className="watch-head">
        <p>
          <ShieldAlert size={18} aria-hidden="true" /> {t('regWatch.intro')}
        </p>
        {data.unread > 0 && <span className="watch-unread">{t('regWatch.unread', { count: data.unread })}</span>}
      </header>

      {!data.profile.complete && (
        <Notice variant="info">
          {t('regWatch.profileIncomplete')}{' '}
          {onOpenCompany && (
            <Button type="button" variant="ghost" arrow onClick={onOpenCompany}>
              {t('regWatch.completeProfile')}
            </Button>
          )}
        </Notice>
      )}

      <div className="business-tabs watch-views" role="tablist" aria-label={t('regWatch.title')}>
        {VIEWS.map(({ key, icon: Icon }) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setView(key)}>
            <Icon size={16} aria-hidden="true" />
            {t(`regWatch.views.${key}`)}
          </button>
        ))}
      </div>

      {view === 'subscription' ? (
        <Subscription themes={data.themes} />
      ) : (
        <>
          <div className="watch-filters">
            <label className="watch-search">
              <Search size={16} aria-hidden="true" />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('regWatch.search')} aria-label={t('regWatch.search')} />
            </label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label={t('regWatch.theme')}>
              <option value="">{t('regWatch.allThemes')}</option>
              {data.themes.map((key) => (
                <option key={key} value={key}>
                  {t(`regWatch.themes.${key}`)}
                </option>
              ))}
            </select>
            <select value={state} onChange={(e) => setState(e.target.value)} aria-label={t('regWatch.stateLabel')}>
              <option value="">{t('regWatch.allStates')}</option>
              {(view === 'radar' ? ['inForce', 'upcoming'] : ['inForce', 'upcoming', 'expired']).map((key) => (
                <option key={key} value={key}>
                  {t(`regWatch.states.${key}`)}
                </option>
              ))}
            </select>
            <select value={activity} onChange={(e) => setActivity(e.target.value)} aria-label={t('regWatch.activity')}>
              <option value="">{t('regWatch.allActivities')}</option>
              <option value="all">{t('regWatch.everyone')}</option>
              {activities.map((key) => (
                <option key={key} value={key}>
                  {t(`business.org.publics.${key}`)}
                </option>
              ))}
            </select>
            <label className="watch-period">
              {fieldLabel(t('regWatch.periodFrom'))}
              <input type="date" value={period.from} onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))} />
            </label>
            <label className="watch-period">
              {fieldLabel(t('regWatch.periodTo'))}
              <input type="date" value={period.to} onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))} />
            </label>
            <label className="watch-check">
              <input type="checkbox" checked={onlyUnread} onChange={(e) => setOnlyUnread(e.target.checked)} />
              {fieldLabel(t('regWatch.onlyUnread'))}
            </label>
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          {rules.length === 0 ? (
            <div className="watch-empty">
              <Radar size={28} aria-hidden="true" />
              <p>{t(data.rules.length === 0 ? 'regWatch.emptyAll' : `regWatch.empty.${view}`)}</p>
            </div>
          ) : (
            <ul className="watch-list">
              {rules.map((rule) => (
                <RuleCard key={rule.id} rule={rule} onRead={() => read(rule)} showChanges={view === 'changes'} />
              ))}
            </ul>
          )}
        </>
      )}

      <p className="watch-disclaimer">{t('regWatch.disclaimer')}</p>
    </section>
  );
}

function RuleCard({ rule, onRead, showChanges }) {
  const { t, i18n } = useTranslation();
  const date = (value) => (value ? formatDate(i18n.language, value) : '—');
  const shown = (field, value) => (value === null || value === undefined || value === '' ? '—' : field.startsWith('effective') ? date(value) : value);
  const when =
    rule.state === 'upcoming'
      ? t('regWatch.when.upcoming', { date: date(rule.effectiveFrom) })
      : rule.state === 'expired'
        ? t('regWatch.when.expired', { date: date(rule.effectiveTo) })
        : t('regWatch.when.inForce', { date: date(rule.effectiveFrom) });
  return (
    <li className={`watch-card theme-${rule.theme}${rule.readAt ? ' is-read' : ''}`}>
      <div className="watch-card-top">
        <span className="watch-theme">{t(`regWatch.themes.${rule.theme}`)}</span>
        <span className={`watch-state state-${rule.state}${rule.soon ? ' is-soon' : ''}`}>{when}</span>
        {rule.version > 1 && <span className="watch-version">{t('regWatch.version', { version: rule.version })}</span>}
        {rule.impact === 'indeterminate' && <span className="watch-impact">{t('regWatch.indeterminate')}</span>}
      </div>
      <h3>{rule.title}</h3>
      <p className="watch-ref">
        {rule.reference}
        {rule.article ? ` · ${rule.article}` : ''}
        {rule.source ? ` · ${rule.source.authority}` : ''}
      </p>
      {/* R61-4 (MES-0146, 0643 to 0653; CAL-0244): how long ago the source was checked against the official text. */}
      <RuleSourceAge source={rule.source} />
      <p className="watch-summary">{rule.summary}</p>

      {(showChanges || rule.changes.length > 0) && rule.changes.length > 0 && (
        <details className="watch-changes" open={showChanges}>
          <summary>{t('regWatch.changesTitle', { version: rule.previousVersion })}</summary>
          <dl>
            {rule.changes.map((change) => (
              <div key={change.field}>
                <dt>{t(`regWatch.fields.${change.field}`)}</dt>
                <dd>
                  <del>{shown(change.field, change.before)}</del>
                  <ins>{shown(change.field, change.after)}</ins>
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}

      <div className="watch-actions">
        {rule.sourceUrl && (
          <a className="btn btn-secondary" href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
            <ExternalLink size={15} aria-hidden="true" /> {t('regWatch.source')}
          </a>
        )}
        {rule.state === 'upcoming' && rule.effectiveFrom && (
          <Button type="button" variant="secondary" onClick={() => downloadReminder(rule, t)}>
            <CalendarPlus size={15} aria-hidden="true" /> {t('regWatch.reminder')}
          </Button>
        )}
        {rule.readAt ? (
          <span className="watch-read">
            <Check size={15} aria-hidden="true" /> {t('regWatch.readOn', { date: date(rule.readAt) })}
          </span>
        ) : (
          <Button type="button" onClick={onRead}>
            <Check size={15} aria-hidden="true" /> {t('regWatch.markRead')}
          </Button>
        )}
      </div>
    </li>
  );
}

function Subscription({ themes }) {
  const { t, i18n } = useTranslation();
  const current = useApi('/fin/entreprise/veille/abonnement');
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState(null);
  if (current.status === 'loading' && !current.data) return <LoadingState />;
  if (current.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={current.reload} />;
  const value = draft ?? { themes: current.data.themes, email: current.data.email, consent: Boolean(current.data.consentAt) };
  const toggle = (key) => setDraft({ ...value, themes: value.themes.includes(key) ? value.themes.filter((k) => k !== key) : [...value.themes, key] });

  const save = async (event) => {
    event.preventDefault();
    setStatus(null);
    try {
      await api.put('/fin/entreprise/veille/abonnement', { themes: value.themes, email: value.email, ...(value.email ? { consent: value.consent } : {}) });
      setDraft(null);
      current.reload();
      setStatus({ kind: 'ok', text: t('regWatch.subscription.saved') });
    } catch (err) {
      setStatus({ kind: 'error', text: err?.details?.reason === 'consentRequired' ? t('regWatch.subscription.consentRequired') : t(errorKey(err)) });
    }
  };

  return (
    <form className="watch-subscription" onSubmit={save}>
      <h3>
        <Mail size={18} aria-hidden="true" /> {t('regWatch.subscription.title')}
      </h3>
      <p>{t('regWatch.subscription.intro')}</p>
      <fieldset>
        <legend>{fieldLabel(t('regWatch.subscription.themes'))}</legend>
        <p className="watch-hint">{t('regWatch.subscription.themesHint')}</p>
        <div className="watch-theme-picks">
          {themes.map((key) => (
            <label key={key} className={`watch-pick theme-${key}${value.themes.includes(key) ? ' is-on' : ''}`}>
              <input type="checkbox" checked={value.themes.includes(key)} onChange={() => toggle(key)} />
              {fieldLabel(t(`regWatch.themes.${key}`))}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="watch-check">
        <input type="checkbox" checked={value.email} disabled={!current.data.mail} onChange={(e) => setDraft({ ...value, email: e.target.checked })} />
        {fieldLabel(t('regWatch.subscription.email'))}
      </label>
      {!current.data.mail && <p className="watch-hint">{t('regWatch.subscription.noMail')}</p>}
      {value.email && (
        <label className="watch-check watch-consent">
          <input type="checkbox" checked={value.consent} onChange={(e) => setDraft({ ...value, consent: e.target.checked })} />
          {fieldLabel(t('regWatch.subscription.consent'))}
        </label>
      )}
      {current.data.consentAt && <p className="watch-hint">{t('regWatch.subscription.consentGiven', { date: formatDate(i18n.language, current.data.consentAt) })}</p>}
      {status && (
        <p className={status.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {status.text}
        </p>
      )}
      <Button type="submit">{t('regWatch.subscription.save')}</Button>
    </form>
  );
}
