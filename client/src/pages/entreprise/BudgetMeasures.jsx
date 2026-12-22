import { useTranslation } from 'react-i18next';
import { formatAmount } from '../../lib/format.js';

// R61-7 (2026-12-22): budget variation (revised − initial, CAL-0091) and landing gap (forecast − initial annual budget,
// CAL-0117). An answer without result says why (`budgetMeasures.reasons.*`): « non calculé », never 0.
function Item({ id, label, answer, currency, note }) {
  const { t, i18n } = useTranslation();
  if (!answer) return null;
  const known = answer.resultat !== null && answer.resultat !== undefined;
  const sign = known && answer.resultat > 0 ? '+' : '';
  return (
    <li data-measure={id}>
      <span>{label}</span>
      <strong className={known ? undefined : 'fin-figure-unknown'}>{known ? `${sign}${formatAmount(i18n.language, answer.resultat, currency)}` : t('fincludia.notComputed')}</strong>
      {!known && answer.raison && <small>{t(`budgetMeasures.reasons.${answer.raison}`)}</small>}
      {known && note ? <small>{note}</small> : null}
    </li>
  );
}

export default function BudgetMeasures({ measures, currency }) {
  const { t } = useTranslation();
  if (!measures) return null;
  const month = measures.variationMois;
  const unknown = month?.sansInitial > 0 ? t('budgetMeasures.leftOut', { count: month.sansInitial }) : null;
  return (
    <ul className="prod-kpis" data-measures="budget" aria-label={t('budgetMeasures.title')}>
      <Item id="variationMonth" label={t('budgetMeasures.variationMonth', { month: measures.mois })} answer={month} currency={currency} note={unknown} />
      <Item id="variationYear" label={t('budgetMeasures.variationYear', { year: measures.annee })} answer={measures.variationAnnee} currency={currency} />
      <Item id="landing" label={t('budgetMeasures.landing', { year: measures.annee })} answer={measures.ecartAtterrissage} currency={currency} note={t('budgetMeasures.landingNote')} />
    </ul>
  );
}
