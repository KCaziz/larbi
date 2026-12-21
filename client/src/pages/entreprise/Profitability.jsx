import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Scale, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatNumber, formatRatio } from '../../lib/format.js';
import { fromMinorUnits, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import './Watch.css';

// R57-1 — ECR-0026 « Rentabilité par prestation » and ECR-0197 « Rentabilité horaire » (profession libérale).
// A service is an invoice line label. Its direct cost and the time of one unit are entered by the person: without them the
// margin and the hourly figures say « indisponible », never zero.

const EMPTY = { label: '', directCost: '', minutes: '', targetHourly: '', note: '' };

export function ProfitabilitySection({ currency, can, run }) {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState({ from: '', to: '' });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const query = range.from && range.to ? `?from=${range.from}&to=${range.to}` : '';
  const board = useApi(`/fin/entreprise/rentabilite${query}`, { keep: true });
  if (board.status === 'loading' && !board.data) return <LoadingState />;
  const d = board.data;
  if (!d) return null;
  const money = (v) => (v === null || v === undefined ? t('profitability.unavailable') : formatAmount(i18n.language, v, currency));
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const edit = (row) =>
    setForm({
      label: row.prestation,
      directCost: row.unitaire?.coutDirect != null ? fromMinorUnits(row.unitaire.coutDirect, currency) : '',
      minutes: row.unitaire?.minutes != null ? String(row.unitaire.minutes) : '',
      targetHourly: row.cibleHoraire != null ? fromMinorUnits(row.cibleHoraire, currency) : '',
      note: row.note ?? '',
    });

  const save = async (event) => {
    event.preventDefault();
    setError(null);
    const cost = form.directCost.trim() ? toMinorUnits(form.directCost, currency, { allowZero: true }) : null;
    const target = form.targetHourly.trim() ? toMinorUnits(form.targetHourly, currency, { allowZero: true }) : null;
    const minutes = form.minutes.trim() ? Number(form.minutes.replace(',', '.')) : null;
    if ((form.directCost.trim() && cost === null) || (form.targetHourly.trim() && target === null) || (minutes !== null && !Number.isFinite(minutes))) {
      setError(t('profitability.invalid'));
      return;
    }
    const done = await run(
      () => api.put('/fin/entreprise/rentabilite/prestations', { label: form.label, directCost: cost, minutesPerUnit: minutes, targetHourly: target, note: form.note.trim() || null }),
      'profitability.saved',
    );
    if (done !== false) {
      setForm(EMPTY);
      board.reload();
    }
  };
  const remove = async (id) => {
    await run(() => api.delete(`/fin/entreprise/rentabilite/prestations/${id}`), 'profitability.removed');
    board.reload();
  };

  const rows = d.prestations;
  const total = d.total;
  return (
    <section className="startup-validation" aria-labelledby="profitability-title">
      <h2 id="profitability-title">
        <Scale size={18} aria-hidden="true" /> {t('profitability.title')}
      </h2>
      <p className="business-blocked-intro">{t('profitability.intro')}</p>
      <div className="business-actions">
        <label>
          {t('profitability.from')}
          <input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
        </label>
        <label>
          {t('profitability.to')}
          <input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
        </label>
      </div>

      {rows.length === 0 ? (
        <p className="business-empty">{t('profitability.empty')}</p>
      ) : (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <thead>
              <tr>
                {['service', 'volume', 'revenue', 'cost', 'margin', 'ratio', 'hours', 'perHour', 'marginPerHour'].map((c) => (
                  <th key={c}>{t(`profitability.cols.${c}`)}</th>
                ))}
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.prestation}>
                  <th scope="row">
                    {r.prestation}
                    {r.margeNegative && (
                      <span className="form-error" role="alert">
                        {' '}
                        {t('profitability.negative')}
                      </span>
                    )}
                    {r.sousCible && (
                      <span className="form-error" role="alert">
                        {' '}
                        {t('profitability.underTarget', { target: formatAmount(i18n.language, r.cibleHoraire, currency) })}
                      </span>
                    )}
                  </th>
                  <td>{formatNumber(i18n.language, r.volume, { digits: 2 })}</td>
                  <td>{money(r.ca)}</td>
                  <td>{money(r.coutDirect)}</td>
                  <td>{money(r.marge)}</td>
                  <td>{r.ratioMarge === null ? t('profitability.unavailable') : formatRatio(i18n.language, r.ratioMarge)}</td>
                  <td>{r.heures === null ? t('profitability.unavailable') : formatNumber(i18n.language, r.heures, { digits: 2 })}</td>
                  <td>{money(r.caParHeure)}</td>
                  <td>{money(r.margeParHeure)}</td>
                  <td>
                    {can('reports.write') && (
                      <Button type="button" variant="ghost" onClick={() => edit(r)}>
                        {t('profitability.fill')}
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{t('profitability.total')}</th>
                <td />
                <td>{money(total.ca)}</td>
                <td />
                <td>{total.marge === null ? t('profitability.unavailable') : money(total.marge)}</td>
                <td />
                <td>{total.heures === null ? t('profitability.unavailable') : formatNumber(i18n.language, total.heures, { digits: 2 })}</td>
                <td>{money(total.caParHeure)}</td>
                <td />
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      {!total.coutsComplets && rows.length > 0 && <p className="inv-muted">{t('profitability.costsIncomplete')}</p>}
      {total.heuresPartielles && <p className="inv-muted">{t('profitability.hoursPartial')}</p>}
      <p className="inv-muted">{t('profitability.basis')}</p>

      {d.sansVente.length > 0 && (
        <>
          <h3>{t('profitability.noSaleTitle')}</h3>
          <ul className="business-late">
            {d.sansVente.map((p) => (
              <li key={p.id}>
                <span className="business-late-label">{p.prestation}</span>
                {can('reports.write') && (
                  <Button type="button" variant="ghost" onClick={() => remove(p.id)} aria-label={t('profitability.remove', { name: p.prestation })}>
                    <Trash2 size={14} aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {can('reports.write') && (
        <form onSubmit={save} className="business-form" aria-label={t('profitability.formTitle')}>
          <h3>{t('profitability.formTitle')}</h3>
          <p className="inv-muted">{t('profitability.formHint')}</p>
          <label>
            {t('profitability.fields.label')}
            <input value={form.label} onChange={set('label')} maxLength={200} required />
          </label>
          <label>
            {t('profitability.fields.directCost', { currency })}
            <input inputMode="decimal" value={form.directCost} onChange={set('directCost')} />
          </label>
          <label>
            {t('profitability.fields.minutes')}
            <input inputMode="decimal" value={form.minutes} onChange={set('minutes')} />
          </label>
          <label>
            {t('profitability.fields.targetHourly', { currency })}
            <input inputMode="decimal" value={form.targetHourly} onChange={set('targetHourly')} />
          </label>
          <label>
            {t('profitability.fields.note')}
            <input value={form.note} onChange={set('note')} maxLength={300} />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit">{t('profitability.save')}</Button>
        </form>
      )}
    </section>
  );
}
