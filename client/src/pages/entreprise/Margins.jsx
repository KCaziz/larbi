import { useTranslation } from 'react-i18next';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatRatio } from '../../lib/format.js';

// TST-00109 and TST-00118 (2026-12-24): the margin by product and by client, read from the stock the invoices drew. A margin
// that cannot be computed (a lot without its cost) reads « non calculé », never 100 %. Shown only when goods were sold.
export default function Margins({ currency }) {
  const { t, i18n } = useTranslation();
  const state = useApi('/fin/entreprise/marges');
  const data = state.data;
  if (!data || data.produits.length === 0) return null;
  const money = (v) => (v === null || v === undefined ? t('margins.notComputed') : formatAmount(i18n.language, v, data.devise ?? currency));
  const share = (v) => (v === null || v === undefined ? t('margins.notComputed') : formatRatio(i18n.language, v));
  return (
    <section className="business-block" data-margins="yes" aria-labelledby="margins-title">
      <h3 id="margins-title">{t('margins.title')}</h3>
      <p className="inv-muted">{t('margins.basis', { rate: share(data.tauxMargeGlobal) })}</p>
      <table className="inv-table" data-margins-table="products">
        <thead><tr><th>{t('margins.product')}</th><th>{t('margins.revenue')}</th><th>{t('margins.cost')}</th><th>{t('margins.margin')}</th><th>{t('margins.rate')}</th></tr></thead>
        <tbody>
          {data.produits.map((p) => (
            <tr key={p.id}><td>{p.produit}</td><td>{money(p.chiffreAffaires)}</td><td>{money(p.cout)}</td><td>{money(p.marge)}</td><td>{share(p.tauxMarge)}</td></tr>
          ))}
        </tbody>
      </table>
      <table className="inv-table" data-margins-table="clients">
        <thead><tr><th>{t('margins.client')}</th><th>{t('margins.revenue')}</th><th>{t('margins.goods')}</th><th>{t('margins.margin')}</th><th>{t('margins.rate')}</th></tr></thead>
        <tbody>
          {data.clients.map((c) => (
            <tr key={c.id ?? 'none'} data-thin-margin={c.grosCaFaibleMarge ? 'yes' : 'no'}>
              <td>{c.client ?? t('margins.noClient')}{c.grosCaFaibleMarge && <span className="business-document-warning"> {t('margins.thin')}</span>}</td>
              <td>{money(c.chiffreAffaires)}</td><td>{money(c.chiffreAffairesMarchandises)}</td><td>{money(c.marge)}</td><td>{share(c.tauxMarge)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="inv-muted">{t('margins.note')}</p>
    </section>
  );
}
