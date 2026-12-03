import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, ShieldCheck, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useAuth } from '../../auth/useAuth.js';
import { formatAmount, formatNumber } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import Gauge from '../../components/fincludia/charts/Gauge.jsx';
import '../../components/fincludia/Fincludia.css';
import './Reserve.css';
import { askConfirm } from '../../components/ui/ConfirmDialog.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// Safety reserve (P6-09), screen C12. Rebuilt as three steps (recette R6-01):
// the page said « non calculé » without saying what was missing nor where to
// give it. Each step says whether it is done and, when it is not, offers the
// way to do it on the spot — the essential monthly expenses, the target in
// months, then the emergency-fund goal sized from both. The figures come once the three are there.
export default function ReservePage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const [message, setMessage] = useState(null);
  const [essential, setEssential] = useState('');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  useDocumentMeta(t('reserve.title'), t('reserve.intro'));

  const currency = user?.finCurrency ?? 'DZD';
  const reserve = useApi(`/fin/reserve?currency=${currency}`);
  const references = useApi('/fin/reserve/references');
  const formulas = useMemo(() => new Map((references.data?.formulas ?? []).map((formula) => [formula.id, formula])), [references.data]);

  async function act(action, okKey) {
    setMessage(null);
    setBusy(true);
    try {
      await action();
      setMessage({ kind: 'ok', text: t(okKey) });
      reserve.reload();
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 400: 'reserve.errors.refused', 422: 'reserve.errors.refused' })) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (reserve.status === 'loading' && !reserve.data) return <LoadingState />;
  if (reserve.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={reserve.reload} />;

  const r = reserve.data;
  const hasFund = r.epargneLiquide !== null;
  const hasEssential = r.depensesEssentielles !== null;
  const hasTarget = r.cibleMois !== null && r.cibleMois !== undefined;
  const ready = hasFund && hasEssential && hasTarget;
  const money = (value) => formatAmount(i18n.language, value, currency);

  const createFund = () =>
    act(
      () =>
        api.post('/fin/goals', {
          label: t('reserve.fundName'),
          templateKey: 'emergency',
          target: r.cibleMontant.resultat,
          currency,
          targetDate: null,
        }),
      'reserve.fundCreated',
    );

  const saveEssential = (event) => {
    event.preventDefault();
    const amount = toMinorUnits(essential, currency);
    if (amount === null) return;
    // Recette R12-01: its own route — sent as an onboarding answer it was refused
    // for every profile with its own questions (salaried, student…).
    act(() => api.put('/fin/reserve/estimation', { amount, currency }), 'reserve.essentialSaved').then((ok) => ok && setEssential(''));
  };

  const saveTarget = (event) => {
    event.preventDefault();
    act(() => api.put(`/fin/reserve/cible?currency=${currency}`, { targetMonths: target === '' ? null : Number(target) }), 'reserve.targetSaved').then((ok) => ok && setTarget(''));
  };

  return (
    <>
      <PageHeader icon={ShieldCheck} title={t('reserve.title')} subtitle={t('reserve.intro')} />
      <div className="reserve-page">
        <Notice variant="info">{t('reserve.what')}</Notice>
        {/* R31: « la réserve de sécurité et le fonds d'urgence ne sont pas pareils ». */}
        <p className="fin-hint">
          {t('reserve.notTheReserve')} <Link to="/app/reserve">{t('reserve.openReserve')}</Link>
        </p>
        {/* R31: an account named after the fund holds money while the goal says 0 — tie them. */}
        {(r.comptesARattacher ?? []).length > 0 && r.fonds?.[0] && (
          <Notice variant="action-needed">
            {r.comptesARattacher.map((account) => (
              <span key={account.id} className="reserve-tie">
                {t('reserve.tieAccount', { account: account.label, amount: money(account.solde) })}{' '}
                <Button type="button" variant="secondary" disabled={busy} onClick={() => act(() => api.patch(`/fin/goals/${r.fonds[0].id}`, { accountId: account.id }), 'reserve.tied')}>
                  {t('reserve.tieButton')}
                </Button>
              </span>
            ))}
          </Notice>
        )}

        {/* Recette R10-07: the logic in one paragraph, with the person's own figures. */}
        {ready && (
          <p className="reserve-summary">
            {t('reserve.summary', {
              fund: money(r.epargneLiquide),
              essential: money(r.depensesEssentielles),
              months: formatNumber(i18n.language, r.moisReserve?.resultat ?? 0, { digits: 2 }),
              target: r.cibleMois,
              targetAmount: money(r.cibleMontant?.resultat ?? 0),
              gap: money(r.manque?.resultat ?? 0),
            })}
          </p>
        )}

        {message && (
          <p className={message.kind === 'ok' ? 'form-status' : 'form-error'} role="status">
            {message.text}
          </p>
        )}

        {ready ? (
          <>
            <div className="fin-figure-grid">
              <FigureCard label={t('reserve.months')} answer={r.moisReserve} formula={formulas.get('F014')} />
              <FigureCard label={t('reserve.targetAmount')} answer={r.cibleMontant} formula={formulas.get('F015')} />
              <FigureCard label={t('reserve.gap')} answer={r.manque} formula={formulas.get('F016')} />
            </div>
            {/* R11-15: the reste à vivre (F006) beside the target, and why the two differ. */}
            {r.resteAVivre && (
              <div className="reserve-living">
                <FigureCard label={t('reserve.living.label')} answer={r.resteAVivre.answer} formula={formulas.get('F006')} />
                <p className="fin-hint">{t('reserve.living.why')}</p>
              </div>
            )}
            {/* G-08: the months covered against the target, in colour and in words. */}
            {/* C12's « date estimée » (recette R9-08). */}
            <p className="reserve-date">
              {r.dateEstimee
                ? t(r.manque?.resultat === 0 ? 'reserve.dateReached' : 'reserve.dateEstimated', { date: new Intl.DateTimeFormat(i18n.language === 'tzm' ? 'fr' : i18n.language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(r.dateEstimee)), amount: money(r.epargneMensuelle) })
                : t('reserve.dateUnknown')}
            </p>
            <Gauge value={r.moisReserve?.resultat ?? null} target={r.cibleMois ?? null} unitLabel={t('reserve.monthsUnit')} caption={t('reserve.gaugeCaption')} />
          </>
        ) : (
          <p className="reserve-missing">{t('reserve.missingIntro')}</p>
        )}

        <ol className="reserve-steps">
          <ReserveStep done={hasEssential} title={t('reserve.steps.essential.title')}>
            {hasEssential && <p>{t({ declared: 'reserve.steps.essential.doneDeclared', budget: 'reserve.steps.essential.doneBudget', recorded: 'reserve.steps.essential.doneRecorded' }[r.sourceDepensesEssentielles] ?? 'reserve.steps.essential.done', { amount: money(r.depensesEssentielles) })}</p>}
            {/* How to set them, step by step, each with its screen (recette
                R8-04): a sentence saying « they are computed on their own »
                left the person with nothing to do. */}
            <p className="reserve-howto-lead">{t('reserve.howTo.lead')}</p>
            <ol className="reserve-howto">
              <li>
                {t('reserve.howTo.record')} <Link to="/app/mouvements/nouveau">{t('reserve.howTo.recordLink')}</Link>
              </li>
              <li>
                {t('reserve.howTo.mark')} <Link to="/app/parametres/categories">{t('reserve.howTo.markLink')}</Link>
              </li>
              {r.sourceDepensesEssentielles !== 'history' && <li>{t('reserve.howTo.estimate')}</li>}
            </ol>
            {/* An estimate only counts while the history is shorter than a
                month: offered then, not when it would change nothing. */}
            {r.sourceDepensesEssentielles !== 'history' && (
            <form className="reserve-inline-form" onSubmit={saveEssential}>
              <AmountField id="reserve-essential" label={t(hasEssential ? 'reserve.steps.essential.change' : 'reserve.steps.essential.declare')} value={essential} currency={currency} onChange={setEssential} required />
              <Button type="submit" variant="secondary" disabled={busy}>
                {t('reserve.save')}
              </Button>
            </form>
            )}
          </ReserveStep>

          <ReserveStep done={hasTarget} title={t('reserve.steps.target.title')}>
            {hasTarget && <p>{t(r.cibleParDefaut ? 'reserve.steps.target.default' : 'reserve.steps.target.done', { months: r.cibleMois })}</p>}
            <form className="reserve-inline-form" onSubmit={saveTarget}>
              <div className="fin-field">
                <label htmlFor="reserve-target">{fieldLabel(t('reserve.chooseTarget'))}</label>
                <input id="reserve-target" type="number" min="0" max="60" placeholder={r.cibleMois ?? ''} value={target} onChange={(event) => setTarget(event.target.value)} required />
              </div>
              <Button type="submit" variant="secondary" disabled={busy}>
                {t('reserve.save')}
              </Button>
            </form>
            <p className="fin-hint">{t('reserve.chooseTargetHint')}</p>
          </ReserveStep>
          <ReserveStep done={hasFund} title={t('reserve.steps.fund.title')}>
            {hasFund ? (
              <>
              <p>
                {t('reserve.steps.fund.done', { amount: money(r.epargneLiquide) })}
              </p>
              {/* Recette R10-07: open the fund to put money in, or delete it. */}
              {(r.fonds ?? []).map((fund) => (
                <p key={fund.id} className="reserve-fund-actions">
                  <Link to={`/app/objectifs/${fund.id}`}>{t('reserve.steps.fund.open', { label: fund.label })}</Link>
                  <button
                    type="button"
                    className="accounts-link-button accounts-danger"
                    disabled={busy}
                    onClick={async () => {
                      if (await askConfirm(t('reserve.steps.fund.deleteConfirm', { label: fund.label }))) act(() => api.delete(`/fin/goals/${fund.id}`, {}), 'reserve.steps.fund.deleted');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" /> {t('reserve.steps.fund.delete')}
                  </button>
                </p>
              ))}
              </>
            ) : (
              <>
                <p>{t(r.cibleMontant?.resultat > 0 ? 'reserve.steps.fund.todo' : 'reserve.steps.fund.after', { amount: r.cibleMontant?.resultat > 0 ? money(r.cibleMontant.resultat) : '' })}</p>
                <Button type="button" onClick={createFund} disabled={busy || !(r.cibleMontant?.resultat > 0)}>
                  {t('reserve.steps.fund.create')}
                </Button>
              </>
            )}
          </ReserveStep>

        </ol>

        {/* Recette R9-08: the method, in words, always visible. */}
        <section className="reserve-method" aria-labelledby="reserve-method-title">
          <h2 id="reserve-method-title">{t('reserve.method.title')}</h2>
          <ul>
            <li>{t('reserve.method.essential')}</li>
            <li>{t('reserve.method.target')}</li>
            <li>{t('reserve.method.living')}</li>
            <li>{t('reserve.method.months')}</li>
            <li>{t('reserve.method.gap')}</li>
            <li>{t('reserve.method.date')}</li>
            <li>{t('reserve.method.excluded')}</li>
          </ul>
        </section>
      </div>
    </>
  );
}

function ReserveStep({ done, title, children }) {
  const { t } = useTranslation();
  return (
    <li className={`reserve-step${done ? ' reserve-step-done' : ''}`}>
      <h2>
        {done ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
        {title}
        <span className="sr-only"> — {t(done ? 'reserve.stepDone' : 'reserve.stepTodo')}</span>
      </h2>
      {children}
    </li>
  );
}
