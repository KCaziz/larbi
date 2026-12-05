import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { HeartPulse } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatNumber, formatRatio, outOf100 } from '../../lib/format.js';
import LineChart from '../../components/fincludia/charts/LineChart.jsx';
import BarList from '../../components/fincludia/charts/BarList.jsx';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import '../../components/fincludia/Fincludia.css';

// « Santé financière » (P8-16, HEA-01): the index (F053) over the seven
// dimensions of the consolidated specification, each sub-score with a short
// « Pourquoi ? » and, when it is not measured yet, « Compléter » towards the
// screen that would measure it. A dimension nobody measured is left out —
// the index is then said partial — never scored 0. The weights stay out of the
// screen (decision P8-01 point 7). Never a credit score.
const COMPLETE = {
  balance: '/app/mouvements',
  reserve: '/app/objectifs/fonds-urgence',
  debt: '/app/dettes',
  savings: '/app/objectifs',
  goals: '/app/objectifs',
  budgets: '/app/budgets',
  dataQuality: '/app/mouvements',
};

export default function HealthPage() {
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('health.title'), t('health.intro'));
  const today = useApi('/fin/aujourdhui');
  // The index kept month by month (P8-24): it moves, and its history is shown.
  const history = useApi('/fin/sante/historique');

  if (today.status === 'loading' && !today.data) return <LoadingState />;
  if (today.status === 'error') return <ErrorState message={t('state.loadError')} onRetry={today.reload} />;

  const health = today.data.aujourdhui?.santeFinanciere ?? null;

  return (
    <>
      <PageHeader icon={HeartPulse} title={t('health.title')} subtitle={t('health.intro')} maxWidth={760} />
      <div className="fin-page-narrow">
        {!health?.answer ? (
          // A young account: the index is not shown to minors (P6-22).
          <Notice variant="info">{t('health.notForYouth')}</Notice>
        ) : (
          <>
            <FigureCard label={t('health.score')} answer={health.answer} />
            {health.partiel && <p className="fin-hint">{t('health.partial')}</p>}
            <p className="fin-hint">{t('health.notCredit')}</p>
            {history.data?.points?.length >= 2 && (
              <section aria-labelledby="health-history-title">
                <h2 id="health-history-title">{t('health.historyTitle')}</h2>
                <LineChart
                  series={[{ key: 'index', label: t('health.score'), tone: 0, points: history.data.points.map((point) => ({ month: point.month, value: point.valeur })) }]}
                  format={(value) => outOf100(value)}
                  caption={t('health.historyTitle')}
                />
                <p className="fin-hint">{t('health.historyHint')}</p>
              </section>
            )}
            {/* The seven dimensions side by side, out of 100; a dimension nobody measured yet is not a zero. */}
            <BarList
              max={100}
              rows={health.dimensions.map((dimension) => ({ key: dimension.key, label: t(`health.dimensions.${dimension.key}`, { defaultValue: dimension.label }), value: dimension.score }))}
              format={(value) => outOf100(value)}
              caption={t('health.dimensionsChart')}
            />
            <ul className="fin-health-dimensions">
              {health.dimensions.map((dimension) => (
                <li key={dimension.key}>
                  <span>
                    <strong>{t(`health.dimensions.${dimension.key}`, { defaultValue: dimension.label })}</strong>
                    <span className="fin-hint"> — {t(`health.why.${dimension.key}`)}</span>
                    {/* R31: the ratio the score was read from, and the client's grid it was read on. */}
                    {dimension.mesure !== null && dimension.mesure !== undefined && (
                      <span className="fin-health-measure">
                        {t(`health.measure.${dimension.key}`, { value: dimension.key === 'reserve' ? formatNumber(i18n.language, dimension.mesure, { digits: 2 }) : formatRatio(i18n.language, dimension.mesure) })}
                      </span>
                    )}
                    {['balance', 'reserve', 'debt', 'savings'].includes(dimension.key) && <span className="fin-health-grid">{t(`health.grid.${dimension.key}`)}</span>}
                  </span>
                  {dimension.score === null ? (
                    <Link to={COMPLETE[dimension.key] ?? '/app'}>{t('health.complete')}</Link>
                  ) : (
                    <strong>{outOf100(dimension.score)}</strong>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
