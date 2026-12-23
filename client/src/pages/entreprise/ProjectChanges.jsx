import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GitPullRequest } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-S (2026-12-23) — change requests. A request changes nothing until someone with the right decides; an approval
// writes a new reference and keeps the old one. An official due date is never moved. Before the approval of the project
// there is no reference to change: the project is edited directly.

const IMPACTS = ['cost', 'delay', 'quality', 'compliance'];
const STATUSES = ['submitted', 'approved', 'rejected'];

export default function ProjectChanges({ project, base, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectChanges.${key}`, options);
  const view = useApi(`${base}/changements`);
  const gantt = useApi(`${base}/gantt`);
  const empty = { title: '', reason: '', impacts: {}, budget: '', activity: '', endWindow: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const [notes, setNotes] = useState({});
  const data = view.data;
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  const canManage = project.acces === 'manage';
  if (!data) return null;
  const money = (minor) => formatAmount(i18n.language, minor, project.currency);
  const rule = data.regle;
  const submit = async (e) => {
    e.preventDefault();
    const impacts = Object.fromEntries(Object.entries(form.impacts).filter(([, v]) => v.trim()));
    const proposal = {
      ...(form.budget !== '' ? { budget: Math.round(Number(String(form.budget).replace(',', '.')) * 100) } : {}),
      ...(form.activity && form.endWindow ? { planning: [{ id: form.activity, to: Number(form.endWindow) }] } : {}),
    };
    const body = { title: form.title.trim(), reason: form.reason.trim(), ...(Object.keys(impacts).length > 0 ? { impacts } : {}), ...(Object.keys(proposal).length > 0 ? { proposal } : {}) };
    if (await run(() => api.post(`${base}/changements`, body, { idempotencyKey: key }), 'business.projectChanges.submitted')) {
      setForm(empty);
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  const decide = async (id, decision) => {
    const note = (notes[id] ?? '').trim();
    if (await run(() => api.post(`${base}/changements/${id}/decider`, { decision, ...(note ? { note } : {}) }, { idempotencyKey: newIdempotencyKey() }), `business.projectChanges.${decision}`)) view.reload();
  };
  const activities = gantt.data?.applicable ? gantt.data.activites : [];
  return (
    <div className="dia-shares" id="project-changes">
      <h3 className="pilot-subtitle">
        <GitPullRequest size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {data.referenceVersion === null ? (
        <p className="inv-muted">{k('noReference')}</p>
      ) : (
        <p className="inv-muted" data-reference-version={data.referenceVersion}>
          {k('reference', { version: data.referenceVersion, budget: money(data.reference.budget), count: data.reference.historique.length })}
        </p>
      )}
      {data.enAttente > 0 && <p role="status" className="business-document-warning">{k('pending', { count: data.enAttente })}</p>}
      <p className="inv-muted" data-approval-rule={rule.type}>
        {k(`rule.${rule.type}`, { size: rule.taille ?? 0 })}
        {rule.delegationNonDefinie && ` ${k('rule.undefined')}`}
      </p>
      {rule.type === 'delegation' && (
        <ul className="inv-muted">
          {rule.delegues.map((d) => (
            <li key={d.userId}>{k('delegate', { name: d.nom ?? '—', amount: d.maxAmount === null || d.maxAmount === undefined ? k('noLimit') : money(d.maxAmount), days: d.maxDelayDays === null || d.maxDelayDays === undefined ? k('noLimit') : d.maxDelayDays })}</li>
          ))}
        </ul>
      )}
      {data.changements.map((c) => (
        <div key={c.id} data-change={c.id} className="business-card">
          <p>
            <strong>CH-{c.numero}</strong> — {c.titre} · {k(`status.${c.statut}`)} · {formatDate(i18n.language, c.creeLe)}
          </p>
          <p>{c.motif}</p>
          {IMPACTS.filter((x) => c.impacts?.[x]).map((x) => <p key={x} className="inv-muted">{k(`impact.${x}`)} : {c.impacts[x]}</p>)}
          {c.proposition?.comparaison && (
            <p className="inv-muted">
              {k('comparison', { before: money(c.proposition.comparaison.budget.avant), after: money(c.proposition.comparaison.budget.apres), moved: c.proposition.comparaison.planning.map((p) => `${p.id} ${p.avant.join('–')} → ${p.apres.join('–')}`).join(' ; ') || '—' })}
            </p>
          )}
          {c.statut === 'submitted' && c.impact && (
            <p className="inv-muted">{k('impactMeasured', { amount: money(c.impact.hausseBudget), days: c.impact.retardJours })}</p>
          )}
          {c.statut === 'submitted' && rule.type === 'comite' && <p className="inv-muted">{k('committeeProgress', { done: c.approbations.length, size: rule.taille })}</p>}
          {c.statut === 'submitted' && canManage && !c.peutApprouver && c.motifRefus && <p className="inv-muted">{k(`cannot.${c.motifRefus}`)}</p>}
          {c.statut === 'submitted' && canManage && (c.peutApprouver || c.motifRefus === 'alreadyApprovedByYou') && (
            <div className="business-form-row">
              <label>{fieldLabel(`${k('field.note')} (${k('optional')})`)}<input maxLength={300} value={notes[c.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))} /></label>
              {c.peutApprouver && <Button type="button" onClick={() => decide(c.id, 'approved')}>{c.approbationFinale ? k('approve') : k('approvePart')}</Button>}
              <Button type="button" variant="ghost" onClick={() => decide(c.id, 'rejected')}>{k('reject')}</Button>
            </div>
          )}
          {c.noteDecision && <p className="inv-muted">{c.noteDecision}</p>}
        </div>
      ))}
      {data.peutDeleguer && (rule.type === 'delegation' || rule.type === 'comite' || rule.delegationNonDefinie) && (
        <DelegationForm data={data} base={base} run={run} reload={view.reload} />
      )}
      {canWrite && data.referenceVersion !== null && (
        <form onSubmit={submit} className="business-form">
          <h4>{k('newTitle')}</h4>
          <div className="business-form-row">
            <label>{fieldLabel(k('field.title'))}<input required maxLength={160} value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} /></label>
          </div>
          <label>{fieldLabel(k('field.reason'))}<textarea required rows={2} maxLength={600} value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} /></label>
          <div className="business-form-row">
            {IMPACTS.map((x) => (
              <label key={x}>{fieldLabel(k(`impact.${x}`))}<input maxLength={300} value={form.impacts[x] ?? ''} onChange={(e) => setForm((f) => ({ ...f, impacts: { ...f.impacts, [x]: e.target.value } }))} /></label>
            ))}
          </div>
          <p className="inv-muted">{k('proposalNote')}</p>
          <div className="business-form-row">
            <label>{fieldLabel(`${k('field.budget')} (${k('optional')})`)}<input inputMode="decimal" value={form.budget} onChange={(e) => setForm((f) => ({ ...f, budget: e.target.value }))} /></label>
            <label>
              {fieldLabel(`${k('field.activity')} (${k('optional')})`)}
              <select value={form.activity} onChange={(e) => setForm((f) => ({ ...f, activity: e.target.value }))}>
                <option value="">—</option>
                {activities.filter((a) => !a.echeanceOfficielle).map((a) => <option key={a.id} value={a.id}>{a.id} — {a.libelle}</option>)}
              </select>
            </label>
            <label>{fieldLabel(`${k('field.endWindow')} (${k('optional')})`)}<input type="number" min="1" max="730" value={form.endWindow} onChange={(e) => setForm((f) => ({ ...f, endWindow: e.target.value }))} /></label>
          </div>
          <Button type="submit">{k('submit')}</Button>
        </form>
      )}
    </div>
  );
}

// SOC-F036: who approves up to what — each delegate's ceiling, and the size of the committee of an advanced project.
function DelegationForm({ data, base, run, reload }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectChanges.${key}`, options);
  const saved = new Map((data.delegation?.approvers ?? []).map((a) => [a.userId, a]));
  const [rows, setRows] = useState(() => data.gestionnaires.map((m) => ({ userId: m.userId, nom: m.nom, on: saved.has(m.userId), amount: saved.get(m.userId)?.maxAmount === null || saved.get(m.userId)?.maxAmount === undefined ? '' : String(saved.get(m.userId).maxAmount / 100), days: saved.get(m.userId)?.maxDelayDays ?? '' })));
  const [size, setSize] = useState(data.delegation?.committeeSize ?? '');
  const committee = data.regle.type === 'comite';
  const set = (id, patch) => setRows((list) => list.map((r) => (r.userId === id ? { ...r, ...patch } : r)));
  const num = (v, scale = 1) => (v === '' || v === null ? null : Math.round(Number(String(v).replace(',', '.')) * scale));
  const save = async (e) => {
    e.preventDefault();
    const body = committee
      ? { approvers: data.delegation?.approvers ?? [], ...(size !== '' ? { committeeSize: Number(size) } : {}) }
      : { approvers: rows.filter((r) => r.on).map((r) => ({ userId: r.userId, maxAmount: num(r.amount, 100), maxDelayDays: num(r.days) })), ...(data.delegation?.committeeSize ? { committeeSize: data.delegation.committeeSize } : {}) };
    if (await run(() => api.put(`${base}/delegation`, body, { ifMatch: data.version }), 'business.projectChanges.delegationSaved')) reload();
  };
  return (
    <form onSubmit={save} className="business-form" data-delegation-form>
      <h4>{committee ? k('committeeTitle') : k('delegationTitle')}</h4>
      <p className="inv-muted">{committee ? k('committeeIntro', { count: data.gestionnaires.length }) : k('delegationIntro')}</p>
      {committee ? (
        <label>
          {fieldLabel(k('field.committeeSize'))}
          <input type="number" min="2" max="7" value={size} placeholder="2" onChange={(e) => setSize(e.target.value)} />
        </label>
      ) : (
        rows.map((r) => (
          <div key={r.userId} className="business-form-row" data-delegate={r.userId}>
            <label className="pilot-inline">
              <input type="checkbox" checked={r.on} onChange={(e) => set(r.userId, { on: e.target.checked })} /> {r.nom}
            </label>
            <label>{fieldLabel(`${k('field.maxAmount')} (${k('optional')})`)}<input inputMode="decimal" disabled={!r.on} value={r.amount} onChange={(e) => set(r.userId, { amount: e.target.value })} /></label>
            <label>{fieldLabel(`${k('field.maxDelayDays')} (${k('optional')})`)}<input type="number" min="0" disabled={!r.on} value={r.days ?? ''} onChange={(e) => set(r.userId, { days: e.target.value })} /></label>
          </div>
        ))
      )}
      <Button type="submit">{k('saveDelegation')}</Button>
    </form>
  );
}
