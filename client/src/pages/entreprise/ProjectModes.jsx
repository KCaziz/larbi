import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Scale, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { CurrencySelect } from '../../components/fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D5 (2026-12-21) — « Projet Algérie : modes de réalisation » (CMP-088): the same project carried out in
// two to four ways, each with its documented quote. Total cost, gap and expected progress, side by side. No advice,
// nothing stored; a hypothesis or a quote that cannot be checked is said.

const MODES = ['direct', 'turnkey', 'delegated', 'other'];
const blank = (mode = 'direct') => ({ label: '', mode });
const today = () => new Date().toISOString().slice(0, 10);
const ratio = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')) / 100);
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));
const whole = (raw) => (raw === undefined || raw === '' ? null : Math.round(Number(String(raw).replace(',', '.'))));

function Text({ id, label, value, onChange, required = false, type = 'text', step, maxLength, hint }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {!required && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type={type} step={step} min={type === 'number' ? '0' : undefined} maxLength={maxLength} value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} />
      {hint && <small className="inv-muted">{hint}</small>}
    </label>
  );
}

export default function ProjectModes({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.modes.${key}`, options);
  const [shared, setShared] = useState({ currency: business.currency, startDate: today() });
  const [scenarios, setScenarios] = useState([blank('direct'), blank('turnkey')]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const currency = shared.currency;
  const setShare = (key) => (value) => setShared((p) => ({ ...p, [key]: value }));
  const setScenario = (index, key) => (value) => setScenarios((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const money = (value, code = currency) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, code));
  const pct = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatRatio(i18n.language, value));
  const minor = (raw, code) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, code, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/modes-realisation', {
          currency,
          budget: minor(shared.budget, currency),
          startDate: shared.startDate,
          checkMonth: whole(shared.checkMonth),
          scenarios: scenarios.map((s) => {
            const quoteCurrency = s.quoteCurrency || currency;
            return {
              label: s.label.trim(),
              mode: s.mode,
              provider: s.provider?.trim() || null,
              quoteAmount: toMinorUnits(s.quoteAmount, quoteCurrency),
              quoteCurrency,
              rate: quoteCurrency === currency ? null : decimal(s.rate),
              rateDate: quoteCurrency === currency ? null : s.rateDate || null,
              rateSource: quoteCurrency === currency ? null : s.rateSource?.trim() || null,
              quoteRef: s.quoteRef?.trim() || null,
              quoteDate: s.quoteDate || null,
              quoteValidUntil: s.quoteValidUntil || null,
              supervisionRate: ratio(s.supervisionRate),
              contingencyRate: ratio(s.contingencyRate),
              otherCosts: minor(s.otherCosts, currency),
              durationMonths: whole(s.durationMonths),
              advanceRate: ratio(s.advanceRate),
              retentionRate: ratio(s.retentionRate),
              guaranteeRate: ratio(s.guaranteeRate),
            };
          }),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  const best = (criterion, index) => (result?.meilleurs?.[criterion] ?? []).includes(index);
  const tag = (criterion, index) => best(criterion, index) && <span className="label-tag">{k(`best.${criterion}`)}</span>;
  const rows = result?.scenarios
    ? [
        { group: 'cost' },
        { key: 'quote', of: (s) => money(s.cout.devis) },
        { key: 'supervision', of: (s) => money(s.cout.supervision) },
        { key: 'contingency', of: (s) => money(s.cout.aleas) },
        { key: 'other', of: (s) => money(s.cout.autres) },
        { key: 'total', of: (s, i) => <>{money(s.cout.total)}{tag('coutTotal', i)}</> },
        { key: 'gapBudget', skip: result.budget === null, of: (s) => (s.ecartBudget === null ? t('fincludia.notComputed') : `${s.ecartBudget > 0 ? '+' : ''}${money(s.ecartBudget)}`) },
        { key: 'gapCheapest', of: (s) => (s.ecartMoinsCher === null ? t('fincludia.notComputed') : `${s.ecartMoinsCher > 0 ? '+' : ''}${money(s.ecartMoinsCher)}`) },
        { group: 'delay' },
        { key: 'duration', of: (s, i) => <>{s.delai.mois === null ? '—' : t('fincludia.months', { count: s.delai.mois })}{tag('delai', i)}</> },
        { key: 'end', of: (s) => (s.delai.finPrevue ? formatDate(i18n.language, s.delai.finPrevue) : '—') },
        { key: 'progress', skip: !result.scenarios.some((s) => s.avancement), of: (s) => (s.avancement ? pct(s.avancement.part) : '—') },
        { key: 'paid', skip: !result.scenarios.some((s) => s.avancement), of: (s) => (s.avancement ? money(s.avancement.paye) : '—') },
        { key: 'remaining', skip: !result.scenarios.some((s) => s.avancement), of: (s) => (s.avancement ? money(s.avancement.resteAPayer) : '—') },
        { group: 'guarantees' },
        { key: 'advance', of: (s) => money(s.garanties.avance) },
        { key: 'unguaranteed', of: (s, i) => <>{money(s.garanties.avanceNonGarantie)}{tag('exposition', i)}</> },
        { key: 'retention', of: (s) => money(s.garanties.retenueTotale) },
        { group: 'quote' },
        { key: 'quoteRef', of: (s) => [s.devisReference.reference, s.devisReference.date ? formatDate(i18n.language, s.devisReference.date) : null].filter(Boolean).join(' — ') || '—' },
        { key: 'provider', of: (s) => s.prestataire ?? '—' },
        { group: 'risks' },
        { key: 'risks', list: true, of: (s) => s.risques.map((x) => k(`risk.${x}`)) },
        { key: 'warnings', list: true, of: (s) => s.avertissements.map((w) => k(`warning.${w}`)) },
      ].filter((row) => !row.skip)
    : [];

  return (
    <form className="business-form" id="project-modes" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <fieldset className="inv-lines">
        <legend>{fieldLabel(k('shared'))}</legend>
        <div className="firm-row">
          <label>
            <span className="label-text">{fieldLabel(k('currency'))}</span>
            <CurrencySelect id="pm-currency" value={currency} onChange={setShare('currency')} />
          </label>
          <AmountField id="pm-budget" label={k('budget')} currency={currency} value={shared.budget ?? ''} onChange={setShare('budget')} />
          <Text id="pm-start" label={k('startDate')} type="date" value={shared.startDate} onChange={setShare('startDate')} required />
          <Text id="pm-check" label={k('checkMonth')} type="number" step="1" value={shared.checkMonth} onChange={setShare('checkMonth')} />
        </div>
      </fieldset>
      <div className="tools-options">
        {scenarios.map((s, i) => {
          const quoteCurrency = s.quoteCurrency || currency;
          const foreign = quoteCurrency !== currency;
          return (
            <fieldset key={i} className="inv-lines" data-scenario>
              <legend>{fieldLabel(k('scenario', { n: i + 1 }))}</legend>
              <Text id={`pm-${i}-label`} label={k('label')} value={s.label} onChange={setScenario(i, 'label')} required maxLength={80} />
              <label>
                <span className="label-text">{fieldLabel(k('mode'))}</span>
                <select id={`pm-${i}-mode`} value={s.mode} onChange={(e) => setScenario(i, 'mode')(e.target.value)}>
                  {MODES.map((m) => (
                    <option key={m} value={m}>
                      {k(`modes.${m}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Text id={`pm-${i}-provider`} label={k('provider')} value={s.provider} onChange={setScenario(i, 'provider')} maxLength={120} />
              <AmountField id={`pm-${i}-quote`} label={k('quoteAmount')} currency={quoteCurrency} value={s.quoteAmount ?? ''} onChange={setScenario(i, 'quoteAmount')} required />
              <label>
                <span className="label-text">{fieldLabel(k('quoteCurrency'))}</span>
                <CurrencySelect id={`pm-${i}-quote-currency`} value={quoteCurrency} onChange={setScenario(i, 'quoteCurrency')} />
              </label>
              {foreign && (
                <>
                  <Text id={`pm-${i}-rate`} label={k('rate', { from: quoteCurrency, to: currency })} type="number" step="any" value={s.rate} onChange={setScenario(i, 'rate')} />
                  <Text id={`pm-${i}-rate-date`} label={k('rateDate')} type="date" value={s.rateDate} onChange={setScenario(i, 'rateDate')} />
                  <Text id={`pm-${i}-rate-source`} label={k('rateSource')} value={s.rateSource} onChange={setScenario(i, 'rateSource')} maxLength={200} />
                </>
              )}
              <Text id={`pm-${i}-ref`} label={k('quoteRef')} value={s.quoteRef} onChange={setScenario(i, 'quoteRef')} maxLength={80} />
              <Text id={`pm-${i}-quote-date`} label={k('quoteDate')} type="date" value={s.quoteDate} onChange={setScenario(i, 'quoteDate')} />
              <Text id={`pm-${i}-valid`} label={k('quoteValidUntil')} type="date" value={s.quoteValidUntil} onChange={setScenario(i, 'quoteValidUntil')} />
              <Text id={`pm-${i}-supervision`} label={k('supervisionRate')} type="number" step="any" value={s.supervisionRate} onChange={setScenario(i, 'supervisionRate')} />
              <Text id={`pm-${i}-contingency`} label={k('contingencyRate')} type="number" step="any" value={s.contingencyRate} onChange={setScenario(i, 'contingencyRate')} />
              <AmountField id={`pm-${i}-other`} label={k('otherCosts')} currency={currency} value={s.otherCosts ?? ''} onChange={setScenario(i, 'otherCosts')} />
              <Text id={`pm-${i}-duration`} label={k('durationMonths')} type="number" step="1" value={s.durationMonths} onChange={setScenario(i, 'durationMonths')} required />
              <Text id={`pm-${i}-advance`} label={k('advanceRate')} type="number" step="any" value={s.advanceRate} onChange={setScenario(i, 'advanceRate')} />
              <Text id={`pm-${i}-retention`} label={k('retentionRate')} type="number" step="any" value={s.retentionRate} onChange={setScenario(i, 'retentionRate')} />
              <Text id={`pm-${i}-guarantee`} label={k('guaranteeRate')} type="number" step="any" value={s.guaranteeRate} onChange={setScenario(i, 'guaranteeRate')} />
              {scenarios.length > 1 && (
                <Button type="button" variant="ghost" onClick={() => setScenarios((rows) => rows.filter((_, x) => x !== i))}>
                  <Trash2 size={14} aria-hidden="true" /> {k('removeScenario')}
                </Button>
              )}
            </fieldset>
          );
        })}
      </div>
      <p className="inv-actions">
        {scenarios.length < 4 && (
          <Button type="button" variant="ghost" onClick={() => setScenarios((rows) => [...rows, blank()])}>
            <Plus size={14} aria-hidden="true" /> {k('addScenario')}
          </Button>
        )}
        <Button type="submit" variant="secondary">
          <Scale size={16} aria-hidden="true" />
          {t('business.tools.sim.compare')}
        </Button>
      </p>
      {error && <p className="form-error">{error}</p>}
      {result && !result.calculable && <p className="form-error">{k('warning.startAndScenariosRequired')}</p>}
      {result?.calculable && (
        <div className="pilot-table-wrap" id="project-modes-result">
          <table className="pilot-table funding-compare">
            <thead>
              <tr>
                <th scope="col"> </th>
                {result.scenarios.map((s) => (
                  <th key={s.indice} scope="col">
                    {s.libelle}
                    <br />
                    <span className="inv-muted">{k(`modes.${s.mode}`)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.group ? (
                  <tr key={row.group}>
                    <th scope="colgroup" colSpan={result.scenarios.length + 1}>
                      {k(`group.${row.group}`)}
                    </th>
                  </tr>
                ) : (
                  <tr key={row.key}>
                    <th scope="row">{k(`row.${row.key}`)}</th>
                    {result.scenarios.map((s, i) => (
                      <td key={s.indice} className={row.list ? 'funding-compare__list' : undefined}>
                        {row.list ? (
                          row.of(s, i).length ? (
                            <ul>
                              {row.of(s, i).map((x) => (
                                <li key={x}>{x}</li>
                              ))}
                            </ul>
                          ) : (
                            '—'
                          )
                        ) : (
                          row.of(s, i)
                        )}
                      </td>
                    ))}
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <p className="inv-muted">{k('note')}</p>
        </div>
      )}
    </form>
  );
}
