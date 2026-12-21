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

// test.txt D4 (2026-12-21) — « Canaux de transfert documentés » (CMP-089, RGL-0153): the same amount, day and
// recipient for every channel; each channel is a quote the person documents (its fees, its dated and sourced rate, its
// delay, its published restrictions). FINCLUDIA moves no funds, books nothing and stores nothing.

const KINDS = ['bank', 'postal', 'operator', 'other'];
const blank = () => ({ label: '', kind: 'bank' });
const today = () => new Date().toISOString().slice(0, 10);
const ratio = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')) / 100);
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));
const whole = (raw) => (raw === undefined || raw === '' ? null : Math.round(Number(String(raw).replace(',', '.'))));

function Text({ id, label, value, onChange, required = false, type = 'text', step, maxLength }) {
  const { t } = useTranslation();
  return (
    <label>
      <span className="label-text">
        {fieldLabel(label)}
        {!required && <span className="label-tag">{t('fincludia.optional')}</span>}
      </span>
      <input id={id} type={type} step={step} min={type === 'number' ? '0' : undefined} maxLength={maxLength} value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} />
    </label>
  );
}

export default function TransferChoice() {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.transfer.${key}`, options);
  const [shared, setShared] = useState({ sendCurrency: 'EUR', receiveCurrency: 'DZD', transferDate: today() });
  const [channels, setChannels] = useState([blank(), blank()]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const setShare = (key) => (value) => setShared((p) => ({ ...p, [key]: value }));
  const setChannel = (index, key) => (value) => setChannels((rows) => rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  const send = shared.sendCurrency;
  const receive = shared.receiveCurrency;
  const sendMoney = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, send));
  const receiveMoney = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, receive));
  const pct = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatRatio(i18n.language, value));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, send, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/transferts', {
          amount: toMinorUnits(shared.amount, send),
          sendCurrency: send,
          receiveCurrency: receive,
          transferDate: shared.transferDate,
          referenceRate: decimal(shared.referenceRate),
          referenceRateDate: shared.referenceRateDate || null,
          channels: channels.map((c) => ({
            label: c.label.trim(),
            kind: c.kind,
            feeFixed: minor(c.feeFixed),
            feeRate: ratio(c.feeRate),
            rate: decimal(c.rate),
            rateDate: c.rateDate || null,
            rateSource: c.rateSource?.trim() || null,
            delayDays: whole(c.delayDays),
            maxAmount: minor(c.maxAmount),
            restrictions: c.restrictions?.trim() || null,
            source: c.source?.trim() || null,
          })),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  const best = (criterion, index) => (result?.meilleurs?.[criterion] ?? []).includes(index);
  const tag = (criterion, index) => best(criterion, index) && <span className="label-tag">{k(`best.${criterion}`)}</span>;
  const rows = result?.canaux
    ? [
        { key: 'net', of: (c, i) => <>{receiveMoney(c.netRecuTheorique)}{tag('netRecu', i)}</> },
        { key: 'fees', of: (c, i) => <>{sendMoney(c.frais.total)}{tag('frais', i)}</> },
        { key: 'feesDetail', of: (c) => k('feesDetail', { fixed: sendMoney(c.frais.fixes), share: sendMoney(c.frais.proportionnels) }) },
        { key: 'totalCost', of: (c) => pct(c.coutTotalPart) },
        { key: 'rate', of: (c) => (c.taux ? `${c.taux.valeur} (${c.taux.date ? formatDate(i18n.language, c.taux.date) : '—'})` : t('fincludia.notComputed')) },
        { key: 'rateSource', of: (c) => c.taux?.source ?? '—' },
        { key: 'delay', of: (c, i) => <>{c.delaiJours === null ? '—' : t('fincludia.days', { count: c.delaiJours })}{tag('delai', i)}</> },
        { key: 'ceiling', of: (c) => (c.plafond === null ? '—' : sendMoney(c.plafond)) },
        { key: 'restrictions', list: true, of: (c) => (c.restrictions ? [c.restrictions] : []) },
        { key: 'warnings', list: true, of: (c) => c.avertissements.map((w) => k(`warning.${w}`)) },
      ]
    : [];

  return (
    <form className="business-form" id="transfer-choice" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <fieldset className="inv-lines">
        <legend>{fieldLabel(k('shared'))}</legend>
        <div className="firm-row">
          <AmountField id="tc-amount" label={k('amount')} currency={send} value={shared.amount ?? ''} onChange={setShare('amount')} required />
          <label>
            <span className="label-text">{fieldLabel(k('sendCurrency'))}</span>
            <CurrencySelect id="tc-send" value={send} onChange={setShare('sendCurrency')} exclude={receive} />
          </label>
          <label>
            <span className="label-text">{fieldLabel(k('receiveCurrency'))}</span>
            <CurrencySelect id="tc-receive" value={receive} onChange={setShare('receiveCurrency')} exclude={send} />
          </label>
          <Text id="tc-date" label={k('transferDate')} type="date" value={shared.transferDate} onChange={setShare('transferDate')} required />
        </div>
        <div className="firm-row">
          <Text id="tc-ref" label={k('referenceRate')} type="number" step="any" value={shared.referenceRate} onChange={setShare('referenceRate')} />
          <Text id="tc-ref-date" label={k('referenceRateDate')} type="date" value={shared.referenceRateDate} onChange={setShare('referenceRateDate')} />
        </div>
      </fieldset>
      <div className="tools-options">
        {channels.map((c, i) => (
          <fieldset key={i} className="inv-lines" data-channel>
            <legend>{fieldLabel(k('channel', { n: i + 1 }))}</legend>
            <Text id={`tc-${i}-label`} label={k('label')} value={c.label} onChange={setChannel(i, 'label')} required maxLength={80} />
            <label>
              <span className="label-text">{fieldLabel(k('kind'))}</span>
              <select id={`tc-${i}-kind`} value={c.kind} onChange={(e) => setChannel(i, 'kind')(e.target.value)}>
                {KINDS.map((x) => (
                  <option key={x} value={x}>
                    {k(`kinds.${x}`)}
                  </option>
                ))}
              </select>
            </label>
            <AmountField id={`tc-${i}-fixed`} label={k('feeFixed', { currency: send })} currency={send} value={c.feeFixed ?? ''} onChange={setChannel(i, 'feeFixed')} />
            <Text id={`tc-${i}-percent`} label={k('feeRate')} type="number" step="any" value={c.feeRate} onChange={setChannel(i, 'feeRate')} />
            <Text id={`tc-${i}-rate`} label={k('rate', { send, receive })} type="number" step="any" value={c.rate} onChange={setChannel(i, 'rate')} />
            <Text id={`tc-${i}-rate-date`} label={k('rateDate')} type="date" value={c.rateDate} onChange={setChannel(i, 'rateDate')} />
            <Text id={`tc-${i}-rate-source`} label={k('rateSource')} value={c.rateSource} onChange={setChannel(i, 'rateSource')} maxLength={200} />
            <Text id={`tc-${i}-delay`} label={k('delayDays')} type="number" step="1" value={c.delayDays} onChange={setChannel(i, 'delayDays')} />
            <AmountField id={`tc-${i}-max`} label={k('maxAmount')} currency={send} value={c.maxAmount ?? ''} onChange={setChannel(i, 'maxAmount')} />
            <Text id={`tc-${i}-restrictions`} label={k('restrictions')} value={c.restrictions} onChange={setChannel(i, 'restrictions')} maxLength={300} />
            {channels.length > 1 && (
              <Button type="button" variant="ghost" onClick={() => setChannels((rows) => rows.filter((_, x) => x !== i))}>
                <Trash2 size={14} aria-hidden="true" /> {k('removeChannel')}
              </Button>
            )}
          </fieldset>
        ))}
      </div>
      <p className="inv-actions">
        {channels.length < 5 && (
          <Button type="button" variant="ghost" onClick={() => setChannels((rows) => [...rows, blank()])}>
            <Plus size={14} aria-hidden="true" /> {k('addChannel')}
          </Button>
        )}
        <Button type="submit" variant="secondary">
          <Scale size={16} aria-hidden="true" />
          {t('business.tools.sim.compare')}
        </Button>
      </p>
      {error && <p className="form-error">{error}</p>}
      {result && !result.calculable && <p className="form-error">{k('warning.amountDateAndChannelsRequired')}</p>}
      {result?.calculable && (
        <div className="pilot-table-wrap" id="transfer-choice-result">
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
                {result.canaux.map((c) => (
                  <th key={c.indice} scope="col">
                    {c.libelle}
                    <br />
                    <span className="inv-muted">{k(`kinds.${c.nature}`)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{k(`row.${row.key}`)}</th>
                  {result.canaux.map((c, i) => (
                    <td key={c.indice} className={row.list ? 'funding-compare__list' : undefined}>
                      {row.list ? (
                        row.of(c, i).length ? (
                          <ul>
                            {row.of(c, i).map((x) => (
                              <li key={x}>{x}</li>
                            ))}
                          </ul>
                        ) : (
                          '—'
                        )
                      ) : (
                        row.of(c, i)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="inv-muted">{k('note')}</p>
        </div>
      )}
    </form>
  );
}
