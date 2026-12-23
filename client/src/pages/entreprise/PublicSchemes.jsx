import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Scale, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount, formatDate, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D7 (2026-12-21) — « Comparateur de solutions et dispositifs » (ECR-0184 / CMP-019 / CMP-020): up to three
// schemes or offers — ANADE, ANGEM, CNAC, AAPI, a bank — each documented by the person with its dated source. No
// ceiling or condition is supposed here; an eligibility is never shown as acquired unless the person confirmed it
// with the body. Neutral ranking on explicit criteria, among the sources that are given and dated. Nothing is stored.

const ORGANISMS = ['anade', 'angem', 'cnac', 'aapi', 'bank', 'other'];
const today = () => new Date().toISOString().slice(0, 10);
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));
const ratio = (raw) => (decimal(raw) === null ? null : decimal(raw) / 100);
const blank = (organism = 'anade') => ({ label: '', organism });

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

export default function PublicSchemes({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.schemes.${key}`, options);
  const currency = business.currency;
  const [shared, setShared] = useState({});
  const [schemes, setSchemes] = useState([blank('anade'), blank('bank')]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const setShare = (key) => (value) => setShared((p) => ({ ...p, [key]: value }));
  const setScheme = (i, key) => (value) => setSchemes((rows) => rows.map((row, x) => (x === i ? { ...row, [key]: value } : row)));
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  const minor = (raw) => (raw === undefined || raw === '' ? null : toMinorUnits(raw, currency, { allowZero: true }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      setResult(
        await api.post('/fin/entreprise/comparateurs/dispositifs', {
          amount: toMinorUnits(shared.amount, currency),
          months: shared.months ? Math.round(Number(shared.months)) : null,
          today: today(),
          schemes: schemes.map((s) => ({
            label: s.label.trim(),
            organism: s.organism,
            source: s.source?.trim() || null,
            sourceDate: s.sourceDate || null,
            ceiling: minor(s.ceiling),
            personalShareRate: ratio(s.personalShare),
            annualRate: ratio(s.annualRate),
            feesRate: ratio(s.feesRate),
            guarantee: s.guarantee?.trim() || null,
            delayDays: s.delayDays ? Math.round(Number(s.delayDays)) : null,
            conditions: s.conditions?.trim() || null,
            documents: s.documents?.trim() || null,
            eligibilityConfirmed: s.eligibilityConfirmed === true,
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
  const rows = result?.calculable
    ? [
        { group: 'need' },
        { key: 'coverage', of: (d, i) => <>{d.couverture === null ? '—' : formatRatio(i18n.language, d.couverture)}{tag('couverture', i)}</> },
        { key: 'ceiling', of: (d) => money(d.plafond) },
        { key: 'personal', of: (d, i) => <>{money(d.apportPersonnel)}{tag('apport', i)}</> },
        { key: 'personalShare', of: (d) => (d.apportRelatif === null || d.apportRelatif === undefined ? '—' : formatRatio(i18n.language, d.apportRelatif)) },
        { key: 'leftToFinance', of: (d) => money(d.resteAFinancer ?? null) },
        { group: 'cost' },
        { key: 'instalment', of: (d) => money(d.cout?.mensualite ?? null) },
        { key: 'interest', of: (d) => money(d.cout?.interets ?? null) },
        { key: 'fees', of: (d) => money(d.cout?.frais ?? null) },
        { key: 'total', of: (d, i) => <>{money(d.cout?.total ?? null)}{tag('coutTotal', i)}</> },
        { key: 'guarantee', of: (d) => d.garantie ?? '—' },
        { key: 'delay', of: (d, i) => <>{d.delaiJours === null ? '—' : k('days', { count: d.delaiJours })}{tag('delai', i)}</> },
        { group: 'source' },
        { key: 'eligibility', of: (d) => k(`eligibility.${d.eligibilite}`) },
        { key: 'source', of: (d) => [d.source.texte, d.source.date ? formatDate(i18n.language, d.source.date) : null].filter(Boolean).join(' — ') || '—' },
        { key: 'conditions', of: (d) => d.conditions ?? '—' },
        { key: 'documents', of: (d) => d.pieces ?? '—' },
        { key: 'warnings', list: true, of: (d) => d.avertissements.map((w) => k(`warning.${w}`)) },
      ]
    : [];

  return (
    <form className="business-form" id="public-schemes" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <div className="firm-row">
        <AmountField id="ps-amount" label={k('amount')} currency={currency} value={shared.amount ?? ''} onChange={setShare('amount')} required />
        <Text id="ps-months" label={k('months')} type="number" step="1" value={shared.months} onChange={setShare('months')} />
      </div>
      <div className="tools-options">
        {schemes.map((s, i) => (
          <fieldset key={i} className="inv-lines" data-scheme>
            <legend>{fieldLabel(k('scheme', { n: i + 1 }))}</legend>
            <Text id={`ps-${i}-label`} label={k('label')} value={s.label} onChange={setScheme(i, 'label')} required maxLength={80} />
            <label>
              <span className="label-text">{fieldLabel(k('organism'))}</span>
              <select id={`ps-${i}-organism`} value={s.organism} onChange={(e) => setScheme(i, 'organism')(e.target.value)}>
                {ORGANISMS.map((o) => (
                  <option key={o} value={o}>
                    {k(`organisms.${o}`)}
                  </option>
                ))}
              </select>
            </label>
            <Text id={`ps-${i}-source`} label={k('source')} value={s.source} onChange={setScheme(i, 'source')} maxLength={200} />
            <Text id={`ps-${i}-source-date`} label={k('sourceDate')} type="date" value={s.sourceDate} onChange={setScheme(i, 'sourceDate')} />
            <AmountField id={`ps-${i}-ceiling`} label={k('ceiling')} currency={currency} value={s.ceiling ?? ''} onChange={setScheme(i, 'ceiling')} />
            <Text id={`ps-${i}-personal`} label={k('personalShare')} type="number" step="any" value={s.personalShare} onChange={setScheme(i, 'personalShare')} />
            <Text id={`ps-${i}-rate`} label={k('annualRate')} type="number" step="any" value={s.annualRate} onChange={setScheme(i, 'annualRate')} />
            <Text id={`ps-${i}-fees`} label={k('feesRate')} type="number" step="any" value={s.feesRate} onChange={setScheme(i, 'feesRate')} />
            <Text id={`ps-${i}-guarantee`} label={k('guarantee')} value={s.guarantee} onChange={setScheme(i, 'guarantee')} maxLength={200} />
            <Text id={`ps-${i}-delay`} label={k('delayDays')} type="number" step="1" value={s.delayDays} onChange={setScheme(i, 'delayDays')} />
            <Text id={`ps-${i}-conditions`} label={k('conditions')} value={s.conditions} onChange={setScheme(i, 'conditions')} maxLength={600} />
            <Text id={`ps-${i}-documents`} label={k('documents')} value={s.documents} onChange={setScheme(i, 'documents')} maxLength={600} />
            <label className="check-row">
              <input type="checkbox" id={`ps-${i}-confirmed`} checked={s.eligibilityConfirmed === true} onChange={(e) => setScheme(i, 'eligibilityConfirmed')(e.target.checked)} />
              <span>{k('eligibilityConfirmed')}</span>
            </label>
            {schemes.length > 1 && (
              <Button type="button" variant="ghost" onClick={() => setSchemes((rows) => rows.filter((_, x) => x !== i))}>
                <Trash2 size={14} aria-hidden="true" /> {k('remove')}
              </Button>
            )}
          </fieldset>
        ))}
      </div>
      <p className="inv-actions">
        {schemes.length < 3 && (
          <Button type="button" variant="ghost" onClick={() => setSchemes((rows) => [...rows, blank('angem')])}>
            <Plus size={14} aria-hidden="true" /> {k('add')}
          </Button>
        )}
        <Button type="submit" variant="secondary">
          <Scale size={16} aria-hidden="true" />
          {t('business.tools.sim.compare')}
        </Button>
      </p>
      {error && <p className="form-error">{error}</p>}
      {result?.calculable && (
        <div className="pilot-table-wrap" id="public-schemes-result">
          <table className="pilot-table funding-compare">
            <thead>
              <tr>
                <th scope="col"> </th>
                {result.dispositifs.map((d) => (
                  <th key={d.indice} scope="col">
                    {d.libelle}
                    <br />
                    <span className="inv-muted">{k(`organisms.${d.organisme}`)}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.group ? (
                  <tr key={row.group}>
                    <th scope="colgroup" colSpan={result.dispositifs.length + 1}>{k(`group.${row.group}`)}</th>
                  </tr>
                ) : (
                  <tr key={row.key}>
                    <th scope="row">{k(`row.${row.key}`)}</th>
                    {result.dispositifs.map((d, i) => (
                      <td key={d.indice}>
                        {row.list ? (
                          d.avertissements.length ? <ul className="funding-compare__list">{row.of(d, i).map((x) => <li key={x}>{x}</li>)}</ul> : '—'
                        ) : (
                          row.of(d, i)
                        )}
                      </td>
                    ))}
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
