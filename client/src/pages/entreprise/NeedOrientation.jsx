import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Compass, Download } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount, formatRatio } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt D6 (2026-12-21) — « Orientation du besoin financier » (ECR-0018): the nature of the need, the amount, the
// duration and the documents already at hand → the families of solutions explained, what each asks, an indicative cost
// only from a rate the person gives, and how ready the dossier is. No offer is invented; nothing is stored.

const NEEDS = ['receivable', 'stock', 'capex', 'growth', 'cashGap'];
const DOCS = ['identityAndStatus', 'financialStatements', 'businessPlan', 'quotations', 'invoicesIssued', 'stockInventory', 'bankStatements', 'taxClearance', 'guaranteeDeeds', 'originOfFunds', 'eligibilityFile'];
const decimal = (raw) => (raw === undefined || raw === '' ? null : Number(String(raw).replace(',', '.')));

export default function NeedOrientation({ business }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.tools.orient.${key}`, options);
  const currency = business.currency;
  const [form, setForm] = useState({ need: '', available: [] });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const set = (key) => (value) => setForm((p) => ({ ...p, [key]: value }));
  const money = (value) => (value === null || value === undefined ? t('fincludia.notComputed') : formatAmount(i18n.language, value, currency));
  const toggle = (doc) => setForm((p) => ({ ...p, available: p.available.includes(doc) ? p.available.filter((d) => d !== doc) : [...p.available, doc] }));

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const rate = decimal(form.annualRate);
      setResult(
        await api.post('/fin/entreprise/comparateurs/orientation', {
          need: form.need || null,
          amount: form.amount === undefined || form.amount === '' ? null : toMinorUnits(form.amount, currency),
          months: form.months ? Math.round(Number(form.months)) : null,
          annualRate: rate === null ? null : rate / 100,
          available: form.available,
          guaranteeAvailable: form.guarantee === 'yes' ? true : form.guarantee === 'no' ? false : null,
          ownFunds: form.ownFunds === undefined || form.ownFunds === '' ? null : toMinorUnits(form.ownFunds, currency, { allowZero: true }),
        }),
      );
    } catch (err) {
      setResult(null);
      setError(invoicingError(t, err));
    }
  };

  // « Dossier complété : action d'export » — the orientation as a CSV the person keeps; built here, nothing leaves the screen.
  const exportCsv = () => {
    const rows = [[k('exportHead.family'), k('exportHead.document'), k('exportHead.status')]];
    result.familles.forEach((f) => f.pieces.forEach((p) => rows.push([k(`families.${f.cle}.name`), t(`business.tools.orient.docs.${p.cle}`), p.disponible ? k('available') : k('missing')])));
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orientation-financement.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <form className="business-form" id="need-orientation" onSubmit={submit}>
      <p className="inv-note">{k('intro')}</p>
      <div className="firm-row">
        <label>
          <span className="label-text">{fieldLabel(k('need'))}</span>
          <select id="no-need" value={form.need} onChange={(e) => set('need')(e.target.value)}>
            <option value="">{k('needNone')}</option>
            {NEEDS.map((n) => (
              <option key={n} value={n}>
                {k(`needs.${n}`)}
              </option>
            ))}
          </select>
        </label>
        <AmountField id="no-amount" label={k('amount')} currency={currency} value={form.amount ?? ''} onChange={set('amount')} />
        <label>
          <span className="label-text">
            {fieldLabel(k('months'))}
            <span className="label-tag">{t('fincludia.optional')}</span>
          </span>
          <input id="no-months" type="number" min="1" step="1" value={form.months ?? ''} onChange={(e) => set('months')(e.target.value)} />
        </label>
        <label>
          <span className="label-text">
            {fieldLabel(k('annualRate'))}
            <span className="label-tag">{t('fincludia.optional')}</span>
          </span>
          <input id="no-rate" type="number" min="0" step="any" value={form.annualRate ?? ''} onChange={(e) => set('annualRate')(e.target.value)} />
          <small className="inv-muted">{k('annualRateHint')}</small>
        </label>
      </div>
      {/* MES-0593: the guarantee and the own funds route the need too. */}
      <div className="firm-row">
        <label>
          <span className="label-text">
            {fieldLabel(k('guarantee'))}
            <span className="label-tag">{t('fincludia.optional')}</span>
          </span>
          <select id="no-guarantee" value={form.guarantee ?? ''} onChange={(e) => set('guarantee')(e.target.value)}>
            <option value="">{k('guaranteeUnknown')}</option>
            <option value="yes">{k('guaranteeYes')}</option>
            <option value="no">{k('guaranteeNo')}</option>
          </select>
        </label>
        <AmountField id="no-own-funds" label={k('ownFunds')} currency={currency} value={form.ownFunds ?? ''} onChange={set('ownFunds')} />
      </div>
      <fieldset className="inv-lines">
        <legend>{fieldLabel(k('documents'))}</legend>
        <div className="firm-row">
          {DOCS.map((d) => (
            <label key={d} className="check-row">
              <input type="checkbox" id={`no-doc-${d}`} checked={form.available.includes(d)} onChange={() => toggle(d)} />
              <span>{k(`docs.${d}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="inv-actions">
        <Button type="submit" variant="secondary">
          <Compass size={16} aria-hidden="true" /> {k('submit')}
        </Button>
      </p>
      {error && <p className="form-error">{error}</p>}
      {result && !result.calculable && (
        <div className="inv-note" id="need-orientation-questions">
          <strong>{k('questionsTitle')}</strong>
          <ul>
            {result.questions.map((q) => (
              <li key={q}>{k(`questions.${q}`)}</li>
            ))}
          </ul>
        </div>
      )}
      {result?.calculable && (
        <div id="need-orientation-result">
          <p className="inv-note">
            <strong>{k('readiness')} : {formatRatio(i18n.language, result.preparation.part ?? 0)}</strong>
            {result.preparation.manquantes.length > 0 && <> — {k('missingList')} : {result.preparation.manquantes.map((d) => k(`docs.${d}`)).join(', ')}</>}
          </p>
          {result.routage && (
            <p className="inv-note" id="need-orientation-routing">
              {k('routing.criteria', { list: result.routage.criteres.map((c) => k(`routing.keys.${c}`)).join(', ') })}
              {result.routage.couvertParApport ? ` ${k('routing.covered')}` : result.routage.resteAFinancer !== null ? ` ${k('routing.left', { amount: money(result.routage.resteAFinancer) })}` : ''}
            </p>
          )}
          <div className="tools-options">
            {result.familles.map((f) => (
              <section key={f.cle} className="inv-lines" data-family={f.cle} data-fit={f.adaptee ? 'yes' : 'no'}>
                <h4>{k(`families.${f.cle}.name`)}</h4>
                <p>{k(`families.${f.cle}.text`)}</p>
                <p className="inv-muted">{k('conditionsTitle')}</p>
                <ul>
                  {f.conditions.map((c) => (
                    <li key={c}>{k(`conditions.${c}`)}</li>
                  ))}
                </ul>
                <p className="inv-muted">{k('piecesTitle')}</p>
                <ul>
                  {f.pieces.map((p) => (
                    <li key={p.cle}>
                      {p.disponible ? '✓' : '○'} {k(`docs.${p.cle}`)} — <span className="inv-muted">{p.disponible ? k('available') : k('missing')}</span>
                    </li>
                  ))}
                </ul>
                {f.cout ? (
                  <p>
                    {k('cost.instalment')} : {money(f.cout.mensualite)} · {k('cost.interest')} : {money(f.cout.interets)} · {k('cost.total')} : {money(f.cout.total)}
                  </p>
                ) : (
                  <p className="inv-muted">{k('cost.none')}</p>
                )}
                {f.avertissements.filter((w) => w !== 'documentsMissing').map((w) => (
                  <p key={w} className="inv-muted">{k(`warning.${w}`)}</p>
                ))}
              </section>
            ))}
          </div>
          <p className="inv-note">{k('note')}</p>
          <p className="inv-actions">
            <Button type="button" variant="ghost" onClick={exportCsv}>
              <Download size={14} aria-hidden="true" /> {k('export')}
            </Button>
          </p>
        </div>
      )}
    </form>
  );
}
