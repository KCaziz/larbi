import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate, formatRatio } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import TradeFileBase from './TradeFileBase.jsx';
import TradeFileMoney from './TradeFileMoney.jsx';
import TradeFileClose from './TradeFileClose.jsx';
import TradeTimeline from './TradeTimeline.jsx';

// plan.txt lot L0 (2026-12-24): the international-trade file of an operation (cahier « Paiements, Garanties et Commerce
// International »). A decision of the bank, the tax office or the customs is recorded with its reference and its proof
// from the vault; nothing is sent to a bank from here. A task is done by one person and checked by another.
const FUNCTIONS = ['preparer', 'controller', 'tax', 'compliance', 'finance', 'auditor'];
const CLOCKS = ['presentation', 'expiry', 'shipment', 'repatriation', 'bill_due', 'guarantee_expiry', 'claim', 'clearance', 'tax', 'contract'];

function Qualify({ file, k, run }) {
  const [form, setForm] = useState({ nature: 'goods', circuit: file.circuitsPossibles.goods[0], bankName: '', bankBranch: '' });
  const choices = file.circuitsPossibles[form.nature] ?? [];
  const submit = (e) => {
    e.preventDefault();
    return run(() => api.post(`/fin/entreprise/operations/${file.operation.id}/dossier/qualification`, { nature: form.nature, circuit: form.circuit, ...(form.bankName.trim() ? { bankName: form.bankName.trim() } : {}), ...(form.bankBranch.trim() ? { bankBranch: form.bankBranch.trim() } : {}) }));
  };
  return (
    <form onSubmit={submit} className="inv-line" data-trade-qualify>
      <p className="inv-muted">{k('qualifyIntro')}</p>
      <label>{fieldLabel(k('nature'))}
        <select value={form.nature} onChange={(e) => setForm((p) => ({ ...p, nature: e.target.value, circuit: file.circuitsPossibles[e.target.value][0] }))}>
          {['goods', 'services'].map((n) => <option key={n} value={n}>{k(`natures.${n}`)}</option>)}
        </select>
      </label>
      <label>{fieldLabel(k('circuit'))}
        <select value={form.circuit} onChange={(e) => setForm((p) => ({ ...p, circuit: e.target.value }))}>
          {choices.map((c) => <option key={c} value={c}>{k(`circuits.${c}.name`)}</option>)}
        </select>
      </label>
      <p className="inv-muted">{k(`circuits.${form.circuit}.about`)}</p>
      <label>{fieldLabel(k('bank'))}<input value={form.bankName} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))} /></label>
      <label>{fieldLabel(k('branch'))}<input value={form.bankBranch} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bankBranch: e.target.value }))} /></label>
      <Button type="submit">{k('qualify')}</Button>
    </form>
  );
}

function Proof({ docs, value, onChange, k }) {
  return (
    <label>{fieldLabel(k('proof'))}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{k('proofNone')}</option>
        {docs.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
      </select>
    </label>
  );
}

function Axis({ axis, base, docs, k, run, write }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ to: axis.suivants[0] ?? '', externalRef: '', proofDocId: '', reason: '' });
  const external = axis.externes.includes(form.to);
  const submit = (e) => {
    e.preventDefault();
    return run(
      () => api.post(`${base}/axes`, { axis: axis.axe, to: form.to, version: axis.version, ...(form.externalRef.trim() ? { externalRef: form.externalRef.trim() } : {}), ...(form.proofDocId ? { proofDocId: form.proofDocId } : {}), ...(form.reason.trim() ? { reason: form.reason.trim() } : {}) }),
      () => setOpen(false),
    );
  };
  return (
    <li data-trade-axis={axis.axe} data-trade-state={axis.etat}>
      <strong>{k(`axes.${axis.axe}`)}</strong> · {k(`states.${axis.etat}`)}
      {write && axis.suivants.length > 0 && !open && <Button type="button" variant="ghost" onClick={() => { setForm((p) => ({ ...p, to: axis.suivants[0] })); setOpen(true); }}>{k('move')}</Button>}
      {open && (
        <form onSubmit={submit} className="inv-line">
          <label>{fieldLabel(k('nextState'))}
            <select value={form.to} onChange={(e) => setForm((p) => ({ ...p, to: e.target.value }))}>{axis.suivants.map((s) => <option key={s} value={s}>{k(`states.${s}`)}</option>)}</select>
          </label>
          {external && <label>{fieldLabel(k('externalRef'))}<input required value={form.externalRef} maxLength={80} onChange={(e) => setForm((p) => ({ ...p, externalRef: e.target.value }))} /></label>}
          {external && <Proof docs={docs} value={form.proofDocId} onChange={(v) => setForm((p) => ({ ...p, proofDocId: v }))} k={k} />}
          <label>{fieldLabel(k('reason'))}<input value={form.reason} maxLength={500} onChange={(e) => setForm((p) => ({ ...p, reason: e.target.value }))} /></label>
          <Button type="submit">{k('record')}</Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{k('cancel')}</Button>
          {external && <p className="inv-muted">{k('externalHint')}</p>}
        </form>
      )}
    </li>
  );
}

