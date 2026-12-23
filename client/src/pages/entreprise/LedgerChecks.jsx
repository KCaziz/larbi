import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { formatAmount, formatDate } from '../../lib/format.js';
import { Measure } from './SalesMeasures.jsx';

// R61-2 (2026-12-22): the checks of the books, above every view of the accounting screen (CAL-0256, 0259, 0255,
// 0215). A balance of 0 says « balanced »; a measure without data says why.

export default function LedgerChecks({ measures }) {
  const { t, i18n } = useTranslation();
  const titleId = useId();
  if (!measures) return null;
  const { equilibre, automatiques, couverture, rapprochement, ecrituresDesequilibrees, devise } = measures;
  const balanced = (answer) => answer?.resultat === 0;
  return (
    <section aria-labelledby={titleId} className="ledger-checks">
      <h3 id={titleId} className="pilot-subtitle">
        {t('ledgerMeasures.title')}
      </h3>
      <ul className="customers-figures">
        {balanced(equilibre) ? (
          <li data-measure="equilibre">
            <span>{t('ledgerMeasures.labels.equilibre')}</span>
            <strong>{t('ledgerMeasures.balanced')}</strong>
            <small>{t('ledgerMeasures.entriesCount', { count: equilibre.entrees.ecritures })}</small>
          </li>
        ) : (
          <Measure id="equilibre" label={t('ledgerMeasures.labels.equilibre')} answer={equilibre} />
        )}
        <li data-measure="desequilibrees">
          <span>{t('ledgerMeasures.labels.unbalanced')}</span>
          <strong>{ecrituresDesequilibrees}</strong>
        </li>
        {automatiques.resultat === null ? (
          <Measure id="automatiques" label={t('ledgerMeasures.labels.automatiques')} answer={automatiques} />
        ) : (
          <li data-measure="automatiques">
            <span>{t('ledgerMeasures.labels.automatiques')}</span>
            <strong>{balanced(automatiques) ? t('ledgerMeasures.balanced') : formatAmount(i18n.language, automatiques.resultat, devise)}</strong>
            <small>{t('ledgerMeasures.autoDetail', { count: automatiques.entrees.ecritures, doubles: automatiques.entrees.doublons })}</small>
          </li>
        )}
        <Measure id="couverture" label={t('ledgerMeasures.labels.couverture')} answer={couverture} />
        {/* MES-0473: anomalies closed ÷ anomalies found, from the organisation's own journal of anomalies. */}
        {measures.tauxCorrection && <Measure id="tauxCorrection" label={t('ledgerMeasures.labels.tauxCorrection')} answer={measures.tauxCorrection} />}
        <li data-measure="rapprochement">
          <span>{t('ledgerMeasures.labels.rapprochement')}</span>
          <strong className={rapprochement.resultat === null ? 'fin-figure-unknown' : undefined}>
            {rapprochement.resultat === null ? t('fincludia.notComputed') : balanced(rapprochement) ? t('ledgerMeasures.noGap') : formatAmount(i18n.language, rapprochement.resultat, devise)}
          </strong>
          <small>
            {rapprochement.resultat === null
              ? t(`salesMeasures.reasons.${rapprochement.raison}`)
              : t('ledgerMeasures.checkDetail', { account: rapprochement.entrees.compte, date: formatDate(i18n.language, rapprochement.entrees.date) })}
          </small>
        </li>
      </ul>
      {/* MES-0465: the overall check of the balance — balance gap, balance-sheet gap, depreciation and provisions. */}
      {measures.ensemble && (
        <div id="ledger-overall-check" data-state={measures.ensemble.etat}>
          <p>
            <strong>{t(`ledgerMeasures.overall.states.${measures.ensemble.etat}`)}</strong>
          </p>
          <ul className="customers-figures">
            {measures.ensemble.controles.map((c) => (
              <li key={c.cle} data-check={c.cle} data-state={c.etat}>
                <span>{t(`ledgerMeasures.overall.checks.${c.cle}`)}</span>
                <strong>{c.etat === 'ecart' ? formatAmount(i18n.language, c.valeur, devise) : t(`ledgerMeasures.overall.results.${c.etat}`)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
