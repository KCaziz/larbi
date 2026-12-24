import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KanbanSquare } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt V2-D and V2-E (2026-12-23) — the work of one project: packages, the Kanban of tasks, the versioned pieces and
// the obligations. The server decides every move; this only shows what it answers and asks for the reason when one is due.

const COLUMNS = ['todo', 'doing', 'blocked', 'review', 'accepted'];
// DATA-47: the official steps, as the server allows them.
const OFFICIAL_NEXT = { inconnu: ['non_filed', 'filed'], non_filed: ['filed'], filed: ['accepted', 'rejected'], rejected: ['filed'], accepted: [] };
const NEXT = { todo: ['doing'], doing: ['review', 'blocked'], blocked: ['doing'], review: ['accepted', 'rejected'], accepted: [] };
const PIECE_NEXT = { draft: ['submitted'], submitted: ['validated', 'rejected'], rejected: ['draft'], validated: ['acknowledged'], acknowledged: [] };
const OBLIGATION_NEXT = { to_check: ['open', 'not_applicable'], open: ['done', 'not_applicable'], done: [], not_applicable: [] };
const REASONS = ['prerequisiteOpen', 'taskCycle', 'taskSelfDependency', 'taskUnknown', 'orderBreaksDependency', 'pieceFileLocked', 'reasonRequired', 'noProof', 'notStarted', 'lotCycle', 'sameAuthor', 'pieceMove', 'dueDateRequired', 'noPiece', 'projectOver', 'staleVersion'];

