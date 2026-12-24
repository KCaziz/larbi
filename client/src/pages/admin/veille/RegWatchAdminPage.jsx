import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ExternalLink, FilePlus2, GitBranch, Globe, History, Mail, RefreshCw, Send, ShieldCheck, Undo2, XCircle } from 'lucide-react';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import { WILAYAS } from '../../../lib/wilayas.js';
import Button from '../../../components/ui/Button.jsx';
import DateInput from '../../../components/ui/DateInput.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import Notice from '../../../components/ui/Notice.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import '../../entreprise/Business.css';
import './RegWatchAdmin.css';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';
import { RuleSourceAge } from '../../entreprise/FreshnessMeasures.jsx';
import { matches } from '../../../lib/textMatch.js';

// R25 (2026-12-01, the client insists): the back-office of the veille
// réglementaire — ECR-0145 (a rule and its versions), ECR-0146 / ECR-0297
// (the validation: one administrator, R25 2026-12-02), ECR-0147 (the
// organisations concerned, counted), ECR-0299 (the bulletin), ECR-0300 (the
// sources and their freshness).

const VIEWS = ['rules', 'sources', 'bulletin'];
const STATUSES = ['', 'draft', 'submitted', 'approved', 'published', 'rejected', 'replaced', 'withdrawn'];
const THEMES = ['fiscal', 'social', 'douane', 'change', 'commercial', 'bancaire', 'donnees', 'autre'];
const PUBLICS = ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07', 'PUB-08', 'PUB-09', 'PUB-10'];
const FREQUENCIES = [7, 15, 30, 90, 180, 365];

const reasonText = (t, err) => {
  const reason = err?.details?.reason;
  return reason && t(`adminRegWatch.errors.${reason}`, { defaultValue: '' }) ? t(`adminRegWatch.errors.${reason}`) : t(errorKey(err));
};

export default function RegWatchAdminPage() {
  const { t } = useTranslation();
  const [view, setView] = useState('rules');
  return (
    <>
      <PageToolbar title={t('adminRegWatch.title')} subtitle={t('adminRegWatch.intro')} />
      <div className="business-tabs regw-views" role="tablist" aria-label={t('adminRegWatch.title')}>
        {VIEWS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setView(key)}>
            {t(`adminRegWatch.views.${key}`)}
          </button>
        ))}
      </div>
      {view === 'rules' && <Rules />}
      {view === 'sources' && <Sources />}
      {view === 'bulletin' && <Bulletin />}
    </>
  );
}

// ---- rules ----------------------------------------------------------------------

