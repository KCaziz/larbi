import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BadgeCheck } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt V2-J, GP01 (2026-12-23) — the auto-entrepreneur's project: the holder's file read from the organisation (a
// missing piece blocks the execution, not the idea) and the missions with their hourly rate and load, never revenue.

const blank = () => ({ id: `M${Date.now().toString(36).slice(-5)}`, client: '', object: '', priceNet: null, hours: null, orderRef: '' });
const toCents = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(String(v).replace(',', '.')) * 100));
const toNumber = (v) => (v === '' || v === null || v === undefined ? null : Number(String(v).replace(',', '.')));

export default function ProjectGp01({ base, currency = 'DZD' }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.gp01.${key}`, options);
  // GP01-F020: the year of the register shown in the project.
  const [year, setYear] = useState(new Date().getFullYear());
  const gp01 = useApi(`${base}/gp01?annee=${year}`);
  const data = gp01.data;
  const [plan, setPlan] = useState({ availableHours: null, minHourlyRate: null, missions: [] });
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (data?.applicable) setPlan({ availableHours: data.missions.heuresDisponibles, minHourlyRate: data.missions.tauxPlancher, missions: data.missions.missions.map(({ tauxHoraire, ...m }) => m) });
  }, [data]);
  if (!data?.applicable) return null;
  const money = (cents) => (cents === null || cents === undefined ? k('notCalculated') : formatAmount(i18n.language, cents, currency));
  const view = data.missions;
  const set = (id, patch) => setPlan((p) => ({ ...p, missions: p.missions.map((m) => (m.id === id ? { ...m, ...patch } : m)) }));
  const save = async (e) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    try {
      const missions = plan.missions.map((m) => ({ id: m.id, client: m.client, object: m.object, priceNet: m.priceNet, hours: m.hours, ...(m.hoursDone !== null && m.hoursDone !== undefined ? { hoursDone: m.hoursDone } : {}), ...(m.orderRef ? { orderRef: m.orderRef } : {}) }));
      await api.put(`${base}/gp01/missions`, { availableHours: plan.availableHours, minHourlyRate: plan.minHourlyRate, missions }, { ifMatch: data.version });
      setSaved(true);
      gp01.reload();
    } catch (err) {
      const reason = err instanceof ApiError ? err.details?.reason : null;
      setError(['duplicateMission', 'projectOver'].includes(reason) ? k(`errors.${reason}`) : invoicingError(t, err));
    }
  };
  const holder = data.dossierTitulaire;
  return (
    <div className="dia-shares" id="project-gp01">
      <h3 className="pilot-subtitle">
        <BadgeCheck size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <h4>{k('holder')}</h4>
      <p className="inv-muted">{k('holderIntro')}</p>
      <ul className="trade-pieces">
        {holder.champs.map((f) => (
          <li key={f.cle} data-field={f.cle} data-present={f.present}>
            {f.present ? '✓' : '✗'} {k(`field.${f.cle}`)}
          </li>
        ))}
      </ul>
      {holder.executionBloquee && <p role="status" className="business-document-warning">{k('blocked')}</p>}
      {data.registre && (
        <>
          <h4>{k('register')}</h4>
          <p className="inv-muted">{k('registerIntro', { year: data.registre.annee })}</p>
          <label className="pilot-inline">
            {k('registerYear')}
            <select id="gp01-year" value={year} onChange={(e) => setYear(Number(e.target.value))}>
              {[0, 1, 2].map((n) => new Date().getFullYear() - n).map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </label>
          {data.registre.vide ? (
            <p className="inv-muted">{k('registerEmpty')}</p>
          ) : (
            <ul className="prod-kpis" id="gp01-register">
              <li><span>{k('collected')}</span><strong>{money(data.registre.caEncaisseNet)}</strong></li>
              <li><span>{k('expenses')}</span><strong>{money(data.registre.depensesNettes)}</strong></li>
              <li><span>{k('cashMargin')}</span><strong>{money(data.registre.marge?.montant ?? null)}</strong>{data.registre.marge?.taux !== null && data.registre.marge?.taux !== undefined && <small>{data.registre.marge.taux} %</small>}</li>
              <li><span>{k('realHourlyRate')}</span><strong>{money(data.registre.tauxHoraireReel)}</strong>{data.registre.heuresReelles !== null && <small>{k('hoursDoneTotal', { hours: data.registre.heuresReelles })}</small>}</li>
              <li className={data.registre.creances > 0 ? 'is-alert' : ''}><span>{k('receivables')}</span><strong>{money(data.registre.creances)}</strong></li>
              <li><span>{k('payables')}</span><strong>{money(data.registre.dettes)}</strong></li>
              <li><span>{k('cash')}</span><strong>{money(data.registre.tresorerie)}</strong></li>
              <li>
                <span>{k('taxable')}</span>
                <strong>{money(data.registre.caImposable)}</strong>
                {data.registre.seuil && <small>{k(data.registre.seuil.statut === 'valide' ? 'ceilingShare' : 'ceilingToCheck', { pct: Math.round(data.registre.seuil.part * 1000) / 10 })}</small>}
              </li>
            </ul>
          )}
          {data.evolution && (
            <div id="gp01-evolution">
              <h4>{k('evolution')}</h4>
              <p className={data.evolution.aPreparer ? 'business-error' : 'inv-muted'}>
                {data.evolution.part === null ? k('evolutionNoShare') : k(data.evolution.aPreparer ? 'evolutionPrepare' : 'evolutionFar', { pct: Math.round(data.evolution.part * 1000) / 10 })}
              </p>
              {data.evolution.historique.length > 0 && (
                <ul className="inv-muted">
                  {data.evolution.historique.map((h) => <li key={String(h.effectiveAt)}>{k('evolutionChange', { from: h.de ?? '—', to: h.vers, date: String(h.effectiveAt).slice(0, 10) })}</li>)}
                </ul>
              )}
            </div>
          )}
        </>
      )}

      <h4>{k('missions')}</h4>
      <p className="inv-muted">{k('missionsIntro')}</p>
      {error && <p role="alert" className="business-error">{error}</p>}
      {saved && <p role="status" className="inv-muted">{k('saved')}</p>}
      <p className="inv-muted">
        {k('load', { hours: view.heuresPrevues })}
        {view.heuresDisponibles !== null && ` · ${k('available', { hours: view.heuresDisponibles, pct: view.chargePct ?? '—' })}`}
        {view.surcharge && <strong> · {k('overload')}</strong>}
        {` · ${k('forecast', { amount: money(view.prixPrevu) })} · ${k('revenue')}`}
      </p>
      <form onSubmit={save} className="business-form">
        <div className="business-form-row">
          <label>
            {fieldLabel(k('availableHours'))}
            <input type="number" min="0" value={plan.availableHours ?? ''} onChange={(e) => setPlan((p) => ({ ...p, availableHours: e.target.value === '' ? null : Math.round(Number(e.target.value)) }))} />
          </label>
          <label>
            {fieldLabel(k('minHourlyRate'))}
            <input inputMode="decimal" value={plan.minHourlyRate === null || plan.minHourlyRate === undefined ? '' : plan.minHourlyRate / 100} onChange={(e) => setPlan((p) => ({ ...p, minHourlyRate: toCents(e.target.value) }))} />
          </label>
        </div>
        {plan.missions.map((m) => {
          const shown = view.missions.find((x) => x.id === m.id);
          return (
            <fieldset key={m.id} data-id={m.id}>
              <legend>{m.object || k('newMission')}</legend>
              <div className="business-form-row">
                <label>
                  {fieldLabel(k('client'))}
                  <input required value={m.client} maxLength={160} onChange={(e) => set(m.id, { client: e.target.value })} />
                </label>
                <label>
                  {fieldLabel(k('object'))}
                  <input required value={m.object} maxLength={300} onChange={(e) => set(m.id, { object: e.target.value })} />
                </label>
                <label>
                  {fieldLabel(k('priceNet'))}
                  <input inputMode="decimal" value={m.priceNet === null ? '' : m.priceNet / 100} onChange={(e) => set(m.id, { priceNet: toCents(e.target.value) })} />
                </label>
                <label>
                  {fieldLabel(k('hours'))}
                  <input inputMode="decimal" value={m.hours ?? ''} onChange={(e) => set(m.id, { hours: toNumber(e.target.value) })} />
                </label>
                <label>
                  {fieldLabel(k('hoursDone'))}
                  <input inputMode="decimal" value={m.hoursDone ?? ''} onChange={(e) => set(m.id, { hoursDone: toNumber(e.target.value) })} />
                </label>
                <label>
                  {fieldLabel(k('orderRef'))}
                  <input value={m.orderRef ?? ''} maxLength={80} onChange={(e) => set(m.id, { orderRef: e.target.value })} />
                </label>
              </div>
              <p className="inv-muted">
                {k('hourlyRate', { amount: money(shown?.tauxHoraire) })}
                {view.sousLePlancher.includes(m.id) && <strong> · {k('belowFloor')}</strong>}
              </p>
              <Button type="button" variant="secondary" onClick={() => setPlan((p) => ({ ...p, missions: p.missions.filter((x) => x.id !== m.id) }))}>{k('remove')}</Button>
            </fieldset>
          );
        })}
        <Button type="button" variant="secondary" onClick={() => setPlan((p) => ({ ...p, missions: [...p.missions, blank()] }))}>{k('add')}</Button>
        <Button type="submit">{k('save')}</Button>
      </form>
    </div>
  );
}