function Task({ task, base, docs, k, run, write, language }) {
  const [mode, setMode] = useState(null);
  const [form, setForm] = useState({ proofDocId: '', proofRef: '', text: '' });
  const send = (body) => run(() => api.put(`${base}/taches/${task.code}`, { ...body, version: task.version }), () => { setMode(null); setForm({ proofDocId: '', proofRef: '', text: '' }); });
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'done') return send({ action: 'done', ...(form.proofDocId ? { proofDocId: form.proofDocId } : {}), ...(form.proofRef.trim() ? { proofRef: form.proofRef.trim() } : {}) });
    if (mode === 'na') return send({ action: 'na', naReason: form.text.trim() });
    return send({ action: 'reopen', note: form.text.trim() });
  };
  return (
    <li data-trade-task={task.code} data-trade-task-status={task.statut}>
      <span className="business-document-state">{k(`taskStatuses.${task.statut}`)}</span> {k(`tasks.${task.code}`)}
      {task.conditionnelle && <span className="inv-muted"> · {k('conditional')}</span>}
      {task.statut === 'na' && task.motifSansObjet && <span className="inv-muted"> · {task.motifSansObjet}</span>}
      {task.referencePreuve && <span className="inv-muted"> · {k('proofIs', { reference: task.referencePreuve })}</span>}
      {task.verifieLe && <span className="inv-muted"> · {k('checkedOn', { date: formatDate(language, task.verifieLe) })}</span>}
      {write && !mode && (
        <span className="inv-line">
          {task.statut === 'todo' && <Button type="button" variant="ghost" onClick={() => setMode('done')}>{k('markDone')}</Button>}
          {task.statut === 'todo' && task.conditionnelle && <Button type="button" variant="ghost" onClick={() => setMode('na')}>{k('markNa')}</Button>}
          {task.statut === 'done' && <Button type="button" variant="ghost" onClick={() => send({ action: 'verify' })}>{k('verify')}</Button>}
          {task.statut !== 'todo' && <Button type="button" variant="ghost" onClick={() => setMode('reopen')}>{k('reopen')}</Button>}
        </span>
      )}
      {mode && (
        <form onSubmit={submit} className="inv-line">
          {mode === 'done' ? (
            <>
              <Proof docs={docs} value={form.proofDocId} onChange={(v) => setForm((p) => ({ ...p, proofDocId: v }))} k={k} />
              <label>{fieldLabel(k('proofRef'))}<input value={form.proofRef} maxLength={80} onChange={(e) => setForm((p) => ({ ...p, proofRef: e.target.value }))} /></label>
            </>
          ) : (
            <label>{fieldLabel(k(mode === 'na' ? 'naReason' : 'reopenReason'))}<input required value={form.text} maxLength={300} onChange={(e) => setForm((p) => ({ ...p, text: e.target.value }))} /></label>
          )}
          <Button type="submit" disabled={mode === 'done' && !form.proofDocId && !form.proofRef.trim()}>{k('record')}</Button>
          <Button type="button" variant="ghost" onClick={() => setMode(null)}>{k('cancel')}</Button>
        </form>
      )}
    </li>
  );
}

