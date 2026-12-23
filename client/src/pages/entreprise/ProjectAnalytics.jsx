import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Split } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { useKeptFilters } from '../../lib/useKeptFilters.js';

// test.txt V2-T (2026-12-23) — the analytic allocation of existing invoices and payments. The allocations of a source never
// exceed its amount; the same key replays the same result; a correction is a reversal that keeps the row. No accounting
// entry is created from here.

export default function ProjectAnalytics({ project, base, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectAnalytics.${key}`, options);
  const view = useApi(`${base}/analytique`);
  const documents = useApi('/fin/entreprise/documents');
  const empty = { source: '', amount: '', note: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const [reasons, setReasons] = useState({});
  const kept = useKeptFilters(`fincludia.projet.analytique.${project.id}`, { status: 'all', kind: 'all' });
  const data = view.data;
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  const canManage = project.acces === 'manage';
  if (!data) return null;
  const money = (minor, currency = data.devise) => formatAmount(i18n.language, minor, currency);
  const docs = (documents.data?.documents ?? []).filter((d) => ['invoice', 'credit_note'].includes(d.docType ?? 'invoice') && d.state !== 'draft');
  const submit = async (e) => {
    e.preventDefault();
    const row = { importKey: key, sourceKind: 'document', sourceId: form.source, amount: Math.round(Number(String(form.amount).replace(',', '.')) * 100), ...(form.note.trim() ? { note: form.note.trim() } : {}) };
    if (await run(() => api.post(`${base}/analytique/import`, { rows: [row] }), 'business.projectAnalytics.saved')) {
      setForm(empty);
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  const reverse = async (id) => {
    const reason = (reasons[id] ?? '').trim();
    if (await run(() => api.post(`${base}/analytique/${id}/corriger`, { reason }, { idempotencyKey: newIdempotencyKey() }), 'business.projectAnalytics.reversed')) view.reload();
  };
  const totals = data.totaux;
  const shown = data.allocations.filter((a) => (kept.filters.status === 'all' || a.statut === kept.filters.status) && (kept.filters.kind === 'all' || a.source.type === kept.filters.kind));
  return (
    <div className="dia-shares" id="project-analytics">
      <h3 className="pilot-subtitle">
        <Split size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <p className="inv-muted" data-allocated-total={totals.total}>
        {k('totals', { total: money(totals.total), lines: totals.lignes, reversed: totals.corrigees })}
        {Object.entries(totals.autresDevises).map(([cur, amount]) => ` · ${money(amount, cur)}`).join('')}
      </p>
      {data.allocations.length > 0 && (
        <div className="business-form-row" data-allocation-filters={`${kept.filters.status}/${kept.filters.kind}`}>
          <label>
            {fieldLabel(k('filter.status'))}
            <select value={kept.filters.status} onChange={(e) => kept.set('status', e.target.value)}>
              <option value="all">{k('filter.all')}</option>
              {['active', 'reversed'].map((s) => <option key={s} value={s}>{k(`status.${s}`)}</option>)}
            </select>
          </label>
          <label>
            {fieldLabel(k('filter.kind'))}
            <select value={kept.filters.kind} onChange={(e) => kept.set('kind', e.target.value)}>
              <option value="all">{k('filter.all')}</option>
              {['document', 'payment'].map((s) => <option key={s} value={s}>{k(`kind.${s}`)}</option>)}
            </select>
          </label>
          {kept.changed && <Button type="button" variant="ghost" onClick={kept.reset}>{k('filter.reset')}</Button>}
        </div>
      )}
      {data.allocations.length > 0 && shown.length === 0 && <p className="inv-muted">{k('filter.empty')}</p>}
      {shown.map((a) => (
        <div key={a.id} data-allocation={a.id} className="business-card">
          <p>
            <strong>{a.source.libelle ?? a.source.id}</strong> · {k(`kind.${a.source.type}`)} · {money(a.montant, a.devise)} · {k(`status.${a.statut}`)}
          </p>
          {a.note && <p className="inv-muted">{a.note}</p>}
          {a.motifCorrection && <p className="inv-muted">{k('reversedBecause', { reason: a.motifCorrection })}</p>}
          {a.statut === 'active' && canManage && (
            <div className="business-form-row">
              <label>{fieldLabel(k('field.reason'))}<input maxLength={300} value={reasons[a.id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [a.id]: e.target.value }))} /></label>
              <Button type="button" variant="ghost" onClick={() => reverse(a.id)}>{k('reverse')}</Button>
            </div>
          )}
        </div>
      ))}
      {canWrite && (
        <form onSubmit={submit} className="business-form">
          <h4>{k('newTitle')}</h4>
          <div className="business-form-row">
            <label>
              {fieldLabel(k('field.source'))}
              <select required value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}>
                <option value="">—</option>
                {docs.map((d) => <option key={d.id} value={d.id}>{d.number ?? d.id} — {d.label ?? ''}</option>)}
              </select>
            </label>
            <label>{fieldLabel(k('field.amount'))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} /></label>
            <label>{fieldLabel(`${k('field.note')} (${k('optional')})`)}<input maxLength={300} value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} /></label>
          </div>
          <Button type="submit">{k('allocate')}</Button>
        </form>
      )}
    </div>
  );
}
