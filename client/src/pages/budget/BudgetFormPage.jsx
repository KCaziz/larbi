import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Pencil, Plus } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import ColorPicker from '../../components/fincludia/ColorPicker.jsx';
import '../../components/fincludia/Fincludia.css';
import './Budget.css';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// BUD-02 « Créer / modifier budget », at its own address (P8-25):
// `/app/budgets/nouveau` and `/app/budgets/:id/modifier`. A new budget opens
// on its own detail, where its envelopes are added; a corrected one goes back
// to it. The currency stays the one the budget was made in: its envelopes are
// expressed in it.
const day = (date) => new Date(date).toISOString().slice(0, 10);

export default function BudgetFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const editing = Boolean(id);
  const view = useApi(editing ? `/fin/budgets/${id}` : null);
  useDocumentMeta(t(editing ? 'budget.editTitle' : 'budget.createTitle'));

  if (editing && view.status === 'loading' && !view.data) return <LoadingState />;
  if (editing && view.status === 'error') return <ErrorState message={t('budget.notFound')} />;
  const budget = editing ? view.data.budget : null;

  return (
    <>
      <PageHeader back={{ to: editing ? `/app/budgets/${id}` : '/app/budgets', label: t(editing ? 'budget.backToBudget' : 'budget.backToList') }} icon={editing ? Pencil : Plus} title={t(editing ? 'budget.editTitle' : 'budget.createTitle')} subtitle={budget?.label ?? t('budget.intro')} maxWidth={720} />
      <div className="budget-page">
        <BudgetForm
          key={budget?.id ?? 'new'}
          budget={budget}
          onSubmit={async (body) => {
            if (editing) {
              await api.patch(`/fin/budgets/${id}`, body);
              navigate(`/app/budgets/${id}`, { state: { message: 'budget.saved' } });
            } else {
              const created = await api.post('/fin/budgets', { ...body, currency: user?.finCurrency ?? 'DZD' });
              navigate(`/app/budgets/${created.budget.id}`, { state: { message: 'budget.created' } });
            }
          }}
        />
      </div>
    </>
  );
}

