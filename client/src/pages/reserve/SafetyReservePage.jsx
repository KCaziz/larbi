import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { formatAmount, formatNumber } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import Gauge from '../../components/fincludia/charts/Gauge.jsx';
import '../../components/fincludia/Fincludia.css';
import './Reserve.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R31 (client, 2026-12-03): « la réserve de sécurité et le fonds d'urgence ne
// sont pas pareils ». This page is the client's screen C12: ALL the liquid
// savings (the savings accounts, each listed) against the essential expenses
// of a month. The emergency fund — a goal with its own target — keeps its page
// under « Objectifs & sécurité ».
export default function SafetyReservePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const currency = user?.finCurrency ?? 'DZD';
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  useDocumentMeta(t('safetyReserve.title'), t('safetyReserve.intro'));

  const reserve = useApi(`/fin/reserve/securite?currency=${currency}`);
  const references = useApi('/fin/reserve/references');
  const formulas = useMemo(() => new Map((references.data?.formulas ?? []).map((formula) => [formula.id, formula])), [references.data]);

  if (reserve.status === 'loading' && !reserve.data) return <LoadingState />;
  if (reserve.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={reserve.reload} />;

  const r = reserve.data;
  const money = (value) => formatAmount(i18n.language, value ?? 0, currency);
  const months = r.moisReserve?.resultat;

  const saveTarget = async (event) => {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      await api.put(`/fin/reserve/cible?currency=${currency}`, { targetMonths: target === '' ? null : Number(target) });
      setTarget('');
      setMessage({ kind: 'ok', text: t('reserve.targetSaved') });
      reserve.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 400: 'reserve.errors.refused', 422: 'reserve.errors.refused' })) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('safetyReserve.title')} subtitle={t('safetyReserve.intro')} />
      <div className="reserve-page">
        <Notice variant="info">
          {t('safetyReserve.notTheFund')} <Link to="/app/objectifs/fonds-urgence">{t('safetyReserve.openFund')}</Link>
        </Notice>

        {months !== null && months !== undefined && (
          <p className="reserve-summary">
            {t('safetyReserve.summary', {
              savings: money(r.epargneLiquide),
              essential: money(r.depensesEssentielles),
              months: formatNumber(i18n.language, months, { digits: 2 }),
              target: r.cibleMois ?? '—',
              gap: money(r.manque?.resultat),
            })}
          </p>
        )}

        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        <div className="fin-figure-grid">
          <FigureCard label={t('safetyReserve.months')} answer={r.moisReserve} formula={formulas.get('F014')} />
          <FigureCard label={t('safetyReserve.savings')} answer={{ resultat: r.epargneLiquide, unite: currency }} />
          <FigureCard label={t('safetyReserve.essential')} answer={{ resultat: r.depensesEssentielles, unite: currency }} />
          <FigureCard label={t('reserve.targetAmount')} answer={r.cibleMontant} formula={formulas.get('F015')} />
          <FigureCard label={t('reserve.gap')} answer={r.manque} formula={formulas.get('F016')} />
        </div>
        {months !== null && months !== undefined && <Gauge value={months} target={r.cibleMois ?? null} unitLabel={t('reserve.monthsUnit')} caption={t('safetyReserve.gaugeCaption')} />}

        {/* C12's « Voir composition »: every account retained, and its balance. */}
        <section className="reserve-method" aria-labelledby="safety-composition">
          <h2 id="safety-composition">{t('safetyReserve.compositionTitle')}</h2>
          {r.composition.length === 0 ? (
            <p>
              {t('safetyReserve.noSavingsAccount')} <Link to="/app/comptes">{t('safetyReserve.addAccount')}</Link>
            </p>
          ) : (
            <ul>
              {r.composition.map((row) => (
                <li key={row.id}>
                  <Link to={`/app/comptes/${row.id}`}>{row.label}</Link> : {money(row.solde)}
                </li>
              ))}
              <li>
                <strong>{t('safetyReserve.total', { amount: money(r.epargneLiquide) })}</strong>
              </li>
            </ul>
          )}
          <p className="fin-hint">{t('safetyReserve.compositionRule')}</p>
        </section>

        <form className="reserve-inline-form" onSubmit={saveTarget}>
          <div className="fin-field">
            <label htmlFor="safety-target">{fieldLabel(t('reserve.chooseTarget'))}</label>
            <input id="safety-target" type="number" min="0" max="60" placeholder={r.cibleMois ?? ''} value={target} onChange={(event) => setTarget(event.target.value)} required />
          </div>
          <Button type="submit" variant="secondary" disabled={busy}>
            {t('reserve.save')}
          </Button>
        </form>
        <p className="fin-hint">{t(r.cibleParDefaut ? 'reserve.steps.target.default' : 'reserve.steps.target.done', { months: r.cibleMois ?? '—' })}</p>

        <section className="reserve-method" aria-labelledby="safety-method">
          <h2 id="safety-method">{t('reserve.method.title')}</h2>
          <ul>
            <li>{t('safetyReserve.method.savings')}</li>
            <li>{t('reserve.method.essential')}</li>
            <li>{t('safetyReserve.method.months')}</li>
            <li>{t('safetyReserve.method.gap')}</li>
            <li>{t('safetyReserve.method.difference')}</li>
          </ul>
          <p>
            <Link to="/app/objectifs/fonds-urgence">{t('safetyReserve.essentialHowTo')}</Link>
          </p>
        </section>
      </div>
    </>
  );
}
