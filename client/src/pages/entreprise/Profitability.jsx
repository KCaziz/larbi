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

// TST-00085, TST-00140: the versions of a service of the catalogue, read when opened — the current values and each earlier one.
function ServiceHistory({ id, name, currency }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const history = useApi(open ? `/fin/entreprise/rentabilite/prestations/${id}/historique` : null);
  const versions = history.data?.versions ?? [];
  const money = (v) => (v === null || v === undefined ? '—' : formatAmount(i18n.language, v, currency));
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)} data-service-history={id}>
      <summary>{t('profitability.history.open', { name })}</summary>
      {open && versions.length <= 1 && <p className="inv-muted">{t('profitability.history.none')}</p>}
      {open && versions.length > 1 && (
        <ul>
          {versions.map((v) => (
            <li key={v.version} data-version={v.version}>
              {t('profitability.history.line', { version: v.version, date: v.current ? t('profitability.history.current') : v.at, cost: money(v.values.directCost), minutes: v.values.minutesPerUnit ?? '—', target: money(v.values.targetHourly) })}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

export function ProfitabilitySection({ currency, can, run }) {
  const { t, i18n } = useTranslation();
  const [range, setRange] = useState({ from: '', to: '' });
  const [hourly, setHourly] = useState({ hours: '', fixed: '', contribution: '', key: 'ca' });
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const params = new URLSearchParams();
  if (range.from && range.to) {
    params.set('from', range.from);
    params.set('to', range.to);
  }
  const hoursValue = Number(hourly.hours.replace(',', '.'));
  if (hourly.hours.trim() && hoursValue > 0) params.set('availableHours', String(hoursValue));
  const fixedValue = hourly.fixed.trim() ? toMinorUnits(hourly.fixed, currency, { allowZero: true }) : null;
  const contributionValue = hourly.contribution.trim() ? toMinorUnits(hourly.contribution, currency, { allowZero: true }) : null;
  if (fixedValue !== null) {
    params.set('fixedCosts', String(fixedValue));
    params.set('allocationKey', hourly.key);
  }
  if (contributionValue !== null) params.set('targetContribution', String(contributionValue));
  const query = params.toString() ? `?${params.toString()}` : '';
  const board = useApi(`/fin/entreprise/rentabilite?${query.slice(1)}`, { keep: true });
  if (board.status === 'loading' && !board.data) return <LoadingState />;
  const d = board.data;
  if (!d) return null;
  const money = (v) => (v === null || v === undefined ? t('profitability.unavailable') : formatAmount(i18n.language, v, currency));
  const shared = Boolean(d.repartition && !d.repartition.raison && d.repartition.fraisFixes !== null);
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

      <fieldset className="business-form">
        <legend>{t('profitability.hourly.title')}</legend>
        <p className="inv-muted">{t('profitability.hourly.hint')}</p>
        <label>
          {t('profitability.hourly.availableHours')}
          <input inputMode="decimal" value={hourly.hours} onChange={(e) => setHourly((h) => ({ ...h, hours: e.target.value }))} />
        </label>
        <label>
          {t('profitability.hourly.fixedCosts', { currency })}
          <input inputMode="decimal" value={hourly.fixed} onChange={(e) => setHourly((h) => ({ ...h, fixed: e.target.value }))} />
        </label>
        <label>
          {t('profitability.hourly.allocationKey')}
          <select value={hourly.key} onChange={(e) => setHourly((h) => ({ ...h, key: e.target.value }))}>
            <option value="ca">{t('profitability.hourly.allocation.ca')}</option>
            <option value="coutDirect">{t('profitability.hourly.allocation.coutDirect')}</option>
          </select>
        </label>
        {fixedValue !== null && d.repartition?.raison && (
          <p className="inv-muted" data-measure="repartition">
            {t(`profitability.hourly.allocationReason.${d.repartition.raison}`)}
          </p>
        )}
        <label>
          {t('profitability.hourly.contribution', { currency })}
          <input inputMode="decimal" value={hourly.contribution} onChange={(e) => setHourly((h) => ({ ...h, contribution: e.target.value }))} />
        </label>
        <dl className="business-facts">
          <dt>{t('profitability.hourly.billed')}</dt>
          <dd>{d.horaire.heuresFacturees === null ? t('profitability.unavailable') : formatNumber(i18n.language, d.horaire.heuresFacturees, { digits: 2 })}</dd>
          <dt>{t('profitability.hourly.occupancy')}</dt>
          <dd>{d.horaire.tauxOccupation === null ? t('profitability.hourly.needHours') : `${formatNumber(i18n.language, d.horaire.tauxOccupation, { digits: 1 })} %`}</dd>
          <dt>{t('profitability.hourly.minimumRate')}</dt>
          <dd>{d.horaire.tarifMinimum === null ? t(`profitability.hourly.reason.${d.horaire.tarifMinimumRaison}`) : money(d.horaire.tarifMinimum)}</dd>
          <dt>{t('profitability.hourly.actualRate')}</dt>
          <dd>{money(d.horaire.tarifReel)}</dd>
        </dl>
        {d.horaire.sousTarifMinimum && (
          <p className="form-error" role="alert">
            {t('profitability.hourly.underMinimum')}
          </p>
        )}
      </fieldset>

      {rows.length === 0 ? (
        <p className="business-empty">{t('profitability.empty')}</p>
      ) : (
        <div className="pilot-table-wrap">
          <table className="pilot-table">
            <thead>
              <tr>
                {['service', 'volume', 'revenue', 'cost', 'margin', 'ratio', 'hours', 'perHour', 'marginPerHour', ...(shared ? ['fixed', 'fullCost', 'afterFixed'] : [])].map((c) => (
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
                    {r.id && <ServiceHistory id={r.id} name={r.prestation} currency={currency} />}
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
                  <td>
                    {money(r.coutDirect)}
                    {r.sourceCout === 'achats' && <span className="inv-muted"> · {t('profitability.purchases.fromPurchases')}</span>}
                  </td>
                  <td>{money(r.marge)}</td>
                  <td>{r.ratioMarge === null ? t('profitability.unavailable') : formatRatio(i18n.language, r.ratioMarge)}</td>
                  <td>{r.heures === null ? t('profitability.unavailable') : formatNumber(i18n.language, r.heures, { digits: 2 })}</td>
                  <td>{money(r.caParHeure)}</td>
                  <td>{money(r.margeParHeure)}</td>
                  {shared && <td>{money(r.fraisFixes)}</td>}
                  {shared && <td>{money(r.coutComplet)}</td>}
                  {shared && <td>{money(r.resultatApresFraisFixes)}</td>}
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
                {shared && <td>{money(d.repartition.fraisFixes)}</td>}
                {shared && <td />}
                {shared && <td />}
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
      <AttachedPurchases
        query={range.from && range.to ? `from=${range.from}&to=${range.to}` : ''}
        services={[...d.prestations.filter((p) => p.id), ...d.sansVente]}
        currency={currency}
        canWrite={can('reports.write')}
        run={run}
        onChange={board.reload}
      />
    </section>
  );
}

// Point 14 of the client: a purchase line attached to a service — its cost then enters that service's profitability, in place of
// the unit cost entered by hand for the period. Without an attachment, nothing changes.
function AttachedPurchases({ query, services, currency, canWrite, run, onChange }) {
  const { t, i18n } = useTranslation();
  const list = useApi(`/fin/entreprise/rentabilite/achats?${query}`, { keep: true });
  const lines = list.data?.lignes ?? [];
  const attach = async (line, serviceProfileId) => {
    const done = await run(() => api.put(`/fin/entreprise/rentabilite/achats/${line.id}`, { serviceProfileId: serviceProfileId || null }), 'profitability.purchases.saved');
    if (done !== false) {
      list.reload();
      onChange();
    }
  };
  return (
    <div className="business-form">
      <h3>{t('profitability.purchases.title')}</h3>
      <p className="inv-muted">{t('profitability.purchases.hint')}</p>
      {list.status === 'loading' && !list.data ? (
        <LoadingState />
      ) : lines.length === 0 ? (
        <p className="business-empty">{t('profitability.purchases.none')}</p>
      ) : services.length === 0 ? (
        <p className="business-empty">{t('profitability.purchases.noService')}</p>
      ) : (
        <ul className="trade-pieces">
          {lines.map((l) => (
            <li key={l.id}>
              <span>
                <strong>{l.libelle}</strong> · {formatAmount(i18n.language, l.montant, l.devise ?? currency)}
                <span className="inv-muted">
                  {' '}
                  · {[l.document, l.fournisseur].filter(Boolean).join(' · ')}
                </span>
              </span>
              <label>
                {t('profitability.purchases.service')}
                <select value={l.prestationId ?? ''} disabled={!canWrite} onChange={(e) => attach(l, e.target.value)}>
                  <option value="">{t('profitability.purchases.notAttached')}</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.prestation}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