function BudgetForm({ budget, onSubmit }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const currency = budget?.currency ?? user?.finCurrency ?? 'DZD';
  // R13-01: the account the budget is spent from — « tous » or one of the person's own.
  const accounts = useApi('/fin/comptes');
  const spendable = (accounts.data?.accounts ?? []).filter((account) => !account.archivedAt && !account.liability && account.currency === currency);
  const today = new Date();
  const [form, setForm] = useState(() => ({
    label: budget?.label ?? '',
    periodStart: budget ? day(budget.periodStart) : new Date(Date.UTC(today.getFullYear(), today.getMonth(), 1)).toISOString().slice(0, 10),
    periodEnd: budget ? day(budget.periodEnd) : new Date(Date.UTC(today.getFullYear(), today.getMonth() + 1, 0)).toISOString().slice(0, 10),
    recurrence: budget?.recurrence ?? 'monthly',
    accountId: budget?.accountId ?? '',
    countBalance: budget?.countBalance ?? true,
    note: budget?.note ?? '',
    color: budget?.color ?? null,
  }));
  const [error, setError] = useState(null);
  // Recette R9-04: the period is already covered — say by which budget, and
  // offer to add the categories to it (one budget per period, its envelopes
  // one per category).
  const [clash, setClash] = useState(null);
  // R11-08: one save at a time — a double click must not send the budget twice.
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setClash(null);
    try {
      await onSubmit({
        label: form.label.trim(),
        periodStart: new Date(form.periodStart).toISOString(),
        periodEnd: new Date(`${form.periodEnd}T23:59:59`).toISOString(),
        recurrence: form.recurrence,
        accountId: form.accountId || null,
        countBalance: form.countBalance,
        // P10-02: a new budget sends a colour only when one was chosen.
        ...(budget || form.color ? { color: form.color } : {}),
        ...(budget ? { note: form.note.trim() || null } : {}),
      });
    } catch (err) {
      if (err?.details?.reason === 'overlappingPeriod') {
        setClash({ id: err.details.budgetId, label: err.details.label });
        return;
      }
      setError(t(errorKey(err, { 422: 'budget.errors.refused' })));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="budget-create-form" onSubmit={submit}>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {clash && (
        <div className="form-error" role="alert">
          <p>{t('budget.errors.overlap', { label: clash.label })}</p>
          <Link to={`/app/budgets/${clash.id}`}>{t('budget.errors.overlapOpen', { label: clash.label })}</Link>
        </div>
      )}
      <div className="budget-create-grid">
        <div className="fin-field">
          <label htmlFor="new-budget-label">{fieldLabel(t('budget.label'))}</label>
          <input id="new-budget-label" value={form.label} maxLength={80} required onChange={(event) => setForm({ ...form, label: event.target.value })} />
        </div>
        <div className="fin-field">
          <label htmlFor="new-budget-start">{fieldLabel(t('budget.periodStart'))}</label>
          <DateInput id="new-budget-start" value={form.periodStart} required onChange={(event) => setForm({ ...form, periodStart: event.target.value })} />
        </div>
        <div className="fin-field">
          <label htmlFor="new-budget-end">{fieldLabel(t('budget.periodEnd'))}</label>
          <DateInput id="new-budget-end" value={form.periodEnd} required onChange={(event) => setForm({ ...form, periodEnd: event.target.value })} />
        </div>
        <div className="fin-field">
          <label htmlFor="new-budget-recurrence">{fieldLabel(t('budget.recurrence'))}</label>
          <select id="new-budget-recurrence" value={form.recurrence} onChange={(event) => setForm({ ...form, recurrence: event.target.value })}>
            {['none', 'weekly', 'monthly', 'quarterly', 'yearly'].map((option) => (
              <option key={option} value={option}>
                {t(`budget.recurrences.${option}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="fin-field">
          <label htmlFor="new-budget-account">{fieldLabel(t('budget.account'))}</label>
          <select id="new-budget-account" value={form.accountId} onChange={(event) => setForm({ ...form, accountId: event.target.value })}>
            <option value="">{t('budget.accountAll')}</option>
            {spendable.map((account) => (
              <option key={account.id} value={account.id}>
                {account.label}
              </option>
            ))}
            {/* R14: cash can have its budget too, even before any cash movement. */}
            {!spendable.some((account) => account.type === 'AC-01') && <option value="cash">{t('movements.cashAccount')}</option>}
          </select>
          <span className="fin-hint">{t('budget.accountHelp')}</span>
        </div>
        {budget && (
          <div className="fin-field">
            <label htmlFor="new-budget-note">{fieldLabel(t('budget.note'))}</label>
            <input id="new-budget-note" value={form.note} maxLength={300} onChange={(event) => setForm({ ...form, note: event.target.value })} />
          </div>
        )}
      </div>
      {/* Recette R18 (2026-11-18): « le formulaire est cassé à cause de la case
          Compter le solde… ; repense-le ». Out of the grid of fields, on the
          whole width: a switch, what it does, and why, all readable at once. */}
      <label className={form.countBalance ? 'budget-option budget-option-on' : 'budget-option'} htmlFor="new-budget-balance">
        <input id="new-budget-balance" type="checkbox" role="switch" className="budget-switch" checked={form.countBalance} onChange={(event) => setForm({ ...form, countBalance: event.target.checked })} />
        <span className="budget-option-text">
          <strong>{fieldLabel(t('budget.countBalance'))}</strong>
          <span>{fieldLabel(t('budget.countBalanceHelp'))}</span>
        </span>
      </label>
      {/* P10-02 */}
      <ColorPicker name="budget-color" value={form.color} onChange={(color) => setForm({ ...form, color })} />
      <div className="budget-create-actions">
        <Button type="submit" disabled={busy}>{t('budget.save')}</Button>
      </div>
    </form>
  );
}
