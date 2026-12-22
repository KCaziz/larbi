import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ExternalLink, FilePlus2, Send, ShieldCheck, Undo2, XCircle } from 'lucide-react';
import { api, errorKey } from '../../../lib/api.js';
import { useApi } from '../../../lib/useApi.js';
import { formatDate } from '../../../lib/format.js';
import Button from '../../../components/ui/Button.jsx';
import DateInput from '../../../components/ui/DateInput.jsx';
import ErrorState from '../../../components/ui/ErrorState.jsx';
import LoadingState from '../../../components/ui/LoadingState.jsx';
import PageToolbar from '../../../components/cms/PageToolbar.jsx';
import '../../entreprise/Business.css';
import { fieldLabel } from '../../../lib/fieldLabel.jsx';

// R60-5 (SRV-0019, 0034, 0056, 0095, 0111, 0128, 0149, 0192) — the regulatory values as dated versions: a project, its legal
// review, its approval and its publication, each step by its own person and kept with its comment; a published version can be
// rolled back with a reason, and the previous one applies again. Nothing is applied before it is published.
const STEPS_OF = {
  draft: ['submit'],
  review: ['review', 'reject'],
  reviewed: ['approve', 'reject'],
  approved: ['publish', 'reject'],
  published: ['rollback'],
};
const ICONS = { submit: Send, review: ShieldCheck, approve: CheckCircle2, publish: CheckCircle2, reject: XCircle, rollback: Undo2 };
const NEEDS_REASON = ['reject', 'rollback'];

function Versions({ param }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`/admin/regulatory-params/${param.key}/versions`);
  const [form, setForm] = useState({ value: '', effectiveFrom: '', sourceRef: '', source: '', note: '' });
  const [comment, setComment] = useState({});
  const [error, setError] = useState(null);
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  if (!list.data) return null;
  const name = (id) => (id ? (list.data.noms?.[id] ?? '—') : '—');
  const fail = (err) => {
    const reason = err?.details?.reason;
    setError(reason ? t(`adminRegVersions.errors.${reason}`, { defaultValue: t(errorKey(err)) }) : t(errorKey(err)));
  };
  const create = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      await api.post(`/admin/regulatory-params/${param.key}/versions`, {
        value: form.value.trim(),
        effectiveFrom: form.effectiveFrom,
        ...(form.sourceRef.trim() ? { sourceRef: form.sourceRef.trim() } : {}),
        ...(form.source.trim() ? { source: form.source.trim() } : {}),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      });
      setForm({ value: '', effectiveFrom: '', sourceRef: '', source: '', note: '' });
      list.reload();
    } catch (err) {
      fail(err);
    }
  };
  const move = async (version, step) => {
    setError(null);
    try {
      await api.post(`/admin/regulatory-params/${param.key}/versions/${version.id}/${step}`, { comment: comment[version.id]?.trim() || null });
      setComment((c) => ({ ...c, [version.id]: '' }));
      list.reload();
    } catch (err) {
      fail(err);
    }
  };

  return (
    <div className="trade-details">
      <p className="inv-muted">{t('adminRegVersions.inForce', { value: list.data.valeurEnVigueur ?? t('adminRegVersions.none') })}</p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {list.data.versions.length === 0 ? (
        <p className="business-empty">{t('adminRegVersions.noVersion')}</p>
      ) : (
        <ul className="business-late">
          {list.data.versions.map((v) => (
            <li key={v.id}>
              <span className="business-late-label">
                <strong>{t('adminRegVersions.versionLine', { version: v.version, date: formatDate(i18n.language, v.effectiveFrom) })}</strong> · {t(`adminRegVersions.statuses.${v.status}`)}
                {v.validationUnique && <span className="label-tag">{t('adminRegVersions.single')}</span>}
                <br />
                {v.value}
                {v.sourceRef && (
                  <>
                    <br />
                    {t('adminRegVersions.officialText', { ref: v.sourceRef })}
                  </>
                )}
                {v.source && (
                  <>
                    {' '}
                    <a href={v.source} target="_blank" rel="noreferrer">
                      {t('adminRegVersions.source')} <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </>
                )}
                <br />
                <span className="inv-muted">
                  {t('adminRegVersions.people', { author: name(v.authorId), reviewer: name(v.reviewerId), approver: name(v.approverId), publisher: name(v.publisherId) })}
                </span>
                {v.rejectedReason && (
                  <>
                    <br />
                    {t('adminRegVersions.rejected', { reason: v.rejectedReason })}
                  </>
                )}
                {v.rollbackReason && (
                  <>
                    <br />
                    {t('adminRegVersions.rolledBack', { reason: v.rollbackReason })}
                  </>
                )}
              </span>
              {(STEPS_OF[v.status] ?? []).length > 0 && (
                <span className="business-actions">
                  <label>
                    {fieldLabel(t('adminRegVersions.comment'))}
                    <input value={comment[v.id] ?? ''} maxLength={500} onChange={(e) => setComment((c) => ({ ...c, [v.id]: e.target.value }))} />
                  </label>
                  {STEPS_OF[v.status].map((step) => {
                    const Icon = ICONS[step];
                    return (
                      <Button key={step} type="button" variant="secondary" disabled={NEEDS_REASON.includes(step) && (comment[v.id] ?? '').trim().length < 5} onClick={() => move(v, step)}>
                        <Icon size={14} aria-hidden="true" /> {t(`adminRegVersions.steps.${step}`)}
                      </Button>
                    );
                  })}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="business-form" onSubmit={create} aria-label={t('adminRegVersions.newTitle')}>
        <h3>
          <FilePlus2 size={16} aria-hidden="true" /> {t('adminRegVersions.newTitle')}
        </h3>
        <label>
          {fieldLabel(t(`adminRegVersions.value.${param.kind}`))}
          <input value={form.value} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('adminRegVersions.effectiveFrom'))}
          <DateInput value={form.effectiveFrom} onChange={(e) => setForm((f) => ({ ...f, effectiveFrom: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('adminRegVersions.sourceRef'))}
          <input value={form.sourceRef} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, sourceRef: e.target.value }))} />
        </label>
        <label>
          {fieldLabel(t('adminRegVersions.sourceUrl'))}
          <input type="url" value={form.source} maxLength={300} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))} />
        </label>
        <label>
          {fieldLabel(t('adminRegVersions.note'))}
          <input value={form.note} maxLength={500} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </label>
        <Button type="submit">{t('adminRegVersions.create')}</Button>
      </form>
    </div>
  );
}

export default function RegulatoryVersionsPage() {
  const { t } = useTranslation();
  const params = useApi('/admin/regulatory-params');
  const [open, setOpen] = useState(null);
  if (params.status === 'loading' && !params.data) return <LoadingState />;
  if (!params.data) return <ErrorState message={t('state.loadError')} onRetry={params.reload} />;
  return (
    <>
      <PageToolbar title={t('adminRegVersions.title')} subtitle={t('adminRegVersions.intro')} />
      <ul className="business-late">
        {params.data.params.map((p) => (
          <li key={p.key}>
            <span className="business-late-label">
              <strong>{t(`admin.regulatory.params.${p.key}.name`, { defaultValue: p.key })}</strong> · {t(`admin.regulatory.groups.${p.group}`)}
            </span>
            <Button type="button" variant="ghost" aria-expanded={open === p.key} onClick={() => setOpen(open === p.key ? null : p.key)}>
              {t(open === p.key ? 'adminRegVersions.hide' : 'adminRegVersions.show')}
            </Button>
            {open === p.key && <Versions param={p} />}
          </li>
        ))}
      </ul>
    </>
  );
}
