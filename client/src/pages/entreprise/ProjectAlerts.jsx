import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { useKeptFilters } from '../../lib/useKeptFilters.js';

// test.txt V2-O and V2-P (2026-12-23) — the centre of alerts of a project and its risk threshold. Every threshold is an
// internal setting, never a legal notice; each alert shows its owner, its reason, an action and its status. The server
// computes the alerts; this screen draws them and saves the thresholds and the state the team gives to each alert.

const STATUSES = ['open', 'acknowledged', 'resolved'];
const SEVERITIES = ['high', 'medium', 'low'];
const toMinor = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(String(v).replace(',', '.')) * 100));

export default function ProjectAlerts({ project, base, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectAlerts.${key}`, options);
  const view = useApi(`${base}/alertes`);
  const data = view.data;
  const [form, setForm] = useState({ budgetPct: 80, riskThreshold: 15, milestoneDays: '7, 1', cashMin: '' });
  const [states, setStates] = useState({});
  const kept = useKeptFilters(`fincludia.projet.alertes.${project.id}`, { status: 'all', severity: 'all' });
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  const canManage = project.acces === 'manage';
  useEffect(() => {
    if (!data) return;
    setForm({ budgetPct: data.seuils.budgetPct, riskThreshold: data.seuils.riskThreshold, milestoneDays: data.seuils.milestoneDays.join(', '), cashMin: data.seuils.cashMin === null ? '' : data.seuils.cashMin / 100 });
    setStates(Object.fromEntries(data.alertes.map((a) => [a.key, { status: a.status, note: a.note ?? '' }])));
  }, [data]);
  if (!data) return null;
  const money = (minor) => formatAmount(i18n.language, minor, project.currency);
  const paramsOf = (a) => ({ ...a.params, over: a.params.over === undefined ? undefined : money(a.params.over), min: a.params.min === undefined ? undefined : money(a.params.min), threshold: a.code === 'cashBelowMin' ? money(a.params.threshold) : a.params.threshold });
  const saveStates = (e) => {
    e.preventDefault();
    const body = { states: Object.fromEntries(Object.entries(states).filter(([, s]) => s.status !== 'open' || s.note.trim()).map(([key, s]) => [key, { status: s.status, ...(s.note.trim() ? { note: s.note.trim() } : {}) }])) };
    run(() => api.put(`${base}/alertes`, body, { ifMatch: project.version }), 'business.projectAlerts.saved');
  };
  const saveThresholds = (e) => {
    e.preventDefault();
    const days = form.milestoneDays.split(/[,;\s]+/).filter(Boolean).map(Number);
    const body = { thresholds: { budgetPct: Number(form.budgetPct), riskThreshold: Number(form.riskThreshold), milestoneDays: days, cashMin: toMinor(form.cashMin) } };
    run(() => api.put(`${base}/alertes`, body, { ifMatch: project.version }), 'business.projectAlerts.saved');
  };
  const r = data.risques;
  const shown = data.alertes.filter((a) => (kept.filters.status === 'all' || (states[a.key]?.status ?? a.status) === kept.filters.status) && (kept.filters.severity === 'all' || a.severity === kept.filters.severity));
  return (
    <div className="dia-shares" id="project-alerts">
      <h3 className="pilot-subtitle">
        <BellRing size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('internal')}</p>
      <p className="inv-muted" data-alerts-active={data.resume.actives}>
        {k('summary', { active: data.resume.actives, high: data.resume.hautes, open: data.resume.ouvertes })}
      </p>
      <p className="inv-muted">{k('risks', { threshold: r.seuil, open: r.ouverts, high: r.eleves.length, blockers: r.bloquants.length, noResponse: r.sansReponse.length })}</p>
      {data.alertes.length === 0 && <p className="inv-muted">{k('none')}</p>}
      {data.alertes.length > 0 && (
        <div className="business-form-row" data-alert-filters={`${kept.filters.status}/${kept.filters.severity}`}>
          <label>
            {fieldLabel(k('filter.status'))}
            <select value={kept.filters.status} onChange={(e) => kept.set('status', e.target.value)}>
              <option value="all">{k('filter.all')}</option>
              {STATUSES.map((s) => <option key={s} value={s}>{k(`statusName.${s}`)}</option>)}
            </select>
          </label>
          <label>
            {fieldLabel(k('filter.severity'))}
            <select value={kept.filters.severity} onChange={(e) => kept.set('severity', e.target.value)}>
              <option value="all">{k('filter.all')}</option>
              {SEVERITIES.map((s) => <option key={s} value={s}>{k(`severity.${s}`)}</option>)}
            </select>
          </label>
          {kept.changed && <Button type="button" variant="ghost" onClick={kept.reset}>{k('filter.reset')}</Button>}
        </div>
      )}
      {data.alertes.length > 0 && shown.length === 0 && <p className="inv-muted">{k('filter.empty')}</p>}
      <form onSubmit={saveStates} className="business-form">
        {shown.map((a) => (
          <fieldset key={a.key} data-alert={a.key} disabled={!canWrite}>
            <legend>
              {k(`code.${a.code}.title`, paramsOf(a))} <span className={a.severity === 'high' ? 'form-error' : 'inv-muted'}>({k(`severity.${a.severity}`)})</span>
            </legend>
            <p className="inv-muted">{k('owner')} : {a.owner ?? k('noOwner')}</p>
            <p>{k(`code.${a.code}.reason`, paramsOf(a))}</p>
            <p className="inv-muted">{k('action')} : {k(`code.${a.code}.action`)}</p>
            <div className="business-form-row">
              <label>
                {fieldLabel(k('status'))}
                <select value={states[a.key]?.status ?? 'open'} onChange={(e) => setStates((s) => ({ ...s, [a.key]: { ...s[a.key], status: e.target.value } }))}>
                  {STATUSES.map((s) => (
                    <option key={s} value={s}>{k(`statusName.${s}`)}</option>
                  ))}
                </select>
              </label>
              <label>
                {fieldLabel(k('note'))}
                <input maxLength={300} value={states[a.key]?.note ?? ''} onChange={(e) => setStates((s) => ({ ...s, [a.key]: { ...s[a.key], note: e.target.value } }))} />
              </label>
            </div>
          </fieldset>
        ))}
        {canWrite && data.alertes.length > 0 && <Button type="submit">{k('saveStates')}</Button>}
      </form>

      <h4>{k('thresholdsTitle')}</h4>
      <p className="inv-muted">{k('thresholdsNote')}</p>
      <form onSubmit={saveThresholds} className="business-form">
        <div className="business-form-row">
          <label>{fieldLabel(k('field.budgetPct'))}<input type="number" min="1" max="1000" disabled={!canManage} value={form.budgetPct} onChange={(e) => setForm((f) => ({ ...f, budgetPct: e.target.value }))} /></label>
          <label>{fieldLabel(k('field.riskThreshold'))}<input type="number" min="1" max="25" disabled={!canManage} value={form.riskThreshold} onChange={(e) => setForm((f) => ({ ...f, riskThreshold: e.target.value }))} /></label>
          <label>{fieldLabel(k('field.milestoneDays'))}<input disabled={!canManage} value={form.milestoneDays} onChange={(e) => setForm((f) => ({ ...f, milestoneDays: e.target.value }))} /></label>
          <label>{fieldLabel(k('field.cashMin'))}<input inputMode="decimal" disabled={!canManage} value={form.cashMin} onChange={(e) => setForm((f) => ({ ...f, cashMin: e.target.value }))} /></label>
        </div>
        {canManage && <Button type="submit" variant="secondary">{k('saveThresholds')}</Button>}
      </form>
    </div>
  );
}
