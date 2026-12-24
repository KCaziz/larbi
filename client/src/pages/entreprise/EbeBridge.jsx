import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Plus, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// IND-0389 « EBITDA reconstitué » — the bridge from the EBE of the books to the reconstituted figure. A restatement is
// declared with its reason (and its evidence, if it has one) and counts only once ANOTHER person has approved it.
// Nothing is restated by itself; a proposed or refused restatement is shown and never counted.

const blank = { label: '', direction: 'add', amount: '', justification: '', proofRef: '' };

export default function EbeBridge({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.ledger.ebe.${key}`, options);
  const [year, setYear] = useState(new Date().getUTCFullYear());
  const [form, setForm] = useState(blank);
  const view = useApi(`/fin/entreprise/compta/retraitements-ebe?year=${year}`);
  const data = view.data;
  const money = (v) => formatAmount(i18n.language, v, business.currency);
  const write = can('ledger.write');
  const approve = can('validation.approve');
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };
  const submit = async (e) => {
    e.preventDefault();
    const minor = toMinorUnits(form.amount, business.currency);
    if (minor === null || minor === undefined || minor <= 0) return;
    const body = { year, label: form.label, amount: form.direction === 'deduct' ? -minor : minor, justification: form.justification, ...(form.proofRef.trim() ? { proofRef: form.proofRef.trim() } : {}) };
    const done = await act(() => api.post('/fin/entreprise/compta/retraitements-ebe', body, { idempotencyKey: newIdempotencyKey() }), 'business.ledger.ebe.saved');
    if (done) setForm(blank);
  };
  const decide = (id, decision) => act(() => api.post(`/fin/entreprise/compta/retraitements-ebe/${id}/decision`, { decision }), decision === 'approve' ? 'business.ledger.ebe.approved' : 'business.ledger.ebe.rejected');

  return (
    <section className="ledger-ebe" id="ledger-ebe" aria-labelledby="ledger-ebe-title">
      <h3 id="ledger-ebe-title" className="pilot-subtitle">{k('title')}</h3>
      <p className="inv-muted inv-note">{k('intro')}</p>
      <label className="pilot-inline">
        {fieldLabel(k('year'))}
        <input type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} />
      </label>
      {view.status === 'loading' && !data ? (
        <LoadingState />
      ) : !data ? null : (
        <>
          <table className="ledger-table">
            <caption>{k('bridge')}</caption>
            <tbody>
              <tr>
                <th scope="row">{k('ebe')}</th>
                <td>{data.ebe === null ? k('unknown') : money(data.ebe)}</td>
              </tr>
              <tr>
                <th scope="row">{k('approvedTotal')}</th>
                <td>{money(data.totalApprouve)}</td>
              </tr>
              <tr className="ledger-total" data-ebe="reconstituted">
                <th scope="row">{k('reconstituted')}</th>
                <td>{data.ebeReconstitue === null ? k('unknown') : money(data.ebeReconstitue)}</td>
              </tr>
            </tbody>
          </table>
          {data.ebe === null && <Notice variant="info">{k('noEntries')}</Notice>}
          {data.enAttente > 0 && <p className="business-document-warning">{k('waiting', { count: data.enAttente })}</p>}
          {data.retraitements.length === 0 ? (
            <p className="business-empty">{k('none')}</p>
          ) : (
            <table className="ledger-table">
              <thead>
                <tr>
                  <th scope="col">{k('label')}</th>
                  <th scope="col">{k('amount')}</th>
                  <th scope="col">{k('reason')}</th>
                  <th scope="col">{k('status')}</th>
                  <th scope="col">{k('decide')}</th>
                </tr>
              </thead>
              <tbody>
                {data.retraitements.map((a) => (
                  <tr key={a.id} data-adjustment={a.status}>
                    <td>{a.label}</td>
                    <td>{money(a.amount)}</td>
                    <td>
                      {a.justification}
                      {a.proofRef ? ` · ${a.proofRef}` : ''}
                    </td>
                    <td>
                      {k(`state.${a.status}`)}
                      {a.selfApproved ? ` · ${k('selfApproved')}` : ''}
                    </td>
                    <td>
                      {a.status === 'proposed' && approve ? (
                        <span className="inv-actions">
                          <Button type="button" variant="ghost" onClick={() => decide(a.id, 'approve')}>
                            <Check size={16} aria-hidden="true" />
                            {k('approve')}
                          </Button>
                          <Button type="button" variant="ghost" onClick={() => decide(a.id, 'reject')}>
                            <X size={16} aria-hidden="true" />
                            {k('reject')}
                          </Button>
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {write && (
            <form className="inv-form" onSubmit={submit} aria-label={k('formTitle')}>
              <label>
                {fieldLabel(k('label'))}
                <input required maxLength={160} value={form.label} onChange={(e) => setForm((p) => ({ ...p, label: e.target.value }))} />
              </label>
              <label>
                {fieldLabel(k('direction'))}
                <select value={form.direction} onChange={(e) => setForm((p) => ({ ...p, direction: e.target.value }))}>
                  <option value="add">{k('add')}</option>
                  <option value="deduct">{k('deduct')}</option>
                </select>
              </label>
              <AmountField id="ebe-amount" label={k('amount')} currency={business.currency} value={form.amount} onChange={(v) => setForm((p) => ({ ...p, amount: v }))} required />
              <label>
                {fieldLabel(k('reason'))}
                <input required minLength={5} maxLength={400} value={form.justification} onChange={(e) => setForm((p) => ({ ...p, justification: e.target.value }))} />
              </label>
              <label>
                {fieldLabel(`${k('proof')} (${t('fincludia.optional')})`)}
                <input maxLength={160} value={form.proofRef} onChange={(e) => setForm((p) => ({ ...p, proofRef: e.target.value }))} />
              </label>
              <Button type="submit">
                <Plus size={16} aria-hidden="true" />
                {k('submit')}
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
