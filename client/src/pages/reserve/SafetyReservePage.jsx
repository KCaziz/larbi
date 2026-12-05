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

// The safety reserve, by the method the person chooses (2026-12-05: « laisser libre cours à l'utilisateur
// de choisir la méthode ») — months of SALARY (a goal of its own, the client's rule of 2026-12-05), or the
// RATIO of screen C12 (all the liquid savings ÷ the essential expenses of a month, R31).
export default function SafetyReservePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const currency = user?.finCurrency ?? 'DZD';
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  useDocumentMeta(t('safetyReserve.title'), t('safetyReserve.intro'));
  const reserve = useApi(`/fin/reserve/securite?currency=${currency}`);

  if (reserve.status === 'loading' && !reserve.data) return <LoadingState />;
  if (reserve.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={reserve.reload} />;
  const r = reserve.data;

  const choose = async (methode) => {
    if (methode === r.methode) return;
    setMessage(null);
    setBusy(true);
    try {
      await api.put(`/fin/reserve/securite/methode?currency=${currency}`, { methode });
      reserve.reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 400: 'reserve.errors.refused', 422: 'reserve.errors.refused' })) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('safetyReserve.title')} subtitle={t(r.methode === 'epargne' ? 'safetyReserve.ratio.intro' : 'safetyReserve.intro')} />
      <div className="reserve-page">
        <fieldset className="reserve-methods" disabled={busy}>
          <legend>{t('safetyReserve.chooseMethod')}</legend>
          {(r.methodes ?? ['salaire', 'epargne']).map((key) => {
            const view = r.parMethode?.[key];
            const months = view?.moisReserve?.resultat;
            return (
              <label key={key} className={`reserve-method-choice${r.methode === key ? ' is-chosen' : ''}`}>
                <input type="radio" name="reserve-method" value={key} checked={r.methode === key} onChange={() => choose(key)} />
                <span>
                  <strong>{t(`safetyReserve.methods.${key}.label`)}</strong>
                  <span className="fin-hint">{t(`safetyReserve.methods.${key}.rule`)}</span>
                  <span className="fin-hint">{months === null || months === undefined ? t('fincludia.notComputed') : t('safetyReserve.methods.result', { months: Math.round(months * 10) / 10 })}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {message && (
          <p className="form-error" role="status">
            {message.text}
          </p>
        )}
        {r.methode === 'epargne' ? <RatioMethod r={r.parMethode.epargne} currency={currency} reload={reserve.reload} /> : <SalaryMethod r={r.parMethode?.salaire ?? r} currency={currency} reload={reserve.reload} />}
      </div>
    </>
  );
}

// 2 to 6 months of salary, a goal of its own. Its capital is the goal's own: what was put into it.
function SalaryMethod({ r, currency, reload }) {
  const { t, i18n } = useTranslation();
  const [months, setMonths] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const money = (value) => formatAmount(i18n.language, value ?? 0, currency);
  const chosen = months ?? r.moisParDefaut ?? 3;
  const target = useMemo(() => (r.salaireMensuel ? r.salaireMensuel * chosen : null), [r, chosen]);

  const act = async (action, okKey) => {
    setMessage(null);
    setBusy(true);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 400: 'reserve.errors.refused', 422: 'reserve.errors.refused' })) });
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    act(() => api.post('/fin/goals', { label: t('safetyReserve.goalName'), templateKey: 'safety_reserve', target: Math.round(target), currency, targetDate: null }), 'safetyReserve.created');
  // The salary changed, or another number of months: the target follows.
  const retarget = (goal) => act(() => api.patch(`/fin/goals/${goal.id}`, { target: Math.round(target) }), 'safetyReserve.retargeted');

  const monthsPicker = (
    <div className="fin-field">
      <label htmlFor="safety-months">{fieldLabel(t('safetyReserve.monthsChoice'))}</label>
      <select id="safety-months" value={chosen} onChange={(event) => setMonths(Number(event.target.value))}>
        {(r.moisPossibles ?? [2, 3, 4, 5, 6]).map((n) => (
          <option key={n} value={n}>
            {t('safetyReserve.monthsOption', { count: n })}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
        <Notice variant="info">
          {t('safetyReserve.notTheFund')} <Link to="/app/objectifs/fonds-urgence">{t('safetyReserve.openFund')}</Link>
        </Notice>

        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        {r.salaireMensuel === null ? (
          <p className="reserve-missing">
            {t('safetyReserve.noSalary')} <Link to="/app/budgets/revenus">{t('safetyReserve.declareSalary')}</Link>
          </p>
        ) : (
          <p className="fin-hint">{t(r.sourceSalaire === 'salary' ? 'safetyReserve.salaryFrom' : 'safetyReserve.incomesFrom', { amount: money(r.salaireMensuel), labels: (r.salaires ?? []).join(', ') })}</p>
        )}

        {r.hasReserve ? (
          <>
            <p className="reserve-summary">
              {t('safetyReserve.summary', {
                capital: money(r.capital),
                salary: money(r.salaireMensuel),
                months: formatNumber(i18n.language, r.moisReserve?.resultat ?? 0, { digits: 1 }),
                target: r.cibleMois ?? '—',
                gap: money(r.manque?.resultat),
              })}
            </p>
            <div className="fin-figure-grid">
              <FigureCard label={t('safetyReserve.monthsCovered')} answer={r.moisReserve} />
              <FigureCard label={t('safetyReserve.capital')} answer={{ resultat: r.capital, unite: currency }} />
              <FigureCard label={t('safetyReserve.monthlySalary')} answer={{ resultat: r.salaireMensuel, unite: currency }} />
              <FigureCard label={t('reserve.targetAmount')} answer={r.cibleMontant} />
              <FigureCard label={t('reserve.gap')} answer={r.manque} />
            </div>
            {r.moisReserve?.resultat !== null && r.moisReserve?.resultat !== undefined && <Gauge value={r.moisReserve.resultat} target={r.cibleMois ?? null} unitLabel={t('safetyReserve.monthsUnit')} caption={t('safetyReserve.gaugeCaption')} />}

            <section className="reserve-method" aria-labelledby="safety-goals">
              <h2 id="safety-goals">{t('safetyReserve.goalsTitle')}</h2>
              <ul>
                {r.objectifs.map((goal) => (
                  <li key={goal.id}>
                    <Link to={`/app/objectifs/${goal.id}`}>{goal.label}</Link> : {money(goal.capital)} / {money(goal.cible)} —{' '}
                    <Link to={`/app/objectifs/${goal.id}`}>{t('safetyReserve.contribute')}</Link>
                  </li>
                ))}
              </ul>
              {r.salaireMensuel !== null && (
                <div className="reserve-inline-form">
                  {monthsPicker}
                  <Button type="button" variant="secondary" disabled={busy || !target} onClick={() => retarget(r.objectifs[0])}>
                    {t('safetyReserve.retarget', { amount: money(target) })}
                  </Button>
                </div>
              )}
            </section>
          </>
        ) : (
          r.salaireMensuel !== null && (
            <section className="reserve-method" aria-labelledby="safety-create">
              <h2 id="safety-create">{t('safetyReserve.createTitle')}</h2>
              <div className="reserve-inline-form">
                {monthsPicker}
                <Button type="button" disabled={busy || !target} onClick={create}>
                  {t('safetyReserve.create', { amount: money(target) })}
                </Button>
              </div>
            </section>
          )
        )}

        <section className="reserve-method" aria-labelledby="safety-method">
          <h2 id="safety-method">{t('reserve.method.title')}</h2>
          <ul>
            <li>{t('safetyReserve.method.salary')}</li>
            <li>{t('safetyReserve.method.target')}</li>
            <li>{t('safetyReserve.method.capital')}</li>
            <li>{t('safetyReserve.method.months')}</li>
            <li>{t('safetyReserve.method.difference')}</li>
          </ul>
        </section>
    </>
  );
}

// R31 (screen C12), kept as a ratio: ALL the liquid savings (the savings accounts, each listed) against the
// essential expenses of a month. The target in months is the one of the reserve screen.
function RatioMethod({ r, currency, reload }) {
  const { t, i18n } = useTranslation();
  const [target, setTarget] = useState('');
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const references = useApi('/fin/reserve/references');
  const formulas = useMemo(() => new Map((references.data?.formulas ?? []).map((formula) => [formula.id, formula])), [references.data]);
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
      reload();
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 400: 'reserve.errors.refused', 422: 'reserve.errors.refused' })) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Notice variant="info">
        {t('safetyReserve.ratio.notTheFund')} <Link to="/app/objectifs/fonds-urgence">{t('safetyReserve.openFund')}</Link>
      </Notice>
      {months !== null && months !== undefined && (
        <p className="reserve-summary">
          {t('safetyReserve.ratio.summary', {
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
      {months !== null && months !== undefined && <Gauge value={months} target={r.cibleMois ?? null} unitLabel={t('reserve.monthsUnit')} caption={t('safetyReserve.ratio.gaugeCaption')} />}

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

      <section className="reserve-method" aria-labelledby="safety-ratio-method">
        <h2 id="safety-ratio-method">{t('reserve.method.title')}</h2>
        <ul>
          <li>{t('safetyReserve.method.savings')}</li>
          <li>{t('reserve.method.essential')}</li>
          <li>{t('safetyReserve.ratio.monthsRule')}</li>
          <li>{t('safetyReserve.method.gap')}</li>
          <li>{t('safetyReserve.method.difference')}</li>
        </ul>
        <p>
          <Link to="/app/objectifs/fonds-urgence">{t('safetyReserve.essentialHowTo')}</Link>
        </p>
      </section>
    </>
  );
}
