import { useTranslation } from 'react-i18next';
import { useApi } from '../../lib/useApi.js';
import { formatMoney } from '../../lib/money.js';
import LoadingState from '../../components/ui/LoadingState.jsx';

// test.txt E9 (2026-12-22): the cross-cutting management indicators — what the organisation's own data answers.
function show(answer, language) {
  const value = answer.resultat;
  if (value === null || value === undefined) return null;
  if (answer.unite === 'ratio') return `${new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value * 100)} %`;
  if (/^[A-Z]{3}$/.test(answer.unite)) return formatMoney(language, Math.round(value), answer.unite);
  return new Intl.NumberFormat(language, { maximumFractionDigits: 2 }).format(value);
}

export default function ManagementIndicators() {
  const { t, i18n } = useTranslation();
  const list = useApi('/fin/entreprise/indicateurs-gestion');
  if (list.status === 'loading' && !list.data) return <LoadingState />;
  const items = list.data?.indicateurs ?? [];
  if (items.length === 0) return null;
  return (
    <section className="public-dashboards" aria-labelledby="mgmt-title">
      <h2 id="mgmt-title">{t('business.mgmt.heading')}</h2>
      <div className="fin-figure-grid">
        {items.map(({ cle, reponse, serie, devise }) => {
          const text = show(reponse, i18n.language);
          return (
            <article key={cle} className={text === null ? 'fin-figure fin-figure-pending' : 'fin-figure'} data-indicator={cle}>
              <h3 className="fin-figure-label">{t(`business.mgmt.ind.${cle}`)}</h3>
              <p className={text === null ? 'fin-figure-value fin-figure-unknown' : 'fin-figure-value'}>{text ?? t('fincludia.notComputed')}</p>
              <p className="fin-howto">{t(`business.mgmt.how.${cle}`)}</p>
              {reponse.avertissements?.[0] && <p className="fin-howto">{reponse.avertissements[0]}</p>}
              {/* IND-0339: the S curve, month by month — planned and paid, cumulative. */}
              {serie?.length > 0 && (
                <table className="inv-table" data-s-curve={serie.length}>
                  <thead><tr><th>{t('business.mgmt.curve.month')}</th><th>{t('business.mgmt.curve.planned')}</th><th>{t('business.mgmt.curve.paid')}</th></tr></thead>
                  <tbody>
                    {serie.map((row) => (
                      <tr key={row.mois}><td>{row.mois}</td><td>{formatMoney(i18n.language, row.prevu, devise)}</td><td>{formatMoney(i18n.language, row.paye, devise)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
