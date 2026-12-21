import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount, formatNumber, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D3 (2026-12-21) — « Apport, crédit ou subvention » (CMP-062): the same amount, horizon and currency for the
// three sources; what each costs, asks for and requires. A comparison stores nothing and is not an offer.

const SOURCES = ['apport', 'credit', 'subvention'];

function Percent({ id, label, optional = true, value, onChange }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)} (%)
        {optional && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type="number" step="any" min="0" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Count({ id, label, value, onChange, required = false }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {!required && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type="number" step="1" min="0" value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} />
    </label>
  );
}

const ratio = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')) / 100);
const whole = (raw) => (raw === undefined || raw === '' ? null : Math.round(Number(String(raw).replace(',', '.'))));

export default function FundingChoice({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.funding.${key}`, options);
  const currency = business.currency;
  const [v, setV] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const set = (key) => (value) => setV((p) => ({ ...p, [key]: value }));
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  const pct = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatRatio(i18n.language, value));
  const months = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : t('fincludia.months', { count: value }));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, currency, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const body = {
        amount: toMinorUnits(v.amount, currency),
        months: whole(v.months),
        own: { opportunityRate: ratio(v.opportunityRate), dilution: ratio(v.dilution), valuation: minor(v.valuation) },
        loan: { annualRate: ratio(v.annualRate), feesRate: ratio(v.feesRate), insuranceRate: ratio(v.insuranceRate), guarantee: minor(v.guarantee) },
        grant: { grantShare: ratio(v.grantShare), delayMonths: whole(v.delayMonths), reportingMonths: whole(v.reportingMonths) },
      };
      setResult(await api.post('/fin/entreprise/comparateurs/financement', body));
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  const best = (criterion, option) => (result?.meilleurs?.[criterion] ?? []).includes(option.option);
  const name = (o) => k(`option.${o.option === 'apport' ? o.nature : o.option}`);
  const rows = result?.options
    ? [
        { group: 'cash' },
        { key: 'decaisseAuDepart', criterion: 'decaisseAuDepart', of: (o) => money(o.cash.decaisseAuDepart) },
        { key: 'mensualite', of: (o) => money(o.cash.mensualite) },
        { key: 'totalDecaisse', criterion: 'totalDecaisse', of: (o) => money(o.cash.totalDecaisse) },
        { key: 'fondsObtenus', of: (o) => money(o.cash.fondsObtenus) },
        { key: 'delai', criterion: 'delai', of: (o) => months(o.cash.delaiMois) },
        { key: 'aPrefinancer', of: (o) => money(o.cash.aPrefinancer) },
        { group: 'cost' },
        { key: 'coutTotal', criterion: 'coutTotal', of: (o) => money(o.cout.total) },
        { key: 'frais', of: (o) => money(o.cout.detail.frais) },
        { key: 'interets', of: (o) => money(o.cout.detail.interets) },
        { key: 'assurance', of: (o) => money(o.cout.detail.assurance) },
        { key: 'opportunite', of: (o) => (o.option === 'apport' && o.nature === 'own' ? money(o.cout.detail.opportunite) : '—') },
        { key: 'valeurCedee', of: (o) => (o.option === 'apport' && o.nature === 'partner' ? money(o.cout.detail.valeurCedee) : '—') },
        { key: 'tauxAnnuelSimple', of: (o) => pct(o.cout.tauxAnnuelSimple) },
        { group: 'control' },
        { key: 'dilution', criterion: 'controle', of: (o) => pct(o.controle.dilution) },
        { key: 'garantie', of: (o) => money(o.controle.garantie) },
        { key: 'obligations', list: true, of: (o) => o.controle.obligations.map((x) => k(`obligation.${x}`)) },
        { group: 'dossier' },
        { key: 'pieces', list: true, of: (o) => o.dossier.map((x) => k(`document.${x}`)) },
        { group: 'risks' },
        { key: 'risques', list: true, of: (o) => o.risques.map((x) => k(`risk.${x}`)) },
      ]
    : [];

  return (
    <form className="business-form" id="funding-choice" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <div className="tools-options">
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('shared'))}</legend>
          <AmountField id="fc-amount" label={k('amount')} currency={currency} value={v.amount ?? ''} onChange={set('amount')} required />
          <Count id="fc-months" label={k('months')} value={v.months} onChange={set('months')} required />
        </fieldset>
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.own'))}</legend>
          <Percent id="fc-opportunity" label={k('opportunityRate')} value={v.opportunityRate} onChange={set('opportunityRate')} />
          <Percent id="fc-dilution" label={k('dilution')} value={v.dilution} onChange={set('dilution')} />
          <AmountField id="fc-valuation" label={k('valuation')} currency={currency} value={v.valuation ?? ''} onChange={set('valuation')} />
        </fieldset>
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.credit'))}</legend>
          <Percent id="fc-rate" label={k('annualRate')} optional={false} value={v.annualRate} onChange={set('annualRate')} />
          <Percent id="fc-fees" label={k('feesRate')} value={v.feesRate} onChange={set('feesRate')} />
          <Percent id="fc-insurance" label={k('insuranceRate')} value={v.insuranceRate} onChange={set('insuranceRate')} />
          <AmountField id="fc-guarantee" label={k('guarantee')} currency={currency} value={v.guarantee ?? ''} onChange={set('guarantee')} />
        </fieldset>
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.subvention'))}</legend>
          <Percent id="fc-grant" label={k('grantShare')} optional={false} value={v.grantShare} onChange={set('grantShare')} />
          <Count id="fc-delay" label={k('delayMonths')} value={v.delayMonths} onChange={set('delayMonths')} />
          <Count id="fc-reporting" label={k('reportingMonths')} value={v.reportingMonths} onChange={set('reportingMonths')} />
        </fieldset>
      </div>
      <Button type="submit" variant="secondary">
        <Scale size={16} aria-hidden="true" />
        {t('business.tools.sim.compare')}
      </Button>
      {error && <p className="form-error">{error}</p>}
      {result && !result.calculable && <p className="form-error">{k(`warning.${result.avertissements[0]}`)}</p>}
      {result?.calculable && (
        <div className="pilot-table-wrap" id="funding-choice-result">
          {result.avertissements.length > 0 && (
            <ul className="inv-note">
              {result.avertissements.map((w) => (
                <li key={w}>{k(`warning.${w}`)}</li>
              ))}
            </ul>
          )}
          <table className="pilot-table funding-compare">
            <thead>
              <tr>
                <th scope="col"> </th>
                {result.options.map((o) => (
                  <th key={o.option} scope="col">
                    {name(o)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.group ? (
                  <tr key={row.group}>
                    <th scope="colgroup" colSpan={SOURCES.length + 1}>
                      {k(`group.${row.group}`)}
                    </th>
                  </tr>
                ) : (
                  <tr key={row.key}>
                    <th scope="row">{k(`row.${row.key}`)}</th>
                    {result.options.map((o) => (
                      <td key={o.option} data-lowest={row.criterion && best(row.criterion, o) ? 'true' : undefined} className={row.list ? 'funding-compare__list' : undefined}>
                        {row.list ? (
                          row.of(o).length ? (
                            <ul>
                              {row.of(o).map((x) => (
                                <li key={x}>{x}</li>
                              ))}
                            </ul>
                          ) : (
                            '—'
                          )
                        ) : (
                          row.of(o)
                        )}
                        {row.criterion && best(row.criterion, o) && <span className="label-tag">{k('lowest')}</span>}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <p className="inv-muted">{k('note', { amount: formatNumber(i18n.language, result.horizonMois, { digits: 0 }) })}</p>
        </div>
      )}
    </form>
  );
}
