import { useTranslation } from 'react-i18next';
import { formatAmount, formatRatio } from '../../lib/format.js';
import { useApi } from '../../lib/useApi.js';

// R61-4 (2026-12-22): freshness of an information (CAL-0078), age of a regulatory source (CAL-0244), administrative
// progress of a file (CAL-0079) and bank gap (CAL-0111), as the server computes them. A date missing says so: never
// « 0 days ».

/** « 12 days ago », or why there is no age. */
export function AgeText({ age }) {
  const { t } = useTranslation();
  if (!age) return null;
  if (age.resultat === null) return <>{t(`freshness.reasons.${age.raison}`)}</>;
  return <>{age.resultat === 0 ? t('freshness.today') : t('freshness.daysAgo', { count: age.resultat })}</>;
}

/** The source of a rule: checked N days ago against the official text, and out of date when its own frequency is passed. */
export function RuleSourceAge({ source }) {
  const { t } = useTranslation();
  const age = source?.age;
  if (!age) return null;
  return (
    <p className={age.perimee ? 'watch-ref regw-fresh is-stale' : 'watch-ref'} data-measure="ageSource">
      {age.resultat === null ? t('freshness.sourceUnknown') : t('freshness.sourceChecked', { when: age.resultat === 0 ? t('freshness.today') : t('freshness.daysAgo', { count: age.resultat }) })}
      {age.perimee && ` · ${t('freshness.sourceStale', { count: age.entrees.frequenceJours ?? 0 })}`}
    </p>
  );
}

/** Steps done over steps due; never a regulatory validation nor a guarantee of compliance. */
export function AdministrativeProgress({ progression }) {
  const { t, i18n } = useTranslation();
  if (!progression) return null;
  return (
    <p className="inv-muted inv-note" data-measure="progressionAdministrative">
      {progression.resultat === null
        ? t(`freshness.reasons.${progression.raison}`)
        : t('freshness.progress', { rate: formatRatio(i18n.language, progression.resultat, { digits: 0 }), done: progression.entrees.validees, due: progression.entrees.exigibles })}{' '}
      {t('freshness.progressNotice')}
    </p>
  );
}

/** Statement balance − platform balance of the latest bank check. */
export function BankGapText({ gap }) {
  const { t, i18n } = useTranslation();
  if (!gap) return null;
  if (gap.resultat === null) return <>{t(`freshness.reasons.${gap.raison}`)}</>;
  return <>{gap.resultat === 0 ? t('freshness.noGap') : t('freshness.gap', { amount: formatAmount(i18n.language, gap.resultat, gap.unite) })}</>;
}

// R60-53 (MES-0062, ECR-0174): the state of the books on the treasury — age of the latest entry, gap of the latest
// bank check — for those who read the ledger.
export function DataStateLine() {
  const { t } = useTranslation();
  const state = useApi('/fin/entreprise/etat-donnees');
  if (!state.data) return null;
  return (
    <p className="inv-muted inv-note" data-measure="etatDonnees">
      {t('exportCenter.dataState')} <AgeText age={state.data.age} /> · {t('freshness.bankGapLabel')} <BankGapText gap={state.data.rapprochement} />
    </p>
  );
}
