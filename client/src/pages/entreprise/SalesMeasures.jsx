import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';

// R61-1 (2026-12-22): the sales measures the server computes (CAL-0080, 0086, 0099, 0100, 0103, 0266), shown where
// the person sells and collects. A measure without a value says why, never a 0.

export function measureValue(t, language, answer) {
  if (!answer || answer.resultat === null || answer.resultat === undefined) return null;
  if (answer.unite === 'ratio') return formatRatio(language, answer.resultat);
  if (answer.unite === 'jours') return t('fincludia.days', { count: answer.resultat });
  return formatAmount(language, answer.resultat, answer.unite);
}

export function Measure({ label, answer, id }) {
  const { t, i18n } = useTranslation();
  if (!answer) return null;
  const value = measureValue(t, i18n.language, answer);
  return (
    <li data-measure={id}>
      <span>{label}</span>
      <strong className={value === null ? 'fin-figure-unknown' : undefined}>{value ?? t('fincludia.notComputed')}</strong>
      {value === null && answer.raison && <small>{t(`salesMeasures.reasons.${answer.raison}`)}</small>}
    </li>
  );
}

const ALL = ['caNet', 'creancesOuvertes', 'encaissements', 'tauxImpayeEchu', 'tauxRecouvrement', 'retardMax'];

export default function SalesMeasures({ measures, keys = ALL, withLate = true }) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  if (!measures) return null;
  const periodText = measures.periode
    ? t('salesMeasures.periodRange', { from: formatDate(i18n.language, measures.periode.debut), to: formatDate(i18n.language, measures.periode.fin) })
    : t('salesMeasures.allTime');
  const late = withLate ? (measures.retards ?? []).filter((row) => row.jours > 0).slice(0, 5) : [];
  return (
    <section aria-labelledby={titleId} className="sales-measures">
      <h3 id={titleId}>{t('salesMeasures.title')}</h3>
      <p className="fin-hint">{t('salesMeasures.asOf', { date: formatDate(i18n.language, measures.arrete), period: periodText })}</p>
      <ul className="customers-figures">
        {keys.map((key) => (
          <Measure key={key} id={key} label={t(`salesMeasures.labels.${key}`)} answer={measures[key]} />
        ))}
      </ul>
      {late.length > 0 && (
        <>
          <h4>{t('salesMeasures.lateList')}</h4>
          <ul className="business-late">
            {late.map((row) => (
              <li key={row.id}>
                <span className="business-late-label">{row.numero}</span>
                <span className="business-late-due">{t('fincludia.days', { count: row.jours })}</span>
                <span className="business-late-amount">{formatAmount(i18n.language, row.resteDu, measures.devise)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
