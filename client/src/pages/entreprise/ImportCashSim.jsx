import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Ship, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { formatAmount } from '../../lib/format.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import './Watch.css';

// R57-5 — ECR-0358 « Simuler le besoin de trésorerie import » (micro-importateur, import-export).
// A scenario kept apart from the real operations: nothing is read from the organisation and nothing is stored. The money paid
// before the sales, the sales expected and when, the reserve held: the screen gives the curve, the peak need and the shortfall.
// It promises no financing and moves no currency.

const EMPTY_SALE = { days: '', amount: '' };

export function ImportCashSimulation({ currency }) {
  const { t, i18n } = useTranslation();
  const [form, setForm] = useState({ purchase: '', costs: '', storageDays: '', reserve: '' });
  const [sales, setSales] = useState([{ ...EMPTY_SALE }]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [note, setNote] = useState(null);
  const operations = useApi('/fin/entreprise/operations');
  const money = (v) => formatAmount(i18n.language, v, currency);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setSale = (index, key) => (e) => setSales((rows) => rows.map((r, i) => (i === index ? { ...r, [key]: e.target.value } : r)));

  // R60-16: start from an operation already entered — its goods and its other costs, in the organisation's currency.
  const startFrom = async (id) => {
    setNote(null);
    if (!id) return;
    try {
      const start = await api.get(`/fin/entreprise/operations/${id}/simulation-tresorerie/depart`);
      setForm((f) => ({
        ...f,
        purchase: start.achat === null ? f.purchase : fromMinorUnits(start.achat, currency),
        costs: start.couts === null ? f.costs : fromMinorUnits(start.couts, currency),
      }));
      setNote(start.sansTaux > 0 ? t('importCash.start.noRate', { count: start.sansTaux }) : start.achat === null ? t('importCash.start.nothing') : t('importCash.start.filled', { reference: start.operation.reference }));
    } catch {
      setNote(t('importCash.failed'));
    }
  };

  const run = async (event) => {
    event.preventDefault();
    setError(null);
    const purchase = toMinorUnits(form.purchase, currency);
    const costs = form.costs.trim() ? toMinorUnits(form.costs, currency, { allowZero: true }) : 0;
    const reserve = form.reserve.trim() ? toMinorUnits(form.reserve, currency, { allowZero: true }) : 0;
    const storageDays = form.storageDays.trim() ? Number(form.storageDays) : 0;
    const filled = sales.filter((s) => s.days.trim() || s.amount.trim());
    const parsed = filled.map((s) => ({ days: Number(s.days), amount: toMinorUnits(s.amount, currency) }));
    if (purchase === null || costs === null || reserve === null || !Number.isInteger(storageDays) || storageDays < 0 || parsed.some((s) => !Number.isInteger(s.days) || s.days < 0 || s.amount === null)) {
      setError(t('importCash.invalid'));
      return;
    }
    try {
      setResult(await api.post('/fin/entreprise/operations/simulation-tresorerie', { purchase, costs, storageDays, reserve, sales: parsed }));
    } catch {
      setError(t('importCash.failed'));
    }
  };

  // R60-26 (ECR-0358 « export »): the curve and its figures as a CSV file, built here from what is on screen, amounts as numbers.
  const exportCsv = () => {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    const num = (v) => (typeof v === 'number' ? String(v / 10 ** digits) : '');
    const rows = [
      [t('importCash.csv.week'), t('importCash.csv.day'), `${t('importCash.csv.balance')} (${currency})`],
      ...result.courbe.map((w) => [w.semaine, w.jour, num(w.solde)]),
      [],
      [t('importCash.kpi.out'), '', num(result.depensesAvantVente)],
      [t('importCash.kpi.peak'), '', num(result.picBesoin)],
      [t('importCash.kpi.reserve'), '', num(result.reserveDisponible)],
      [t('importCash.kpi.shortfall'), '', result.couvert ? t('importCash.covered') : num(result.manque)],
    ];
    const csv = `\uFEFF${rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'simulation-tresorerie-import.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const top = result ? Math.max(1, ...result.courbe.map((w) => Math.abs(w.solde))) : 1;
  return (
    <section className="startup-validation" aria-labelledby="import-cash-title">
      <h2 id="import-cash-title">
        <Ship size={18} aria-hidden="true" /> {t('importCash.title')}
      </h2>
      <p className="business-blocked-intro">{t('importCash.intro')}</p>
      <form className="business-form" onSubmit={run}>
        {(operations.data?.operations ?? []).length > 0 && (
          <label>
            {t('importCash.start.label')}
            <select defaultValue="" onChange={(e) => startFrom(e.target.value)}>
              <option value="">{t('importCash.start.none')}</option>
              {operations.data.operations.map((op) => (
                <option key={op.id} value={op.id}>
                  {op.reference} — {op.label}
                </option>
              ))}
            </select>
          </label>
        )}
        {note && <p className="inv-muted">{note}</p>}
        <div className="business-form-row">
          <label>
            {t('importCash.fields.purchase', { currency })}
            <input inputMode="decimal" value={form.purchase} onChange={set('purchase')} required />
          </label>
          <label>
            {fieldLabel(t('importCash.fields.costs', { currency }))}
            <input inputMode="decimal" value={form.costs} onChange={set('costs')} />
          </label>
          <label>
            {t('importCash.fields.storageDays')}
            <input inputMode="numeric" value={form.storageDays} onChange={set('storageDays')} />
          </label>
          <label>
            {t('importCash.fields.reserve', { currency })}
            <input inputMode="decimal" value={form.reserve} onChange={set('reserve')} />
          </label>
        </div>
        <h3>{t('importCash.salesTitle')}</h3>
        <p className="inv-muted">{t('importCash.salesHint')}</p>
        {sales.map((s, index) => (
          // The rows have no identity of their own: they are edited in place and removed by position.
          <div className="business-form-row" key={index}>
            <label>
              {t('importCash.fields.saleDays')}
              <input inputMode="numeric" value={s.days} onChange={setSale(index, 'days')} />
            </label>
            <label>
              {t('importCash.fields.saleAmount', { currency })}
              <input inputMode="decimal" value={s.amount} onChange={setSale(index, 'amount')} />
            </label>
            {sales.length > 1 && (
              <Button type="button" variant="ghost" onClick={() => setSales((rows) => rows.filter((_, i) => i !== index))} aria-label={t('importCash.removeSale')}>
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
        <div className="business-actions">
          {sales.length < 24 && (
            <Button type="button" variant="secondary" onClick={() => setSales((rows) => [...rows, { ...EMPTY_SALE }])}>
              <Plus size={14} aria-hidden="true" /> {t('importCash.addSale')}
            </Button>
          )}
          <Button type="submit">{t('importCash.simulate')}</Button>
        </div>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div id="import-cash-result">
          {result.incomplet && <p className="business-hint">{t('importCash.incomplete')}</p>}
          <ul className="prod-kpis">
            <li>
              <span>{t('importCash.kpi.out')}</span>
              <strong>{money(result.depensesAvantVente)}</strong>
            </li>
            <li>
              <span>{t('importCash.kpi.peak')}</span>
              <strong>{money(result.picBesoin)}</strong>
            </li>
            <li>
              <span>{t('importCash.kpi.reserve')}</span>
              <strong>{money(result.reserveDisponible)}</strong>
            </li>
            <li>
              <span>{t('importCash.kpi.shortfall')}</span>
              <strong>{result.couvert ? t('importCash.covered') : money(result.manque)}</strong>
            </li>
            {!result.incomplet && (
              <li>
                <span>{t('importCash.kpi.gain')}</span>
                <strong>{money(result.gainIndicatif)}</strong>
              </li>
            )}
          </ul>
          {!result.couvert && <p className="form-error">{t('importCash.shortfallNote', { amount: money(result.manque) })}</p>}
          <h3>{t('importCash.curveTitle')}</h3>
          <ol className="business-late" aria-label={t('importCash.curveTitle')}>
            {result.courbe.map((w) => (
              <li key={w.semaine}>
                <span className="business-late-label">{t('importCash.week', { n: w.semaine, day: w.jour })}</span>
                <span className="business-late-amount" style={{ color: w.solde < 0 ? 'var(--color-danger, #b3261e)' : undefined }}>
                  {money(w.solde)}
                </span>
                <span aria-hidden="true" style={{ display: 'inline-block', height: 6, width: `${Math.round((Math.abs(w.solde) / top) * 120)}px`, background: 'currentColor', opacity: 0.35, marginInlineStart: 8, borderRadius: 3 }} />
              </li>
            ))}
          </ol>
          <Button type="button" variant="ghost" onClick={exportCsv}>
            <Download size={14} aria-hidden="true" /> {t('importCash.export')}
          </Button>
          <p className="inv-muted">{t('importCash.disclaimer')}</p>
        </div>
      )}
    </section>
  );
}
