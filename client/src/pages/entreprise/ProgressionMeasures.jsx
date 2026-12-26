import { useTranslation } from 'react-i18next';
import { formatDate, formatRatio } from '../../lib/format.js';

// R61-8 (2026-12-22): « Progression des capacités de gestion » — closings (CAL-0153), actions (CAL-0154), projects (CAL-0155),
// finance (CAL-0157). An answer without result says why (`progressionMeasures.reasons.*`): « non calculé », never 0.
const KEYS = [
  ['discipline', 'cloturesFaites', 'cloturesDues'],
  ['actions', 'actionsTerminees', 'actionsPrevues'],
  ['projets', 'jalonsAcceptes', 'jalonsPrevus'],
  ['finance', null, null],
];

export default function ProgressionMeasures({ measures }) {
  const { t, i18n } = useTranslation();
  if (!measures) return null;
  return (
    <section aria-labelledby="progression-title">
      <h2 id="progression-title">{t('progressionMeasures.title')}</h2>
      <p className="business-muted">{t('progressionMeasures.period', { from: formatDate(i18n.language, measures.periode.debut), to: formatDate(i18n.language, measures.periode.fin) })}</p>
      <ul className="prod-kpis" data-measures="progression">
        {KEYS.map(([key, done, due]) => {
          const m = measures[key];
          const known = m.resultat !== null && m.resultat !== undefined;
          return (
            <li key={key} data-measure={key}>
              <span>{t(`progressionMeasures.labels.${key}`)}</span>
              <strong className={known ? undefined : 'fin-figure-unknown'}>{known ? formatRatio(i18n.language, m.resultat) : t('fincludia.notComputed')}</strong>
              {known && done && <small>{t(`progressionMeasures.counts.${key}`, { done: m.entrees[done], due: m.entrees[due] })}</small>}
              {!known && m.raison && <small>{t(`progressionMeasures.reasons.${m.raison}`)}</small>}
            </li>
          );
        })}
      </ul>
      {measures.cloture && (
        <p className="business-muted" data-measure="cloture">
          {t('progressionMeasures.closingDelay')} :{' '}
          {measures.cloture.resultat !== null
            ? t('progressionMeasures.closingDelayValue', { days: measures.cloture.resultat, count: measures.cloture.entrees.clotures })
            : `${t('fincludia.notComputed')} — ${t('progressionMeasures.reasons.noDatedClosing')}`}
        </p>
      )}
    </section>
  );
}

// R60-53 (MES-0235, ECR-0206): the discipline of the closings, repeated on the auto-entrepreneur's professional passport.
export function DisciplineLine({ measures }) {
  const { t, i18n } = useTranslation();
  const m = measures?.discipline;
  if (!m) return null;
  const known = m.resultat !== null && m.resultat !== undefined;
  return (
    <p className="inv-muted inv-note" data-measure="discipline">
      {t('progressionMeasures.labels.discipline')} :{' '}
      {known ? `${formatRatio(i18n.language, m.resultat)} (${t('progressionMeasures.counts.discipline', { done: m.entrees.cloturesFaites, due: m.entrees.cloturesDues })})` : `${t('fincludia.notComputed')}${m.raison ? ` — ${t(`progressionMeasures.reasons.${m.raison}`)}` : ''}`}
    </p>
  );
}
