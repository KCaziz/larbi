import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Landmark, Plus } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// ECR-0103 « Dette et couverture » (2026-12-09, R41-04): the loans, leasing and overdrafts the organisation
// declares from its contracts — what remains owed, the instalments of the coming 12 months, and their coverage
// by what the activity really brought in. FINCLUDIA lends nothing.

const KINDS = ['loan', 'leasing', 'overdraft', 'other'];
const FREQUENCIES = ['monthly', 'quarterly', 'yearly'];
const iso = (date) => new Date(`${date}T00:00:00.000Z`).toISOString();

export function DebtSection({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const board = useApi('/fin/entreprise/dettes');
  const write = can('debt.write');
  const reload = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) board.reload();
    return done;
  };
  const v = board.data;
  const money = (value) => formatAmount(i18n.language, value, business.currency);

  return (
    <section aria-labelledby="business-debts">
      <h2 id="business-debts">
        <Landmark size={18} aria-hidden="true" /> {t('business.debt.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.debt.intro')}</p>
      {board.status === 'loading' && !v ? (
        <LoadingState />
      ) : (
        v && (
          <>
            <div className="fin-figure-grid">
              <FigureCard label={t('business.debt.total')} answer={v.detteFinanciere} />
              <FigureCard label={t('business.debt.due12')} answer={v.echeances12Mois} />
              <FigureCard label={t('business.debt.coverage')} answer={v.couvertureDette}>
                <p className="fin-hint">{t('business.debt.coverageHint')}</p>
              </FigureCard>
            </div>
            {write && <NewLoan business={business} run={reload} />}
            {v.emprunts.length === 0 ? (
              <p className="business-empty">{t('business.debt.none')}</p>
            ) : (
              <ul className="business-documents">
                {v.emprunts.map((loan) => (
                  <li key={loan.id} className="business-document">
                    <div className="business-document-head">
                      <span className="inv-badge">{t(`business.debt.kinds.${loan.kind}`)}</span>
                      <strong>{loan.label}</strong>
                      <span className="inv-muted">{loan.lender}</span>
                      <span className="business-document-state">{t(`business.debt.statuses.${loan.status}`)}</span>
                    </div>
                    <p className="inv-muted inv-note">
                      {t('business.debt.line', {
                        outstanding: money(loan.outstanding),
                        principal: money(loan.principal),
                        installment: money(loan.installment),
                        frequency: t(`business.debt.frequencies.${loan.frequency}`),
                        end: formatDate(i18n.language, loan.endAt),
                      })}
                      {loan.ratePct !== null && ` · ${t('business.debt.rate', { rate: loan.ratePct })}`}
                      {loan.status === 'active' && ` · ${t('business.debt.next', { count: loan.prochaines.count, amount: money(loan.prochaines.amount) })}`}
                    </p>
                    {loan.guarantee && <p className="inv-muted inv-note">{t('business.debt.guaranteeLine', { guarantee: loan.guarantee })}</p>}
                    {write && loan.status === 'active' && <LoanUpdate loan={loan} business={business} run={reload} />}
                  </li>
                ))}
              </ul>
            )}
          </>
        )
      )}
    </section>
  );
}

function NewLoan({ business, run }) {
  const { t } = useTranslation();
  const empty = { kind: 'loan', lender: '', label: '', principal: '', outstanding: '', installment: '', frequency: 'monthly', ratePct: '', startAt: '', endAt: '', guarantee: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey);
  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const currency = business.currency;

  return (
    <form
      className="business-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = {
          kind: form.kind,
          lender: form.lender.trim(),
          label: form.label.trim(),
          principal: toMinorUnits(form.principal, currency),
          outstanding: toMinorUnits(form.outstanding, currency, { allowZero: true }),
          installment: toMinorUnits(form.installment, currency, { allowZero: true }),
          frequency: form.frequency,
          ...(form.ratePct !== '' ? { ratePct: Number(form.ratePct) } : {}),
          startAt: iso(form.startAt),
          endAt: iso(form.endAt),
          ...(form.guarantee.trim() ? { guarantee: form.guarantee.trim() } : {}),
        };
        if (await run(() => api.post('/fin/entreprise/dettes', body, { idempotencyKey: key }), 'business.debt.created')) {
          setKey(newIdempotencyKey());
          setForm(empty);
        }
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.debt.kind'))}
          <select value={form.kind} onChange={set('kind')}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`business.debt.kinds.${k}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('business.debt.label'))}
          <input id="loan-label" value={form.label} onChange={set('label')} maxLength={160} required />
        </label>
        <label>
          {fieldLabel(t('business.debt.lender'))}
          <input id="loan-lender" value={form.lender} onChange={set('lender')} maxLength={160} required />
        </label>
      </div>
      <div className="business-form-row">
        <AmountField id="loan-principal" label={t('business.debt.principal')} currency={currency} value={form.principal} onChange={(v) => setForm((p) => ({ ...p, principal: v }))} required />
        <AmountField id="loan-outstanding" label={t('business.debt.outstanding')} currency={currency} value={form.outstanding} onChange={(v) => setForm((p) => ({ ...p, outstanding: v }))} required />
        <AmountField id="loan-installment" label={t('business.debt.installment')} currency={currency} value={form.installment} onChange={(v) => setForm((p) => ({ ...p, installment: v }))} required />
        <label>
          {fieldLabel(t('business.debt.frequency'))}
          <select value={form.frequency} onChange={set('frequency')}>
            {FREQUENCIES.map((f) => (
              <option key={f} value={f}>
                {t(`business.debt.frequencies.${f}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.debt.ratePct'))}
          <input type="number" min="0" max="100" step="0.01" value={form.ratePct} onChange={set('ratePct')} />
        </label>
        <label>
          {fieldLabel(t('business.debt.startAt'))}
          <DateInput value={form.startAt} onChange={set('startAt')} required />
        </label>
        <label>
          {fieldLabel(t('business.debt.endAt'))}
          <DateInput value={form.endAt} onChange={set('endAt')} required />
        </label>
        <label>
          {fieldLabel(t('business.debt.guarantee'))}
          <input value={form.guarantee} onChange={set('guarantee')} maxLength={300} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        <Plus size={16} aria-hidden="true" />
        {t('business.debt.create')}
      </Button>
    </form>
  );
}

function LoanUpdate({ loan, business, run }) {
  const { t } = useTranslation();
  const [outstanding, setOutstanding] = useState('');
  return (
    <div className="business-form-row">
      <AmountField id={`loan-out-${loan.id}`} label={t('business.debt.newOutstanding')} currency={business.currency} value={outstanding} onChange={setOutstanding} />
      <Button
        type="button"
        variant="ghost"
        disabled={outstanding === ''}
        onClick={() => run(() => api.put(`/fin/entreprise/dettes/${loan.id}`, { outstanding: toMinorUnits(outstanding, business.currency, { allowZero: true }), version: loan.version }), 'business.debt.updated').then((ok) => ok && setOutstanding(''))}
      >
        {t('business.debt.update')}
      </Button>
      <Button type="button" variant="ghost" onClick={() => run(() => api.put(`/fin/entreprise/dettes/${loan.id}`, { status: 'repaid', version: loan.version }), 'business.debt.repaidOk')}>
        {t('business.debt.markRepaid')}
      </Button>
    </div>
  );
}
