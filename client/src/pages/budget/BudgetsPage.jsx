import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Archive, ArchiveRestore, Copy, PiggyBank, Plus, Scale, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import '../../components/fincludia/Fincludia.css';
import './Budget.css';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// Budgets and envelopes (P6-05), screen C06 « Budget du mois ». This page is
// the list (create, duplicate, archive, delete); one budget's own figures
// (planned/real, alerts, "non affecté") live on BudgetDetailPage.
export default function BudgetsPage() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [showArchived, setShowArchived] = useState(false);
  const [message, setMessage] = useState(location.state?.message ? { kind: 'ok', text: t(location.state.message) } : null);
  useDocumentMeta(t('budget.title'), t('budget.intro'));

  const budgets = useApi(`/fin/budgets${showArchived ? '?includeArchived=true' : ''}`);

  async function run(action, okKey) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      budgets.reload();
      return { ok: true };
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 422: 'budget.errors.refused' })) });
      return { ok: false };
    }
  }

  if (budgets.status === 'loading' && !budgets.data) return <LoadingState />;
  if (budgets.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={budgets.reload} />;

  const list = budgets.data.budgets;

  return (
    <>
      <PageHeader icon={PiggyBank} title={t('budget.title')} subtitle={t('budget.intro')} maxWidth={1040} />
      <div className="budget-page">
        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        <div className="budget-toolbar">
          <label className="budget-check" htmlFor="budget-archived">
            <input id="budget-archived" type="checkbox" checked={showArchived} onChange={(event) => setShowArchived(event.target.checked)} />
            {fieldLabel(t('budget.showArchived'))}
          </label>
          {/* BUD-02 at its own address (P8-25). */}
          <Button to="/app/budgets/nouveau">
            <Plus size={16} aria-hidden="true" /> {t('budget.create')}
          </Button>
          {/* The declared incomes behind « reste à allouer » (P8-24). */}
          <Button to="/app/budgets/revenus" variant="secondary">
            {t('incomes.title')}
          </Button>
        </div>

        {list.length === 0 ? (
          <Notice variant="info">{t('budget.none')}</Notice>
        ) : (
          <ul className="budget-list">
            {list.map((budget) => (
              <li key={budget.id} className={budget.archivedAt ? 'budget-row budget-row-archived' : 'budget-row'} style={budget.color ? { borderInlineStart: `5px solid ${budget.color}` } : undefined}>
                <Link to={`/app/budgets/${budget.id}`} className="budget-row-main">
                  <strong>{budget.label}</strong>
                  <span className="budget-row-period">
                    {formatDate(i18n.language, budget.periodStart)} – {formatDate(i18n.language, budget.periodEnd)}
                  </span>
                  <span className="budget-row-tag">{t(`budget.recurrences.${budget.recurrence}`)}</span>
                  <span className="budget-row-tag">{t('budget.envelopeCount', { count: budget.enveloppes })}</span>
                </Link>
                <div className="budget-row-actions">
                  {/* BUD-04, one click from the list (P8-25). */}
                  <Link className="budget-icon" to={`/app/budgets/${budget.id}/methode`} title={t('budget.methods.title')}>
                    <Scale size={15} aria-hidden="true" />
                    <span className="sr-only">{t('budget.methods.title')}</span>
                  </Link>
                  {!budget.archivedAt && budget.prochainePeriode && (
                    <button
                      type="button"
                      className="budget-icon"
                      title={t('budget.duplicate')}
                      onClick={() => run(() => api.post(`/fin/budgets/${budget.id}/dupliquer`), 'budget.duplicated')}
                    >
                      <Copy size={15} aria-hidden="true" />
                      <span className="sr-only">{t('budget.duplicate')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="budget-icon"
                    title={budget.archivedAt ? t('budget.restore') : t('budget.archive')}
                    onClick={() => run(() => api.put(`/fin/budgets/${budget.id}/archive`, { archived: !budget.archivedAt }), budget.archivedAt ? 'budget.restored' : 'budget.archived')}
                  >
                    {budget.archivedAt ? <ArchiveRestore size={15} aria-hidden="true" /> : <Archive size={15} aria-hidden="true" />}
                    <span className="sr-only">{budget.archivedAt ? t('budget.restore') : t('budget.archive')}</span>
                  </button>
                  <button
                    type="button"
                    className="budget-icon"
                    title={t('budget.delete')}
                    onClick={async () => {
                      if (await askConfirm(t('budget.deleteConfirm', { label: budget.label }))) {
                        run(() => api.delete(`/fin/budgets/${budget.id}`), 'budget.deleted');
                      }
                    }}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    <span className="sr-only">{t('budget.delete')}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
