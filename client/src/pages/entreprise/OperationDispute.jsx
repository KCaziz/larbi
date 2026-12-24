import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// TST-00250 (2026-12-24): the dispute dossier of an operation — what is contested, the claim, the follow-up and the outcome.
// A dispute states a claim, never a payment: nothing is booked from here.
const KINDS = ['quality', 'delay', 'payment', 'customs', 'other'];

export default function OperationDispute({ op, write }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`dispute.${key}`, options);
  const list = useApi(`/fin/entreprise/operations/${op.id}/litiges`);
  const [form, setForm] = useState({ kind: 'quality', subject: '', amount: '', note: '' });
  const [follow, setFollow] = useState({});
  const [error, setError] = useState(null);
  const base = `/fin/entreprise/operations/${op.id}/litiges`;
  const money = (v, currency) => formatMoney(i18n.language, v, currency ?? op.currency);
  const act = async (work, after) => {
    setError(null);
    try {
      await work();
      after?.();
      list.reload();
    } catch (err) {
      setError(k(`error.${err.details?.reason ?? 'generic'}`, { defaultValue: k('error.generic') }));
    }
  };
  const open = (e) => {
    e.preventDefault();
    const claimed = form.amount.trim() ? toMinorUnits(form.amount, op.currency) : null;
    return act(() => api.post(base, { kind: form.kind, subject: form.subject, ...(claimed ? { amountClaimed: claimed, currency: op.currency } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) }), () => setForm({ kind: 'quality', subject: '', amount: '', note: '' }));
  };
  const rows = list.data?.litiges ?? [];
  return (
    <section data-dispute={rows.length} aria-labelledby={`dispute-${op.id}`}>
      <h4 id={`dispute-${op.id}`}>{k('title')}</h4>
      {rows.length === 0 && <p className="inv-muted">{k('none')}</p>}
      <ul>
        {rows.map((d) => {
          const f = follow[d.id] ?? { note: '', outcome: '', settled: '' };
          const set = (patch) => setFollow((p) => ({ ...p, [d.id]: { ...f, ...patch } }));
          return (
            <li key={d.id} data-dispute-status={d.statut}>
              <strong>{d.objet}</strong> · {k(`kinds.${d.nature}`)} · {k(`statuses.${d.statut}`)} · {formatDate(i18n.language, d.ouvertLe)}
              {d.montantReclame !== null && ` · ${k('claimed', { amount: money(d.montantReclame, d.devise) })}`}
              {d.termine && ` · ${k('outcome', { text: d.issue })}${d.montantRegle !== null ? ` (${money(d.montantRegle, d.devise)})` : ''}`}
              <ul className="inv-muted">{d.suivi.map((s, i) => <li key={i}>{formatDate(i18n.language, s.at)} — {s.text}</li>)}</ul>
              {write && !d.termine && (
                <div className="inv-line">
                  <label>{fieldLabel(k('note'))}<input value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
                  <Button type="button" variant="ghost" disabled={!f.note.trim()} onClick={() => act(() => api.put(`${base}/${d.id}`, { note: f.note.trim() }), () => set({ note: '' }))}>{k('addNote')}</Button>
                  {d.statut === 'open' && <Button type="button" variant="ghost" onClick={() => act(() => api.put(`${base}/${d.id}`, { status: 'negotiation' }))}>{k('negotiate')}</Button>}
                  <label>{fieldLabel(k('outcomeField'))}<input value={f.outcome} onChange={(e) => set({ outcome: e.target.value })} /></label>
                  <label>{fieldLabel(k('settledField', { currency: op.currency }))}<input inputMode="decimal" value={f.settled} onChange={(e) => set({ settled: e.target.value })} /></label>
                  <Button type="button" variant="ghost" disabled={!f.outcome.trim()} onClick={() => act(() => api.put(`${base}/${d.id}`, { status: 'resolved', outcome: f.outcome.trim(), ...(f.settled.trim() ? { settledAmount: toMinorUnits(f.settled, op.currency, { allowZero: true }) } : {}) }))}>{k('resolve')}</Button>
                  <Button type="button" variant="ghost" disabled={!f.outcome.trim()} onClick={() => act(() => api.put(`${base}/${d.id}`, { status: 'closed', outcome: f.outcome.trim() }))}>{k('close')}</Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {write && (
        <form onSubmit={open} className="inv-line">
          <label>{fieldLabel(k('kind'))}
            <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>{KINDS.map((x) => <option key={x} value={x}>{k(`kinds.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('subject'))}<input required value={form.subject} onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))} /></label>
          <label>{fieldLabel(k('amount', { currency: op.currency }))}<input inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('firstNote'))}<input value={form.note} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} /></label>
          <Button type="submit">{k('open')}</Button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="inv-muted">{k('footnote')}</p>
    </section>
  );
}
