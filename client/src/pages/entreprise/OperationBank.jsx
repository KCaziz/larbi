import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// TST-00198, TST-00199 (2026-12-24): the bank file of an operation — its domiciliation and its payment guarantees.
// The bank's paper is recorded here: nothing is booked and no payment is moved. Default rules, to confirm.
const KINDS = ['domiciliation', 'documentary_credit', 'documentary_collection', 'bank_guarantee', 'advance_payment'];

export default function OperationBank({ op, write }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`bankFile.${key}`, options);
  const list = useApi(`/fin/entreprise/operations/${op.id}/banque`);
  const [form, setForm] = useState({ kind: 'domiciliation', bank: '', amount: '', expiresAt: '', note: '' });
  const [step, setStep] = useState({});
  const [error, setError] = useState(null);
  const base = `/fin/entreprise/operations/${op.id}/banque`;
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
  const create = (e) => {
    e.preventDefault();
    const amount = form.amount.trim() ? toMinorUnits(form.amount, op.currency) : null;
    return act(
      () => api.post(base, { kind: form.kind, bank: form.bank.trim(), ...(amount ? { amount, currency: op.currency } : {}), ...(form.expiresAt ? { expiresAt: form.expiresAt.slice(0, 10) } : {}), ...(form.note.trim() ? { note: form.note.trim() } : {}) }),
      () => setForm({ kind: form.kind, bank: '', amount: '', expiresAt: '', note: '' }),
    );
  };
  const data = list.data;
  const rows = data?.elements ?? [];
  return (
    <section data-bank={rows.length} aria-labelledby={`bank-${op.id}`}>
      <h4 id={`bank-${op.id}`}>{k('title')}</h4>
      {rows.length === 0 && <p className="inv-muted">{k('none')}</p>}
      {data && (data.echus > 0 || data.bientot > 0) && (
        <p className="business-document-warning" role="status">
          {data.echus > 0 && k('lateCount', { count: data.echus })} {data.bientot > 0 && k('soonCount', { count: data.bientot, days: data.seuilJours })}
        </p>
      )}
      {data?.couvert?.length > 0 && <p className="inv-muted">{k('covered', { amounts: data.couvert.map((c) => money(c.montant, c.devise)).join(' · ') })}</p>}
      <ul>
        {rows.map((r) => {
          const s = step[r.id] ?? { reference: '' };
          const set = (patch) => setStep((p) => ({ ...p, [r.id]: { ...s, ...patch } }));
          return (
            <li key={r.id} data-bank-status={r.statut}>
              <strong>{k(`kinds.${r.nature}`)}</strong> · {r.banque} · {k(`statuses.${r.statut}`)}
              {r.reference && ` · ${k('referenceIs', { reference: r.reference })}`}
              {r.montant !== null && ` · ${money(r.montant, r.devise)}`}
              {r.echeance && ` · ${k('expiresOn', { date: formatDate(i18n.language, r.echeance) })}`}
              {r.echu && <strong> · {k('late')}</strong>}
              {r.bientot && <span> · {k('soon', { days: r.joursRestants })}</span>}
              {write && !r.termine && (
                <div className="inv-line">
                  {r.statut === 'requested' && (
                    <>
                      <label>{fieldLabel(k('reference'))}<input value={s.reference} onChange={(e) => set({ reference: e.target.value })} /></label>
                      <Button type="button" variant="ghost" disabled={!s.reference.trim()} onClick={() => act(() => api.put(`${base}/${r.id}`, { status: 'issued', reference: s.reference.trim() }))}>{k('markIssued')}</Button>
                      <Button type="button" variant="ghost" onClick={() => act(() => api.put(`${base}/${r.id}`, { status: 'cancelled' }))}>{k('cancel')}</Button>
                    </>
                  )}
                  {r.statut === 'issued' && (
                    <>
                      {r.nature !== 'domiciliation' && <Button type="button" variant="ghost" onClick={() => act(() => api.put(`${base}/${r.id}`, { status: 'used' }))}>{k('markUsed')}</Button>}
                      <Button type="button" variant="ghost" onClick={() => act(() => api.put(`${base}/${r.id}`, { status: 'released' }))}>{k('markReleased')}</Button>
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {write && (
        <form onSubmit={create} className="inv-line">
          <label>{fieldLabel(k('kind'))}
            <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>{KINDS.map((x) => <option key={x} value={x}>{k(`kinds.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('bank'))}<input required value={form.bank} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bank: e.target.value }))} /></label>
          <label>{fieldLabel(form.kind === 'domiciliation' ? k('amountOptional', { currency: op.currency }) : k('amount', { currency: op.currency }))}<input inputMode="decimal" required={form.kind !== 'domiciliation'} value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('expiry'))}<DateInput value={form.expiresAt} onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('note'))}<input value={form.note} maxLength={300} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} /></label>
          <Button type="submit">{k('create')}</Button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="inv-muted">{k('footnote')}</p>
    </section>
  );
}