function Rules() {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const list = useApi(`/admin/veille/regles?status=${status}`, { keep: true });
  const sources = useApi('/admin/veille/sources');

  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (list.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;

  if (creating) {
    return (
      <RuleForm
        sources={sources.data?.sources ?? []}
        onCancel={() => setCreating(false)}
        onSaved={(id) => {
          setCreating(false);
          list.reload();
          setOpenId(id);
        }}
      />
    );
  }
  if (openId) return <RuleDetail id={openId} sources={sources.data?.sources ?? []} onBack={() => (setOpenId(null), list.reload())} onOpen={setOpenId} />;
  // 22/12 (REC-030, 178): text filter over the loaded rules (title, key, reference, theme).
  const rules = list.data.rules.filter((rule) => matches(query, rule.title, rule.ruleKey, rule.reference, t(`regWatch.themes.${rule.theme}`)));

  return (
    <section className="regw-section">
      <div className="regw-bar">
        <label>
          {fieldLabel(t('adminRegWatch.statusFilter'))}
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((key) => (
              <option key={key} value={key}>
                {key ? t(`adminRegWatch.status.${key}`) : t('adminRegWatch.allStatuses')}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.search'))}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100} placeholder={t('adminRegWatch.searchHint')} />
        </label>
        <Button type="button" onClick={() => setCreating(true)}>
          <FilePlus2 size={16} aria-hidden="true" /> {t('adminRegWatch.newRule')}
        </Button>
      </div>
      {rules.length === 0 ? (
        <p className="business-empty">{list.data.rules.length > 0 ? t('adminRegWatch.noMatch') : t('adminRegWatch.noRules')}</p>
      ) : (
        <div className="cms-table-wrap">
          <table className="cms-table">
            <thead>
              <tr>
                <th scope="col">{t('adminRegWatch.cols.rule')}</th>
                <th scope="col">{t('adminRegWatch.cols.theme')}</th>
                <th scope="col">{t('adminRegWatch.cols.effect')}</th>
                <th scope="col">{t('adminRegWatch.cols.status')}</th>
                <th scope="col">{t('adminRegWatch.cols.review')}</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td>
                    <button type="button" className="regw-open" onClick={() => setOpenId(rule.id)}>
                      <strong>{rule.title}</strong>
                      <small>
                        {rule.ruleKey} · v{rule.version} · {rule.reference}
                      </small>
                    </button>
                  </td>
                  <td>{t(`regWatch.themes.${rule.theme}`)}</td>
                  <td>{rule.effectiveFrom ? formatDate(i18n.language, rule.effectiveFrom) : '—'}</td>
                  <td>
                    <span className={`regw-status status-${rule.status}`}>{t(`adminRegWatch.status.${rule.status}`)}</span>
                  </td>
                  <td>{rule.firstApprover ? t('adminRegWatch.validatedBy', { name: rule.firstApprover.name ?? '—' }) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const EMPTY = { reference: '', article: '', title: '', summary: '', theme: 'fiscal', sourceId: '', sourceUrl: '', publishedOn: '', effectiveFrom: '', effectiveTo: '', publics: [], wilayas: [], cRegimes: [], cActivities: [], cMin: '', cMax: '' };

function RuleForm({ rule = null, sources, onCancel, onSaved }) {
  const { t } = useTranslation();
  const [form, setForm] = useState(() =>
    rule
      ? {
          ...EMPTY,
          ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, rule[k] ?? EMPTY[k]])),
          sourceId: rule.source?.id ?? '',
          // CAL-0487: the conditions beyond the public and the wilaya.
          cRegimes: rule.conditions?.regimes ?? [],
          cActivities: rule.conditions?.activities ?? [],
          cMin: rule.conditions?.minHeadcount ?? '',
          cMax: rule.conditions?.maxHeadcount ?? '',
        }
      : EMPTY,
  );
  const [error, setError] = useState(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const toggle = (key, value) => setForm((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((v) => v !== value) : [...f[key], value] }));

  const save = async (event) => {
    event.preventDefault();
    setError(null);
    const { cRegimes, cActivities, cMin, cMax, ...own } = form;
    const conditions = {
      ...(cRegimes.length > 0 ? { regimes: cRegimes } : {}),
      ...(cActivities.length > 0 ? { activities: cActivities } : {}),
      ...(cMin !== '' ? { minHeadcount: Number(cMin) } : {}),
      ...(cMax !== '' ? { maxHeadcount: Number(cMax) } : {}),
    };
    const body = {
      ...own,
      conditions: Object.keys(conditions).length > 0 ? conditions : null,
      article: form.article || null,
      sourceId: form.sourceId || null,
      sourceUrl: form.sourceUrl || null,
      publishedOn: form.publishedOn || null,
      effectiveFrom: form.effectiveFrom || null,
      effectiveTo: form.effectiveTo || null,
    };
    try {
      const saved = rule ? await api.put(`/admin/veille/regles/${rule.id}`, body) : await api.post('/admin/veille/regles', body);
      onSaved(saved.rule.id);
    } catch (err) {
      setError(reasonText(t, err));
    }
  };

  return (
    <form className="regw-form cms-card" onSubmit={save}>
      <h2>{rule ? t('adminRegWatch.editRule', { key: rule.ruleKey, version: rule.version }) : t('adminRegWatch.newRule')}</h2>
      <Notice variant="info">{t('adminRegWatch.formHint')}</Notice>
      <div className="regw-grid">
        <label className="regw-wide">
          {fieldLabel(t('adminRegWatch.f.title'))}
          <input value={form.title} onChange={set('title')} required minLength={3} maxLength={200} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.reference'))}
          <input value={form.reference} onChange={set('reference')} required maxLength={200} placeholder={t('adminRegWatch.f.referenceHint')} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.article'))}
          <input value={form.article} onChange={set('article')} maxLength={120} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.theme'))}
          <select value={form.theme} onChange={set('theme')}>
            {THEMES.map((key) => (
              <option key={key} value={key}>
                {t(`regWatch.themes.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.source'))}
          <select value={form.sourceId} onChange={set('sourceId')}>
            <option value="">{t('adminRegWatch.f.noSource')}</option>
            {sources.map((source) => (
              <option key={source.id} value={source.id}>
                {source.name} ({source.authority})
              </option>
            ))}
          </select>
        </label>
        <label className="regw-wide">
          {fieldLabel(t('adminRegWatch.f.sourceUrl'))}
          <input type="url" value={form.sourceUrl} onChange={set('sourceUrl')} placeholder="https://" maxLength={500} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.publishedOn'))}
          <DateInput value={form.publishedOn} onChange={set('publishedOn')} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.effectiveFrom'))}
          <DateInput value={form.effectiveFrom} onChange={set('effectiveFrom')} />
        </label>
        <label>
          {fieldLabel(t('adminRegWatch.f.effectiveTo'))}
          <DateInput value={form.effectiveTo} onChange={set('effectiveTo')} />
        </label>
        <label className="regw-wide">
          {fieldLabel(t('adminRegWatch.f.summary'))}
          <textarea value={form.summary} onChange={set('summary')} rows={6} required minLength={10} maxLength={5000} />
        </label>
      </div>
      <fieldset className="regw-fieldset">
        <legend>{fieldLabel(t('adminRegWatch.f.publics'))}</legend>
        <p className="regw-hint">{t('adminRegWatch.f.publicsHint')}</p>
        <div className="regw-picks">
          {PUBLICS.map((code) => (
            <label key={code} className={form.publics.includes(code) ? 'regw-pick is-on' : 'regw-pick'}>
              <input type="checkbox" checked={form.publics.includes(code)} onChange={() => toggle('publics', code)} />
              {fieldLabel(t(`business.org.publics.${code}`))}
            </label>
          ))}
        </div>
      </fieldset>
      <details className="regw-fieldset">
        <summary>{t('adminRegWatch.f.wilayas', { count: form.wilayas.length })}</summary>
        <p className="regw-hint">{t('adminRegWatch.f.wilayasHint')}</p>
        <div className="regw-picks regw-wilayas">
          {WILAYAS.map((name) => (
            <label key={name} className={form.wilayas.includes(name) ? 'regw-pick is-on' : 'regw-pick'}>
              <input type="checkbox" checked={form.wilayas.includes(name)} onChange={() => toggle('wilayas', name)} />
              {name}
            </label>
          ))}
        </div>
      </details>
      <details className="regw-fieldset">
        <summary>{t('adminRegWatch.f.conditions')}</summary>
        <p className="regw-hint">{t('adminRegWatch.f.conditionsHint')}</p>
        <div className="regw-picks">
          {['ifu', 'bnc', 'reel'].map((code) => (
            <label key={code} className={form.cRegimes.includes(code) ? 'regw-pick is-on' : 'regw-pick'}>
              <input type="checkbox" checked={form.cRegimes.includes(code)} onChange={() => toggle('cRegimes', code)} />
              {t(`adminRegWatch.f.regime.${code}`)}
            </label>
          ))}
        </div>
        <div className="regw-picks">
          {['production', 'btph_tourisme', 'autres'].map((code) => (
            <label key={code} className={form.cActivities.includes(code) ? 'regw-pick is-on' : 'regw-pick'}>
              <input type="checkbox" checked={form.cActivities.includes(code)} onChange={() => toggle('cActivities', code)} />
              {t(`adminRegWatch.f.activity.${code}`)}
            </label>
          ))}
        </div>
        <label className="field">
          {fieldLabel(t('adminRegWatch.f.minHeadcount'))}
          <input className="input" type="number" min="0" value={form.cMin} onChange={set('cMin')} />
        </label>
        <label className="field">
          {fieldLabel(t('adminRegWatch.f.maxHeadcount'))}
          <input className="input" type="number" min="0" value={form.cMax} onChange={set('cMax')} />
        </label>
      </details>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="inv-actions">
        <Button type="submit">{t('adminRegWatch.saveDraft')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('adminRegWatch.cancel')}
        </Button>
      </div>
    </form>
  );
}

function RuleDetail({ id, sources, onBack, onOpen }) {
  const { t, i18n } = useTranslation();
  const detail = useApi(`/admin/veille/regles/${id}`);
  const [editing, setEditing] = useState(false);
  const [message, setMessage] = useState(null);
  if (detail.status === 'loading' && !detail.data) return <LoadingState />;
  if (detail.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={detail.reload} />;
  const { rule, journal, cohort, changes, previous } = detail.data;
  if (editing) return <RuleForm rule={rule} sources={sources} onCancel={() => setEditing(false)} onSaved={() => (setEditing(false), detail.reload())} />;

  const date = (value) => (value ? formatDate(i18n.language, value) : '—');
  const shown = (field, value) => (value === null || value === undefined || value === '' ? '—' : field.startsWith('effective') ? date(value) : value);
  const CALLS = {
    soumettre: () => api.post(`/admin/veille/regles/${id}/soumettre`),
    approuver: (body) => api.post(`/admin/veille/regles/${id}/approuver`, body),
    rejeter: (body) => api.post(`/admin/veille/regles/${id}/rejeter`, body),
    publier: () => api.post(`/admin/veille/regles/${id}/publier`),
    retirer: (body) => api.post(`/admin/veille/regles/${id}/retirer`, body),
    version: () => api.post(`/admin/veille/regles/${id}/version`),
  };
  const act = async (path, body, okKey) => {
    setMessage(null);
    try {
      const result = await CALLS[path](body);
      setMessage({ kind: 'ok', text: t(okKey) });
      if (path === 'version') onOpen(result.rule.id);
      else detail.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: reasonText(t, err) });
    }
  };
  const withReason = (path, okKey) => {
    const reason = window.prompt(t('adminRegWatch.reasonPrompt'));
    if (reason && reason.trim().length >= 3) act(path, { reason: reason.trim() }, okKey);
  };
  const editable = ['draft', 'rejected'].includes(rule.status);

  return (
    <section className="regw-section">
      <Button type="button" variant="ghost" onClick={onBack}>
        <Undo2 size={16} aria-hidden="true" /> {t('adminRegWatch.back')}
      </Button>

      <article className="cms-card regw-detail">
        <div className="regw-detail-head">
          <span className={`regw-status status-${rule.status}`}>{t(`adminRegWatch.status.${rule.status}`)}</span>
          <span className="regw-key">
            {rule.ruleKey} · v{rule.version}
          </span>
          <span className="regw-key">{t(`regWatch.themes.${rule.theme}`)}</span>
        </div>
        <h2>{rule.title}</h2>
        <p className="regw-ref">
          {rule.reference}
          {rule.article ? ` · ${rule.article}` : ''}
        </p>
        <p className="regw-summary">{rule.summary}</p>
        <dl className="regw-facts">
          <div>
            <dt>{t('adminRegWatch.f.effectiveFrom')}</dt>
            <dd>{date(rule.effectiveFrom)}</dd>
          </div>
          <div>
            <dt>{t('adminRegWatch.f.effectiveTo')}</dt>
            <dd>{date(rule.effectiveTo)}</dd>
          </div>
          <div>
            <dt>{t('adminRegWatch.f.publics')}</dt>
            <dd>{rule.publics.length ? rule.publics.map((code) => t(`business.org.publics.${code}`)).join(', ') : t('adminRegWatch.everyPublic')}</dd>
          </div>
          <div>
            <dt>{t('adminRegWatch.f.wilayasShort')}</dt>
            <dd>{rule.wilayas.length ? rule.wilayas.join(', ') : t('adminRegWatch.wholeCountry')}</dd>
          </div>
          <div>
            <dt>{t('adminRegWatch.f.sourceUrl')}</dt>
            <dd>
              {rule.sourceUrl ? (
                <a href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {rule.source ? rule.source.name : rule.sourceUrl.replace(/^https?:\/\//, '').split('/')[0]} <ExternalLink size={13} aria-hidden="true" />
                </a>
              ) : (
                <span className="regw-missing">{t('adminRegWatch.noSourceYet')}</span>
              )}
              {/* R61-4 (MES-0645 to 0653; CAL-0244): the age of the source since its official check. */}
              <RuleSourceAge source={rule.source} />
            </dd>
          </div>
        </dl>
        {rule.rejectedReason && <Notice variant="action-needed">{t('adminRegWatch.rejectedBecause', { reason: rule.rejectedReason })}</Notice>}

        <ol className="regw-steps" aria-label={t('adminRegWatch.reviewSteps')}>
          <li className="is-done">
            <span>{t('adminRegWatch.steps.author')}</span>
            <strong>{rule.author.name ?? '—'}</strong>
          </li>
          <li className={rule.firstApprover ? 'is-done' : ''}>
            <span>{t('adminRegWatch.steps.validation')}</span>
            <strong>{rule.firstApprover ? `${rule.firstApprover.name} · ${date(rule.firstApprover.at)}` : '—'}</strong>
          </li>
          <li className={rule.publishedAt ? 'is-done' : ''}>
            <span>{t('adminRegWatch.steps.published')}</span>
            <strong>{rule.publishedAt ? date(rule.publishedAt) : '—'}</strong>
          </li>
        </ol>

        {['submitted', 'approved'].includes(rule.status) && (
          <p className="regw-cohort">
            <Globe size={16} aria-hidden="true" /> {t('adminRegWatch.cohort', { organisations: cohort.organisations, people: cohort.people })}
            {cohort.indeterminate > 0 && ` ${t('adminRegWatch.cohortIndeterminate', { count: cohort.indeterminate })}`}
          </p>
        )}

        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        <div className="inv-actions">
          {editable && (
            <>
              <Button type="button" variant="secondary" onClick={() => setEditing(true)}>
                {t('adminRegWatch.edit')}
              </Button>
              <Button type="button" onClick={() => act('soumettre', undefined, 'adminRegWatch.done.submitted')}>
                <Send size={16} aria-hidden="true" /> {t('adminRegWatch.submit')}
              </Button>
            </>
          )}
          {rule.status === 'submitted' && (
            <Button type="button" onClick={() => act('approuver', { comment: window.prompt(t('adminRegWatch.commentPrompt')) || null }, 'adminRegWatch.done.approved')}>
              <CheckCircle2 size={16} aria-hidden="true" /> {t('adminRegWatch.approve')}
            </Button>
          )}
          {['submitted', 'approved'].includes(rule.status) && (
            <Button type="button" variant="secondary" onClick={() => withReason('rejeter', 'adminRegWatch.done.rejected')}>
              <XCircle size={16} aria-hidden="true" /> {t('adminRegWatch.reject')}
            </Button>
          )}
          {rule.status === 'approved' && (
            <Button type="button" onClick={() => window.confirm(t('adminRegWatch.publishConfirm', { organisations: cohort.organisations })) && act('publier', undefined, 'adminRegWatch.done.published')}>
              <ShieldCheck size={16} aria-hidden="true" /> {t('adminRegWatch.publish')}
            </Button>
          )}
          {rule.status === 'published' && (
            <>
              <Button type="button" variant="secondary" onClick={() => act('version', undefined, 'adminRegWatch.done.versioned')}>
                <GitBranch size={16} aria-hidden="true" /> {t('adminRegWatch.newVersion')}
              </Button>
              <Button type="button" variant="ghost" onClick={() => withReason('retirer', 'adminRegWatch.done.withdrawn')}>
                {t('adminRegWatch.withdraw')}
              </Button>
            </>
          )}
        </div>
      </article>

      {previous && (
        <article className="cms-card">
          <h3>{t('adminRegWatch.changesFrom', { version: previous.version })}</h3>
          {changes.length === 0 ? (
            <p className="regw-hint">{t('adminRegWatch.noChange')}</p>
          ) : (
            <dl className="regw-diff">
              {changes.map((change) => (
                <div key={change.field}>
                  <dt>{t(`regWatch.fields.${change.field}`)}</dt>
                  <dd>
                    <del>{shown(change.field, change.before)}</del>
                    <ins>{shown(change.field, change.after)}</ins>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </article>
      )}

      <article className="cms-card">
        <h3>
          <History size={16} aria-hidden="true" /> {t('adminRegWatch.journal')}
        </h3>
        <ol className="regw-journal">
          {journal.map((entry) => (
            <li key={entry.id}>
              <time>{formatDate(i18n.language, entry.at)}</time> · <strong>{t(`adminRegWatch.actions.${entry.action}`, { count: Number(entry.comment) || 0 })}</strong> · {entry.actor ?? '—'}
              {entry.comment && entry.action !== 'notified' && <q>{entry.comment}</q>}
            </li>
          ))}
        </ol>
      </article>
    </section>
  );
}

// ---- sources ----------------------------------------------------------------------

function Sources() {
  const { t, i18n } = useTranslation();
  const list = useApi('/admin/veille/sources');
  const [form, setForm] = useState({ name: '', authority: '', url: 'https://', frequencyDays: 30 });
  const [message, setMessage] = useState(null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (list.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={list.reload} />;

  const run = async (action, okKey) => {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      list.reload();
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: reasonText(t, err) });
      return false;
    }
  };
  const add = async (event) => {
    event.preventDefault();
    if (await run(() => api.post('/admin/veille/sources', { ...form, frequencyDays: Number(form.frequencyDays) }), 'adminRegWatch.done.sourceAdded')) {
      setForm({ name: '', authority: '', url: 'https://', frequencyDays: 30 });
    }
  };

  return (
    <section className="regw-section">
      <Notice variant="info">{t('adminRegWatch.sourcesIntro')}</Notice>
      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}
      {list.data.sources.length === 0 ? (
        <p className="business-empty">{t('adminRegWatch.noSources')}</p>
      ) : (
        <ul className="regw-sources">
          {list.data.sources.map((source) => (
            <li key={source.id} className={source.stale ? 'is-stale' : ''}>
              <div>
                <strong>{source.name}</strong>
                <small>
                  {source.authority} · {t('adminRegWatch.every', { count: source.frequencyDays })} · {t('adminRegWatch.rulesCount', { count: source.rules })}
                </small>
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.url} <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
              <span className={source.stale ? 'regw-fresh is-stale' : 'regw-fresh'}>
                {source.lastCheckedAt ? t(source.stale ? 'adminRegWatch.staleSince' : 'adminRegWatch.checkedOn', { date: formatDate(i18n.language, source.lastCheckedAt), count: source.ageDays }) : t('adminRegWatch.neverChecked')}
              </span>
              <Button type="button" variant="secondary" onClick={() => run(() => api.post(`/admin/veille/sources/${source.id}/verification`), 'adminRegWatch.done.checked')}>
                <RefreshCw size={15} aria-hidden="true" /> {t('adminRegWatch.checkedToday')}
              </Button>
              {/* SRV-0015 (2026-12-24): the server's daily reading of the source. */}
              <span className="inv-muted" data-to-read={source.aRelire}>
                {source.aRelire
                  ? t('adminRegWatch.collect.changed', { date: formatDate(i18n.language, source.modifieeLe) })
                  : source.erreurCollecte
                    ? t('adminRegWatch.collect.failed', { error: source.erreurCollecte })
                    : source.collecteLe
                      ? t('adminRegWatch.collect.read', { date: formatDate(i18n.language, source.collecteLe) })
                      : t('adminRegWatch.collect.never')}
              </span>
              <Button type="button" variant="ghost" onClick={() => run(() => api.post(`/admin/veille/sources/${source.id}/collecte`), 'adminRegWatch.collect.done')}>
                {t('adminRegWatch.collect.now')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form className="cms-card regw-form" onSubmit={add}>
        <h3>{t('adminRegWatch.addSource')}</h3>
        <div className="regw-grid">
          <label>
            {fieldLabel(t('adminRegWatch.s.name'))}
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} maxLength={160} />
          </label>
          <label>
            {fieldLabel(t('adminRegWatch.s.authority'))}
            <input value={form.authority} onChange={(e) => setForm({ ...form, authority: e.target.value })} required minLength={2} maxLength={120} />
          </label>
          <label className="regw-wide">
            {fieldLabel(t('adminRegWatch.s.url'))}
            <input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} required pattern="https://.*" />
          </label>
          <label>
            {fieldLabel(t('adminRegWatch.s.frequency'))}
            <select value={form.frequencyDays} onChange={(e) => setForm({ ...form, frequencyDays: e.target.value })}>
              {FREQUENCIES.map((days) => (
                <option key={days} value={days}>
                  {t('adminRegWatch.every', { count: days })}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Button type="submit">{t('adminRegWatch.addSource')}</Button>
      </form>
    </section>
  );
}

// ---- bulletin ---------------------------------------------------------------------

function Bulletin() {
  const { t, i18n } = useTranslation();
  const draft = useApi('/admin/veille/bulletin');
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [picked, setPicked] = useState(null);
  const [query, setQuery] = useState('');
  const [message, setMessage] = useState(null);
  if (draft.status === 'loading' && !draft.data) return <LoadingState />;
  if (draft.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={draft.reload} />;
  const d = draft.data;
  const chosen = picked ?? d.rules.map((rule) => rule.id);

  const send = async (event) => {
    event.preventDefault();
    setMessage(null);
    if (!window.confirm(t('adminRegWatch.sendConfirm', { count: d.subscribers }))) return;
    try {
      const result = await api.post('/admin/veille/bulletin', { title, intro: intro || null, ruleIds: chosen });
      setMessage({ kind: 'ok', text: t('adminRegWatch.done.sent', { count: result.recipients }) });
      setTitle('');
      setIntro('');
      setPicked(null);
      draft.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: reasonText(t, err) });
    }
  };

  return (
    <section className="regw-section">
      <Notice variant="info">{t('adminRegWatch.bulletinIntro', { count: d.subscribers })}</Notice>
      {!d.mail && <Notice variant="action-needed">{t('adminRegWatch.errors.mailUnavailable')}</Notice>}
      {message && (
        <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
          {message.text}
        </p>
      )}
      <form className="cms-card regw-form" onSubmit={send}>
        <h3>
          <Mail size={16} aria-hidden="true" /> {t('adminRegWatch.newBulletin')}
        </h3>
        <p className="regw-hint">{d.since ? t('adminRegWatch.since', { date: formatDate(i18n.language, d.since) }) : t('adminRegWatch.sinceStart')}</p>
        {d.rules.length === 0 ? (
          <p className="business-empty">{t('adminRegWatch.nothingNew')}</p>
        ) : (
          <>
            {/* 22/12 (REC-178): the filter only hides rules on screen; what is ticked stays ticked. */}
            <label>
              {fieldLabel(t('adminRegWatch.search'))}
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={100} placeholder={t('adminRegWatch.searchHint')} />
            </label>
            <p className="regw-hint">{t('adminRegWatch.pickedCount', { count: chosen.length, total: d.rules.length })}</p>
            <ul className="regw-bulletin-rules">
              {d.rules.filter((rule) => matches(query, rule.title, rule.reference, t(`regWatch.themes.${rule.theme}`))).map((rule) => (
                <li key={rule.id}>
                  <label>
                    <input type="checkbox" checked={chosen.includes(rule.id)} onChange={() => setPicked(chosen.includes(rule.id) ? chosen.filter((x) => x !== rule.id) : [...chosen, rule.id])} />
                    <span>
                      <strong>{rule.title}</strong> · {fieldLabel(t(`regWatch.themes.${rule.theme}`))} · {rule.reference}
                    </span>
                  </label>
                  {/* R61-4 (MES-0651; CAL-0244): a rule whose source is out of date is shown as such before it goes out. */}
                  <RuleSourceAge source={rule.source} />
                </li>
              ))}
            </ul>
            <label>
              {fieldLabel(t('adminRegWatch.b.title'))}
              <input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={200} />
            </label>
            <label>
              {fieldLabel(t('adminRegWatch.b.intro'))}
              <textarea value={intro} onChange={(e) => setIntro(e.target.value)} rows={4} maxLength={2000} />
            </label>
            <Button type="submit" disabled={!d.mail || chosen.length === 0}>
              <Send size={16} aria-hidden="true" /> {t('adminRegWatch.send')}
            </Button>
          </>
        )}
      </form>
      {d.history.length > 0 && (
        <article className="cms-card">
          <h3>{t('adminRegWatch.sentBulletins')}</h3>
          <ul className="regw-journal">
            {d.history.map((b) => (
              <li key={b.id}>
                <time>{formatDate(i18n.language, b.sentAt)}</time> · <strong>{b.title}</strong> · {t('adminRegWatch.bulletinStats', { rules: b.rules, count: b.recipients })}
              </li>
            ))}
          </ul>
        </article>
      )}
    </section>
  );
}
