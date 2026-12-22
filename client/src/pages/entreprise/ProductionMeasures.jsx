import { useTranslation } from 'react-i18next';
import { formatRatio } from '../../lib/format.js';

// R61-6 (2026-12-22): the industrial measures of the engine (material yield CAL-0204, execution delay index CAL-0134).
// An answer without result says why (`prodMeasures.reasons.*`): « non calculé », never 0.
export default function ProductionMeasure({ label, answer, id }) {
  const { t, i18n } = useTranslation();
  if (!answer) return null;
  const known = answer.resultat !== null && answer.resultat !== undefined;
  return (
    <ul className="prod-kpis" data-measure={id}>
      <li>
        <span>{label}</span>
        <strong className={known ? undefined : 'fin-figure-unknown'}>{known ? formatRatio(i18n.language, answer.resultat) : t('fincludia.notComputed')}</strong>
        {!known && answer.raison && <small>{t(`prodMeasures.reasons.${answer.raison}`)}</small>}
      </li>
    </ul>
  );
}