// GP-F08: `part` shows one tab of the project file — « taches » (packages and Kanban) or « documents » (versioned pieces and
// obligations); without it, the whole screen of the project space.
export default function ProjectWork({ base, part = null }) {
  const show = (p) => !part || part === p;
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.work.${key}`, options);
  const lots = useApi(`${base}/lots`);
  const tasks = useApi(`${base}/taches`);
  const pieces = useApi(`${base}/pieces`);
  const obligations = useApi(`${base}/obligations`);
  // SOC-F011: what the reference rules propose, adopted one by one.
  const proposals = useApi(`${base}/obligations/propositions`);
  // DATA-14, DATA-15, DATA-17 (2026-12-23): owners and validators among the active members; the activity of the chronogram.
  const members = useApi('/fin/entreprise/membres');
  const planning = useApi(`${base}/planning`);
  const people = (members.data?.membres ?? []).filter((m) => m.status === 'active' && m.userId);
  const activities = planning.data?.planning?.activites ?? [];
  const [error, setError] = useState(null);
  const [reason, setReason] = useState('');
  const [task, setTask] = useState({ title: '', weight: '1', lotId: '', dependsOn: [], ownerId: '', validatorId: '', activityId: '' });
  const [lot, setLot] = useState({ title: '', parentId: '', ownerId: '' });
  const [piece, setPiece] = useState({ pieceKey: '', label: '' });
  const [obligation, setObligation] = useState({ ruleKey: '', period: '', trigger: '', label: '' });

  const act = async (method, path, body, reload) => {
    setError(null);
    try {
      await api[method](`${base}/${path}`, body, { idempotencyKey: newIdempotencyKey() });
      setReason('');
      reload();
    } catch (err) {
      const why = err instanceof ApiError ? err.details?.reason : null;
      setError(REASONS.includes(why) ? k(`errors.${why}`) : invoicingError(t, err));
    }
  };
  const addLot = (e) => {
    e.preventDefault();
    act('post', 'lots', { title: lot.title, ...(lot.parentId ? { parentId: lot.parentId } : {}), ...(lot.ownerId ? { ownerId: lot.ownerId } : {}) }, () => {
      setLot({ title: '', parentId: '', ownerId: '' });
      lots.reload();
    });
  };
  const addTask = (e) => {
    e.preventDefault();
    act('post', 'taches', { title: task.title, weight: Number(task.weight) || 0, ...(task.lotId ? { workPackageId: task.lotId } : {}), ...(task.dependsOn.length ? { dependsOn: task.dependsOn } : {}), ...(task.ownerId ? { ownerId: task.ownerId } : {}), ...(task.validatorId ? { validatorId: task.validatorId } : {}), ...(task.activityId ? { activityId: task.activityId } : {}) }, () => {
      setTask({ title: '', weight: '1', lotId: '', dependsOn: [], ownerId: '', validatorId: '', activityId: '' });
      tasks.reload();
      lots.reload();
    });
  };
  const moveTask = (id, to) => act('post', `taches/${id}/etat`, { to, ...(reason.trim() ? { note: reason.trim() } : {}) }, () => tasks.reload());
  const addPiece = (e) => {
    e.preventDefault();
    act('post', 'pieces', piece, () => {
      setPiece({ pieceKey: '', label: '' });
      pieces.reload();
    });
  };
  // GP-F10 (2026-12-23): the file of a draft version, once; a corrected file is a new version.
  const uploadPiece = async (id, file) => {
    if (!file) return;
    setError(null);
    try {
      await api.upload(`${base}/pieces/${id}/fichier`, file);
      pieces.reload();
    } catch (err) {
      const why = err instanceof ApiError ? err.details?.reason : null;
      setError(REASONS.includes(why) ? k(`errors.${why}`) : invoicingError(t, err));
    }
  };
  const movePiece = (id, to) => act('post', `pieces/${id}/etat`, { to, ...(reason.trim() ? { note: reason.trim() } : {}) }, () => pieces.reload());
  const addObligation = (e) => {
    e.preventDefault();
    act('post', 'obligations', obligation, () => {
      setObligation({ ruleKey: '', period: '', trigger: '', label: '' });
      obligations.reload();
    });
  };
  // DATA-47: the official status, with the proof typed in the reason field (receipt, reference).
  const setOfficial = (id, status) => act('post', `obligations/${id}/officiel`, { status, ...(reason.trim() ? { ref: reason.trim() } : {}) }, () => obligations.reload());
  const moveObligation = (id, to) => act('post', `obligations/${id}/etat`, { to, ...(reason.trim() ? { note: reason.trim() } : {}) }, () => obligations.reload());

  const kanban = tasks.data?.kanban;
  // GP-F09 (2026-12-23): every task in board order, to name the prerequisites and to move a task up or down.
  const allTasks = kanban ? COLUMNS.flatMap((c) => kanban.colonnes[c]).sort((a, b) => a.position - b.position) : [];
  const titleOf = new Map(allTasks.map((x) => [x.id, x.titre]));
  const shift = (id, delta) => {
    const ids = allTasks.map((x) => x.id);
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    act('put', 'taches/ordre', { ids }, () => tasks.reload());
  };
  if (!kanban) return null;
  return (
    <div className="dia-shares" id="project-work">
      <h3 className="pilot-subtitle">
        <KanbanSquare size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {error && <p role="alert" className="business-error">{error}</p>}
      <label className="field">
        {fieldLabel(k('reason'))}
        <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} />
      </label>

      {show('taches') && (
        <>
      <h4>{k('lots')}</h4>
      <ul className="trade-pieces">
        {(lots.data?.lots ?? []).map((l) => (
          <li key={l.id}>{l.titre} · {k('taskCount', { count: l.taches })}{l.responsable && <span className="inv-muted"> · {k('ownerIs', { name: l.responsable })}</span>}</li>
        ))}
      </ul>
      <form onSubmit={addLot} className="business-form">
        <label className="field">
          {fieldLabel(k('lotTitle'))}
          <input className="input" required value={lot.title} onChange={(e) => setLot((p) => ({ ...p, title: e.target.value }))} maxLength={200} />
        </label>
        <label className="field">
          {fieldLabel(k('lotParent'))}
          <select className="input" value={lot.parentId} onChange={(e) => setLot((p) => ({ ...p, parentId: e.target.value }))}>
            <option value="">{k('none')}</option>
            {(lots.data?.lots ?? []).map((l) => <option key={l.id} value={l.id}>{l.titre}</option>)}
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('lotOwner'))}
          <select className="input" value={lot.ownerId} onChange={(e) => setLot((p) => ({ ...p, ownerId: e.target.value }))}>
            <option value="">{k('none')}</option>
            {people.map((m) => <option key={m.userId} value={m.userId}>{m.name ?? m.email}</option>)}
          </select>
        </label>
        <Button type="submit">{k('addLot')}</Button>
      </form>

      <h4>{k('kanban')}</h4>
      <p className="inv-muted">{kanban.avancement === null ? k('progressUnknown') : k('progress', { value: kanban.avancement })}</p>
      <div className="business-grid">
        {COLUMNS.map((column) => (
          <section key={column} aria-label={k(`column.${column}`)} data-column={column}>
            <strong>{k(`column.${column}`)} ({kanban.colonnes[column].length})</strong>
            <ul className="trade-pieces">
              {kanban.colonnes[column].map((x) => (
                <li key={x.id}>
                  {x.titre} · {k('weight')} {x.poids}
                  {x.responsable && <span className="inv-muted"> · {k('ownerIs', { name: x.responsable })}</span>}
                  {x.valideur && <span className="inv-muted"> · {k('validatorIs', { name: x.valideur })}</span>}
                  {x.activite && <span className="inv-muted"> · {k('activityIs', { id: x.activite })}</span>}
                  {x.motif && <span className="inv-muted"> · {x.motif}</span>}
                  {x.dependDe.length > 0 && <span className="inv-muted"> · {k('waitsFor', { tasks: x.dependDe.map((d) => titleOf.get(d) ?? '?').join(', ') })}</span>}
                  <Button type="button" variant="ghost" aria-label={k('moveUp')} onClick={() => shift(x.id, -1)}>↑</Button>
                  <Button type="button" variant="ghost" aria-label={k('moveDown')} onClick={() => shift(x.id, 1)}>↓</Button>
                  {NEXT[column].map((to) => (
                    <Button key={to} type="button" variant="secondary" onClick={() => moveTask(x.id, to)}>{k(`to.${to}`)}</Button>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <form onSubmit={addTask} className="business-form">
        <label className="field">
          {fieldLabel(k('taskTitle'))}
          <input className="input" required value={task.title} onChange={(e) => setTask((p) => ({ ...p, title: e.target.value }))} maxLength={200} />
        </label>
        <label className="field">
          {fieldLabel(k('weight'))}
          <input className="input" type="number" min="0" value={task.weight} onChange={(e) => setTask((p) => ({ ...p, weight: e.target.value }))} />
        </label>
        <label className="field">
          {fieldLabel(k('taskLot'))}
          <select className="input" value={task.lotId} onChange={(e) => setTask((p) => ({ ...p, lotId: e.target.value }))}>
            <option value="">{k('none')}</option>
            {(lots.data?.lots ?? []).map((l) => <option key={l.id} value={l.id}>{l.titre}</option>)}
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('taskOwner'))}
          <select className="input" value={task.ownerId} onChange={(e) => setTask((p) => ({ ...p, ownerId: e.target.value }))}>
            <option value="">{k('none')}</option>
            {people.map((m) => <option key={m.userId} value={m.userId}>{m.name ?? m.email}</option>)}
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('taskValidator'))}
          <select className="input" value={task.validatorId} onChange={(e) => setTask((p) => ({ ...p, validatorId: e.target.value }))}>
            <option value="">{k('none')}</option>
            {people.map((m) => <option key={m.userId} value={m.userId}>{m.name ?? m.email}</option>)}
          </select>
        </label>
        {activities.length > 0 && (
          <label className="field">
            {fieldLabel(k('taskActivity'))}
            <select className="input" value={task.activityId} onChange={(e) => setTask((p) => ({ ...p, activityId: e.target.value }))}>
              <option value="">{k('none')}</option>
              {activities.map((a) => <option key={a.id} value={a.id}>{a.id} — {a.libelle}</option>)}
            </select>
          </label>
        )}
        {allTasks.length > 0 && (
          <label className="field">
            {fieldLabel(k('dependsOn'))}
            <select className="input" multiple value={task.dependsOn} onChange={(e) => setTask((p) => ({ ...p, dependsOn: [...e.target.selectedOptions].map((o) => o.value) }))}>
              {allTasks.map((x) => <option key={x.id} value={x.id}>{x.titre}</option>)}
            </select>
          </label>
        )}
        <Button type="submit">{k('addTask')}</Button>
      </form>
        </>
      )}
      {show('documents') && (
        <>
      <h4>{k('pieces')}</h4>
      <ul className="trade-pieces">
        {(pieces.data?.pieces ?? []).map((p) => (
          <li key={p.id}>
            {p.libelle} · v{p.version} · {k(`pieceState.${p.etat}`)}
            {p.soumisLe && ` · ${k('submittedOn', { date: formatDate(p.soumisLe) })}`}
            {p.accepteLe && ` · ${k('acknowledgedOn', { date: formatDate(p.accepteLe) })}`}
            {p.fichier ? (
              <Button type="button" variant="ghost" onClick={() => api.openFile(`${base}/pieces/${p.id}/fichier`).catch(() => setError(k('fileOpenFailed')))}>
                {k('openFile', { name: p.fichier.nom })}
              </Button>
            ) : (
              p.etat === 'draft' && (
                <label className="field">
                  {fieldLabel(k('attachFile'))}
                  <input type="file" data-piece-file={p.id} onChange={(e) => uploadPiece(p.id, e.target.files?.[0])} />
                </label>
              )
            )}
            {PIECE_NEXT[p.etat].map((to) => (
              <Button key={to} type="button" variant="secondary" onClick={() => movePiece(p.id, to)}>{k(`pieceTo.${to}`)}</Button>
            ))}
          </li>
        ))}
      </ul>
      <form onSubmit={addPiece} className="business-form">
        <label className="field">
          {fieldLabel(k('pieceKey'))}
          <input className="input" required value={piece.pieceKey} onChange={(e) => setPiece((p) => ({ ...p, pieceKey: e.target.value }))} maxLength={80} />
        </label>
        <label className="field">
          {fieldLabel(k('pieceLabel'))}
          <input className="input" required value={piece.label} onChange={(e) => setPiece((p) => ({ ...p, label: e.target.value }))} maxLength={200} />
        </label>
        <Button type="submit">{k('addPiece')}</Button>
      </form>

      <h4>{k('obligations')}</h4>
      {proposals.data && (
        <div data-obligation-proposals={proposals.data.propositions.length}>
          {!proposals.data.regimeConnu && <p className="inv-muted">{k('proposalsNoRegime')}</p>}
          {proposals.data.propositions.filter((o) => !o.dejaAjoutee).length > 0 && (
            <ul className="trade-pieces">
              {proposals.data.propositions.filter((o) => !o.dejaAjoutee).map((o) => (
                <li key={`${o.ruleKey}-${o.period}`}>
                  {o.label} · {o.period} · <span className="inv-muted">{o.source}{o.imperative ? ` · ${k('imperative')}` : ''}</span>
                  <Button type="button" variant="secondary" onClick={() => act('post', 'obligations', { ruleKey: o.ruleKey, period: o.period, trigger: o.trigger, label: o.label }, () => { obligations.reload(); proposals.reload(); })}>{k('adopt')}</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <ul className="trade-pieces">
        {(obligations.data?.obligations ?? []).map((o) => (
          <li key={o.id}>
            {o.libelle} · {o.periode} · {k(`obligationState.${o.etat}`)}
            {o.echeance ? ` · ${formatDate(i18n.language, o.echeance)}` : ''}
            {o.aVerifier && <span className="inv-muted"> · {k('toCheck')}</span>}
            {o.enRetard && <strong> · {k('late')}</strong>}
            {OBLIGATION_NEXT[o.etat].map((to) => (
              <Button key={to} type="button" variant="secondary" onClick={() => moveObligation(o.id, to)}>{k(`obligationTo.${to}`)}</Button>
            ))}
            <span className="inv-muted" data-official={o.statutOfficiel}> · {k(`official.${o.statutOfficiel}`)}{o.preuveOfficielle ? ` (${o.preuveOfficielle})` : ''}</span>
            {o.etat !== 'not_applicable' && (OFFICIAL_NEXT[o.statutOfficiel] ?? []).map((s) => (
              <Button key={s} type="button" variant="secondary" onClick={() => setOfficial(o.id, s)}>{k(`officialTo.${s}`)}</Button>
            ))}
          </li>
        ))}
      </ul>
      <form onSubmit={addObligation} className="business-form">
        {['ruleKey', 'period', 'trigger', 'label'].map((f) => (
          <label className="field" key={f}>
            {fieldLabel(k(`obligationField.${f}`))}
            <input className="input" required value={obligation[f]} onChange={(e) => setObligation((p) => ({ ...p, [f]: e.target.value }))} maxLength={200} />
          </label>
        ))}
        <Button type="submit">{k('addObligation')}</Button>
      </form>
        </>
      )}
    </div>
  );
}
