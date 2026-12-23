import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-Q (2026-12-23) — the reviews and decisions of a project. A review is never rewritten: a correction is a new
// one. The author is the signed-in member. A pivot or a stop needs its evidence and an impact; a decision that changes the
// course asks for the right to manage. Recording « stop » abandons nothing: the sponsor does that from the lifecycle.

const DECISIONS = ['continue', 'pivot', 'defer', 'stop'];
const KINDS = ['weekly', 'milestone', 'committee'];
const IMPACTS = ['cost', 'delay', 'quality', 'compliance'];
const today = () => new Date().toISOString().slice(0, 10);

export default function ProjectReviews({ project, base, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectReviews.${key}`, options);
  const view = useApi(`${base}/revues`);
  const changes = useApi(`${base}/changements`);
  const data = view.data;
  const empty = { kind: 'weekly', decision: 'continue', reason: '', evidence: '', decidedAt: today(), impacts: {}, actionLabel: '', actionOwner: '', actionDue: '', changeId: '' };
  const [form, setForm] = useState(empty);
  const [proofs, setProofs] = useState({});
  const [key, setKey] = useState(newIdempotencyKey());
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  const canManage = project.acces === 'manage';
  if (!data) return null;
  const grave = form.decision !== 'continue';
  const needsProof = form.decision === 'pivot' || form.decision === 'stop';
  const submit = async (e) => {
    e.preventDefault();
    const impacts = Object.fromEntries(Object.entries(form.impacts).filter(([, v]) => v.trim()));
    const body = {
      kind: form.kind,
      decision: form.decision,
      reason: form.reason.trim(),
      decidedAt: form.decidedAt,
      ...(form.evidence.trim() ? { evidence: form.evidence.trim() } : {}),
      ...(form.changeId ? { changeId: form.changeId } : {}),
      ...(Object.keys(impacts).length > 0 ? { impacts } : {}),
      ...(form.actionLabel.trim() ? { actions: [{ label: form.actionLabel.trim(), ...(form.actionOwner.trim() ? { owner: form.actionOwner.trim() } : {}), ...(form.actionDue ? { dueAt: form.actionDue } : {}) }] } : {}),
    };
    const done = await run(() => api.post(`${base}/revues`, body, { idempotencyKey: key }), 'business.projectReviews.saved');
    if (done) {
      setForm(empty);
      setKey(newIdempotencyKey());
      view.reload();
    }
  };
  // SOC-F038: mark an action carried out with its proof, or open it again.
  const setAction = async (reviewId, index, done) => {
    const proof = (proofs[`${reviewId}-${index}`] ?? '').trim();
    const ok = await run(() => api.put(`${base}/revues/${reviewId}/actions/${index}`, done ? { done, proof } : { done }), done ? 'business.projectReviews.actionDone' : 'business.projectReviews.actionReopened');
    if (ok) view.reload();
  };
  const changeList = changes.data?.changements ?? [];
  const rhythm = data.rythme;
  const s = data.synthese;
  return (
    <div className="dia-shares" id="project-reviews">
      <h3 className="pilot-subtitle">
        <ClipboardCheck size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {rhythm.inconnue ? (
        <p className="inv-muted">{k('noRhythm')}</p>
      ) : (
        <p role="status" className={rhythm.enRetard ? 'business-document-warning' : 'inv-muted'} data-review-late={rhythm.enRetard ? 'yes' : 'no'}>
          {k(`rhythm.${rhythm.kind}`, { days: rhythm.jours, date: rhythm.prochaine ? formatDate(i18n.language, rhythm.prochaine) : k('noDate') })} {rhythm.enRetard ? k('late') : ''}
        </p>
      )}
      <p className="inv-muted" data-reviews-total={s.total}>
        {k('summary', { total: s.total, continue: s.parDecision.continue, pivot: s.parDecision.pivot, defer: s.parDecision.defer, stop: s.parDecision.stop })}
      </p>
      {s.actionsOuvertes.length > 0 && (
        <ul>
          {s.actionsOuvertes.map((a, i) => (
            <li key={`${a.reviewId}-${i}`} className={a.enRetard ? 'business-document-warning' : undefined} data-action-late={a.enRetard ? 'yes' : 'no'}>{k('openAction', { label: a.label, owner: a.owner ?? k('noOwner'), date: a.dueAt ? formatDate(i18n.language, a.dueAt) : k('noDate') })} {a.enRetard ? k('actionLate') : ''}</li>
          ))}
        </ul>
      )}
      {data.revues.map((r) => (
        <div key={r.id} data-review={r.id} className="business-card">
          <p>
            <strong>{k(`decision.${r.decision}`)}</strong> · {k(`kind.${r.type}`)} · {formatDate(i18n.language, r.decideLe)}
          </p>
          <p>{r.motif}</p>
          {r.preuve && <p className="inv-muted">{k('field.evidence')} : {r.preuve}</p>}
          {r.changement && <p className="inv-muted">{k('linkedChange', { number: changeList.find((c) => c.id === r.changement)?.numero ?? '?' })}</p>}
          {r.actions.map((a) => (
            <div key={a.index} className="business-form-row" data-review-action={`${r.id}-${a.index}`}>
              <span>{a.faite ? k('actionDoneOn', { label: a.label, date: formatDate(i18n.language, a.faiteLe), proof: a.preuve }) : a.label}</span>
              {canWrite && !a.faite && (
                <>
                  <input aria-label={k('actionProof')} placeholder={k('actionProof')} maxLength={300} value={proofs[`${r.id}-${a.index}`] ?? ''} onChange={(e) => setProofs((p) => ({ ...p, [`${r.id}-${a.index}`]: e.target.value }))} />
                  <Button type="button" variant="secondary" disabled={!(proofs[`${r.id}-${a.index}`] ?? '').trim()} onClick={() => setAction(r.id, a.index, true)}>{k('markDone')}</Button>
                </>
              )}
              {canWrite && a.faite && <Button type="button" variant="secondary" onClick={() => setAction(r.id, a.index, false)}>{k('reopen')}</Button>}
            </div>
          ))}
          {IMPACTS.filter((x) => r.impacts?.[x]).map((x) => (
            <p key={x} className="inv-muted">{k(`impact.${x}`)} : {r.impacts[x]}</p>
          ))}
        </div>
      ))}
      {canWrite && (
        <form onSubmit={submit} className="business-form">
          <h4>{k('newTitle')}</h4>
          <div className="business-form-row">
            <label>
              {fieldLabel(k('field.kind'))}
              <select value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
                {KINDS.map((x) => <option key={x} value={x}>{k(`kind.${x}`)}</option>)}
              </select>
            </label>
            <label>
              {fieldLabel(k('field.decision'))}
              <select value={form.decision} onChange={(e) => setForm((f) => ({ ...f, decision: e.target.value }))}>
                {DECISIONS.map((x) => <option key={x} value={x} disabled={x !== 'continue' && !canManage}>{k(`decision.${x}`)}</option>)}
              </select>
            </label>
            <label>{fieldLabel(k('field.date'))}<input required type="date" value={form.decidedAt} max={today()} onChange={(e) => setForm((f) => ({ ...f, decidedAt: e.target.value }))} /></label>
            {changeList.length > 0 && (
              <label>
                {fieldLabel(`${k('field.change')} (${k('optional')})`)}
                <select value={form.changeId} onChange={(e) => setForm((f) => ({ ...f, changeId: e.target.value }))}>
                  <option value="">{k('noChange')}</option>
                  {changeList.map((c) => <option key={c.id} value={c.id}>{k('changeOption', { number: c.numero, title: c.titre })}</option>)}
                </select>
              </label>
            )}
          </div>
          {grave && !canManage && <p className="inv-muted">{k('manageOnly')}</p>}
          <label>{fieldLabel(k('field.reason'))}<textarea required rows={2} maxLength={600} value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} /></label>
          <label>
            {fieldLabel(needsProof ? k('field.evidence') : `${k('field.evidence')} (${k('optional')})`)}
            <input required={needsProof} maxLength={300} value={form.evidence} onChange={(e) => setForm((f) => ({ ...f, evidence: e.target.value }))} />
          </label>
          <div className="business-form-row">
            {IMPACTS.map((x) => (
              <label key={x}>
                {fieldLabel(k(`impact.${x}`))}
                <input maxLength={300} value={form.impacts[x] ?? ''} onChange={(e) => setForm((f) => ({ ...f, impacts: { ...f.impacts, [x]: e.target.value } }))} />
              </label>
            ))}
          </div>
          {needsProof && <p className="inv-muted">{k('proofHint')}</p>}
          <div className="business-form-row">
            <label>{fieldLabel(`${k('field.actionLabel')} (${k('optional')})`)}<input maxLength={200} value={form.actionLabel} onChange={(e) => setForm((f) => ({ ...f, actionLabel: e.target.value }))} /></label>
            <label>{fieldLabel(`${k('field.actionOwner')} (${k('optional')})`)}<input maxLength={160} value={form.actionOwner} onChange={(e) => setForm((f) => ({ ...f, actionOwner: e.target.value }))} /></label>
            <label>{fieldLabel(`${k('field.actionDue')} (${k('optional')})`)}<input type="date" value={form.actionDue} onChange={(e) => setForm((f) => ({ ...f, actionDue: e.target.value }))} /></label>
          </div>
          {form.decision === 'stop' && <p className="inv-muted">{k('stopHint')}</p>}
          <Button type="submit">{k('save')}</Button>
        </form>
      )}
    </div>
  );
}
