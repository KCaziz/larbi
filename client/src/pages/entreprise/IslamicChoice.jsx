import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scale } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D8 (2026-12-22) — « Crédit conventionnel ou finance islamique » (CMP-017 / CMP-061): the same asset, the same
// horizon and the same contribution, financed by a conventional credit, a Murabaha (a contractual price) or an Ijara
// (a rent, ownership at the end). An Islamic offer is never shown as an interest rate. No advice, nothing stored.

const OPTIONS = ['conventional', 'murabaha', 'ijara'];
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));
const ratio = (raw) => (decimal(raw) === null ? null : decimal(raw) / 100);

function Text({ id, label, value, onChange, step = 'any', required = false }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {!required && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type="number" min="0" step={step} value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} />
    </label>
  );
}

export default function IslamicChoice({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.islamic.${key}`, options);
  const currency = business.currency;
  const [form, setForm] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const set = (key) => (value) => setForm((p) => ({ ...p, [key]: value }));
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, currency, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/conventionnel-islamique', {
          amount: toMinorUnits(form.amount, currency),
          months: Math.round(Number(form.months)),
          contribution: minor(form.contribution),
          conventional: { annualRate: ratio(form.rate), feesRate: ratio(form.cFees), insuranceRate: ratio(form.insurance) },
          murabaha: { margin: minor(form.margin), feesRate: ratio(form.mFees) },
          ijara: { monthlyRent: minor(form.rent), purchasePrice: minor(form.purchase), feesRate: ratio(form.jFees) },
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  // A tie among every option names nobody: the tag only helps when it tells them apart.
  const tag = (criterion, key) => {
    const named = result?.meilleurs?.[criterion] ?? [];
    return named.includes(key) && named.length < Object.keys(result.options).length && <span className="label-tag">{k(`best.${criterion}`)}</span>;
  };
  const rows = result?.calculable
    ? [
        { group: 'cash' },
        { key: 'cashInitial', of: (o, key) => <>{money(o.cashInitial)}{tag('cashInitial', key)}</> },
        { key: 'instalment', of: (o, key) => <>{money(o.mensualite)}{tag('mensualite', key)}</> },
        { group: 'cost' },
        { key: 'price', skip: !result.options.murabaha, of: (o) => (o.prixContractuel === undefined ? '—' : money(o.prixContractuel)) },
        { key: 'total', of: (o, key) => <>{money(o.coutTotal)}{tag('coutTotal', key)}</> },
        { key: 'financingCost', of: (o) => money(o.coutDuFinancement) },
        { group: 'calendar' },
        { key: 'calendar', list: true, of: (o) => (o.calendrier ?? []).map((y) => `${k('year', { n: y.annee })} : ${money(y.paye)}`) },
        { group: 'control' },
        { key: 'ownership', of: (o) => k(`ownership.${o.propriete}`) },
        { key: 'documents', list: true, of: (o) => o.documents.map((d) => k(`docs.${d}`)) },
        { key: 'risks', list: true, of: (o) => o.risques.map((r) => k(`risk.${r}`)) },
        { key: 'warnings', list: true, of: (o) => o.avertissements.map((w) => k(`warning.${w}`)) },
      ].filter((row) => !row.skip)
    : [];
  const present = result?.calculable ? OPTIONS.filter((o) => result.options[o]) : [];

  return (
    <form className="business-form" id="islamic-compare" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <fieldset className="inv-lines">
        <legend>{fieldLabel(k('shared'))}</legend>
        <div className="firm-row">
          <AmountField id="ic-amount" label={k('amount')} currency={currency} value={form.amount ?? ''} onChange={set('amount')} required />
          <AmountField id="ic-contribution" label={k('contribution')} currency={currency} value={form.contribution ?? ''} onChange={set('contribution')} />
          <Text id="ic-months" label={k('months')} step="1" value={form.months} onChange={set('months')} required />
        </div>
      </fieldset>
      <div className="tools-options">
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.conventional'))}</legend>
          <Text id="ic-rate" label={k('rate')} value={form.rate} onChange={set('rate')} />
          <Text id="ic-c-fees" label={k('fees')} value={form.cFees} onChange={set('cFees')} />
          <Text id="ic-insurance" label={k('insurance')} value={form.insurance} onChange={set('insurance')} />
        </fieldset>
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.murabaha'))}</legend>
          <AmountField id="ic-margin" label={k('margin')} currency={currency} value={form.margin ?? ''} onChange={set('margin')} />
          <Text id="ic-m-fees" label={k('fees')} value={form.mFees} onChange={set('mFees')} />
        </fieldset>
        <fieldset className="inv-lines">
          <legend>{fieldLabel(k('option.ijara'))}</legend>
          <AmountField id="ic-rent" label={k('rent')} currency={currency} value={form.rent ?? ''} onChange={set('rent')} />
          <AmountField id="ic-purchase" label={k('purchase')} currency={currency} value={form.purchase ?? ''} onChange={set('purchase')} />
          <Text id="ic-j-fees" label={k('fees')} value={form.jFees} onChange={set('jFees')} />
        </fieldset>
      </div>
      <p className="inv-actions">
        <Button type="submit" variant="secondary">
          <Scale size={16} aria-hidden="true" />
          {t('business.tools.sim.compare')}
        </Button>
      </p>
      {error && <p className="form-error">{error}</p>}
      {result && !result.calculable && <p className="form-error">{k('notCalculable')}</p>}
      {result?.calculable && (
        <div className="pilot-table-wrap" id="islamic-compare-result">
          <table className="pilot-table funding-compare">
            <thead>
              <tr>
                <th scope="col"> </th>
                {present.map((o) => (
                  <th key={o} scope="col">{k(`option.${o}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.group ? (
                  <tr key={row.group}>
                    <th scope="colgroup" colSpan={present.length + 1}>{k(`group.${row.group}`)}</th>
                  </tr>
                ) : (
                  <tr key={row.key}>
                    <th scope="row">{k(`row.${row.key}`)}</th>
                    {present.map((o) => {
                      const option = result.options[o];
                      const cell = row.of(option, o);
                      return (
                        <td key={o}>
                          {row.list ? (Array.isArray(cell) && cell.length ? <ul className="funding-compare__list">{cell.map((x) => <li key={x}>{x}</li>)}</ul> : '—') : cell}
                        </td>
                      );
                    })}
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <p className="inv-note">{k('note')}</p>
        </div>
      )}
    </form>
  );
}