function Members({ file, base, k, run }) {
  const org = useApi('/fin/entreprise/membres');
  const [form, setForm] = useState({ userId: '', function: 'controller' });
  const people = (org.data?.membres ?? []).filter((m) => m.status === 'active' && m.userId);
  return (
    <div data-trade-members={file.membres.length}>
      <h5>{k('members')}</h5>
      {file.membres.length === 0 && <p className="inv-muted">{k('noMembers')}</p>}
      <ul>
        {file.membres.map((m) => (
          <li key={m.id}>
            {m.nom ?? m.utilisateur} · {k(`functions.${m.fonction}`)}{' '}
            <Button type="button" variant="ghost" onClick={() => run(() => api.delete(`${base}/membres/${m.id}`))}>{k('remove')}</Button>
          </li>
        ))}
      </ul>
      {people.length > 0 && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/membres`, form)); }}>
          <label>{fieldLabel(k('person'))}
            <select required value={form.userId} onChange={(e) => setForm((p) => ({ ...p, userId: e.target.value }))}>
              <option value="">{k('choose')}</option>
              {people.map((m) => <option key={m.userId} value={m.userId}>{m.name ?? m.email}</option>)}
            </select>
          </label>
          <label>{fieldLabel(k('function'))}
            <select value={form.function} onChange={(e) => setForm((p) => ({ ...p, function: e.target.value }))}>{FUNCTIONS.map((f) => <option key={f} value={f}>{k(`functions.${f}`)}</option>)}</select>
          </label>
          <Button type="submit">{k('addMember')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('membersHint')}</p>
    </div>
  );
}

function Clocks({ file, base, k, run, write, language }) {
  const [form, setForm] = useState({ kind: 'expiry', dueAt: '', sourceRef: '' });
  return (
    <div data-trade-clocks={file.echeances.length}>
      <h5>{k('clocks')}</h5>
      {file.echeances.length === 0 && <p className="inv-muted">{k('noClocks')}</p>}
      <ul>
        {file.echeances.map((c) => (
          <li key={c.id} data-trade-tier={c.tier ?? ''}>
            {k(`clockKinds.${c.nature}`)} · {formatDate(language, c.echeance)}
            {c.source && ` · ${c.source}`}
            {c.close ? ` · ${k('clockClosed')}` : c.tier === 'late' ? <strong> · {k('late', { count: -c.left })}</strong> : c.tier ? <strong> · {k('daysLeft', { count: c.left })}</strong> : null}
            {write && !c.close && <Button type="button" variant="ghost" onClick={() => run(() => api.post(`${base}/echeances/${c.id}/cloture`, {}))}>{k('closeClock')}</Button>}
          </li>
        ))}
      </ul>
      {write && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/echeances`, { kind: form.kind, dueAt: form.dueAt.slice(0, 10), ...(form.sourceRef.trim() ? { sourceRef: form.sourceRef.trim() } : {}) }), () => setForm({ kind: form.kind, dueAt: '', sourceRef: '' })); }}>
          <label>{fieldLabel(k('clockKind'))}
            <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>{CLOCKS.map((c) => <option key={c} value={c}>{k(`clockKinds.${c}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('dueAt'))}<DateInput required value={form.dueAt} onChange={(e) => setForm((p) => ({ ...p, dueAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('clockSource'))}<input value={form.sourceRef} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, sourceRef: e.target.value }))} /></label>
          <Button type="submit" disabled={!form.dueAt}>{k('addClock')}</Button>
        </form>
      )}
    </div>
  );
}

export default function TradeFile({ op, write }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`tradeFile.${key}`, options);
  const base = `/fin/entreprise/operations/${op.id}/dossier`;
  const file = useApi(base);
  const vault = useApi(write ? '/fin/entreprise/coffre' : null);
  const [error, setError] = useState(null);
  const [showDone, setShowDone] = useState(false);
  const run = async (work, after) => {
    setError(null);
    try {
      await work();
      after?.();
      file.reload();
    } catch (err) {
      setError(k(`errors.${err.details?.reason ?? 'generic'}`, { defaultValue: k('errors.generic') }));
    }
  };
  const data = file.data;
  if (!data || !data.circuitsPossibles) return null;
  const docs = (vault.data?.documents ?? []).filter((d) => d.statut === 'actif');
  return (
    <section aria-labelledby={`trade-file-${op.id}`} data-trade-file={data.qualification?.circuit ?? 'none'}>
      <h4 id={`trade-file-${op.id}`}>{k('title')}</h4>
      {!data.qualification ? (
        write ? <Qualify file={data} k={k} run={run} /> : <p className="inv-muted">{k('notQualified')}</p>
      ) : (
        <>
          <p>
            <strong>{k(`circuits.${data.qualification.circuit}.name`)}</strong> · {k(`natures.${data.qualification.nature}`)}
            {data.qualification.banque && ` · ${[data.qualification.banque, data.qualification.agence].filter(Boolean).join(', ')}`}
          </p>
          <p data-trade-progress={data.avancement.verifiees}>
            {k('progress', { checked: data.avancement.verifiees, applicable: data.avancement.applicables })}
            {data.avancement.taux !== null && ` (${formatRatio(i18n.language, data.avancement.taux, { digits: 0 })})`}
            {data.avancement.sansObjet > 0 && ` · ${k('setAside', { count: data.avancement.sansObjet })}`}
          </p>
          <p className="inv-muted">{k('progressHint')}</p>

          <TradeFileBase file={data} base={base} k={k} run={run} write={write} docs={docs} />
          <TradeFileMoney file={data} base={base} k={k} run={run} write={write} docs={docs} />
          <TradeFileClose file={data} base={base} k={k} run={run} write={write} docs={docs} />

          <h5>{k('axesTitle')}</h5>
          <ul>{data.axes.map((a) => <Axis key={`${a.axe}-${a.version}`} axis={a} base={base} docs={docs} k={k} run={run} write={write} />)}</ul>

          <h5>{k('milestonesTitle')}</h5>
          <ul>
            {data.jalons.map((m) => (
              <li key={m.jalon} data-trade-milestone={m.jalon} data-trade-milestone-status={m.statut}>
                <strong>{k(`milestones.${m.jalon}`)}</strong> · {k(`milestoneStatuses.${m.statut}`)}
                {m.prevuLe && ` · ${k('plannedOn', { date: formatDate(i18n.language, m.prevuLe) })}`}
                {m.realiseLe && ` · ${k('doneOn', { date: formatDate(i18n.language, m.realiseLe) })}`}
              </li>
            ))}
          </ul>

          <h5>{k('checklist')}</h5>
          <label className="inv-muted"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> {k('showDone')}</label>
          {data.jalons.filter((m) => m.statut !== 'not_applicable').map((m) => {
            const tasks = data.taches.filter((x) => x.jalon === m.jalon && (showDone || ['todo', 'done'].includes(x.statut)));
            if (tasks.length === 0) return null;
            return (
              <div key={m.jalon}>
                <h6>{k(`milestones.${m.jalon}`)}</h6>
                <ul>{tasks.map((x) => <Task key={`${x.code}-${x.version}`} task={x} base={base} docs={docs} k={k} run={run} write={write} language={i18n.language} />)}</ul>
              </div>
            );
          })}

          {write && <Members file={data} base={base} k={k} run={run} />}
          <Clocks file={data} base={base} k={k} run={run} write={write} language={i18n.language} />
          <TradeTimeline plan={data.chronogramme} base={base} k={k} run={run} write={write} language={i18n.language} />

          {data.historique.length > 0 && (
            <details>
              <summary>{k('history')}</summary>
              <ul>
                {data.historique.map((h, i) => (
                  <li key={i}>
                    {formatDate(i18n.language, h.le)} · {k(`axes.${h.axe}`)} · {k(`states.${h.de}`)} → {k(`states.${h.vers}`)}
                    {h.reference && ` · ${h.reference}`}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="inv-muted">{k('footnote')}</p>
    </section>
  );
}
