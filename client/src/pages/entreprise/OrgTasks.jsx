import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ListTodo, Plus, Trash2 } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { useReferentiel } from '../outils/referentielData.js';

// test.txt « partiel » (2026-12-19): the tasks of the organisation in one list — its own tasks, the actions of the
// référentiel checklist still to do (one click makes one a task; finishing the task ticks the action), and the tax
// obligations due within 30 days or late, read from the tax calendar and never copied.

const STATUSES = ['todo', 'doing', 'done'];

export function OrgTasks({ canWrite, canChecklist, companyHref = null, taxHref = null }) {
  const { t, i18n } = useTranslation();
  const tasks = useApi('/fin/entreprise/taches');
  const { data: ref } = useReferentiel();
  const [form, setForm] = useState({ title: '', owner: '', dueAt: '' });
  const [showAll, setShowAll] = useState(false);
  const [message, setMessage] = useState(null);
  const v = tasks.data;
  if (!v) return null;

  const send = async (call, okKey) => {
    setMessage(null);
    try {
      tasks.setData(await call());
      setMessage({ kind: 'ok', text: t(okKey) });
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 403: 'business.tasks.checklistOwner', 409: 'business.tasks.conflict' })) });
      return false;
    }
  };
  // The text of a checklist action or of a creation step of the form, from the référentiel.
  const actionText = (id) => {
    if (!ref) return id;
    const [key, n] = id.split('-');
    if (key.startsWith('J')) return ref.forms.find((f) => f.id === key)?.steps.find((s) => s.n === n)?.action ?? id;
    return ref.checklists[key]?.find((a) => a.id === id)?.action ?? id;
  };
  const pending = showAll ? v.actionsReferentiel : v.actionsReferentiel.slice(0, 5);
  const create = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    if (await send(() => api.post('/fin/entreprise/taches', { title: form.title.trim(), owner: form.owner.trim() || null, dueAt: form.dueAt || null }), 'business.tasks.created')) setForm({ title: '', owner: '', dueAt: '' });
  };

  return (
    <section aria-labelledby="org-tasks-title" id="org-tasks">
      <h2 id="org-tasks-title">
        <ListTodo size={18} aria-hidden="true" /> {t('business.tasks.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.tasks.intro')}</p>
      {message && (
        <p className={message.kind === 'ok' ? 'form-success' : 'form-error'} role={message.kind === 'ok' ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
      <p className="inv-muted" id="org-tasks-counts">
        {t('business.tasks.counts', { open: v.compteurs.ouvertes, late: v.compteurs.enRetard, done: v.compteurs.faites })}
      </p>

      {v.taches.length > 0 && (
        <ul className="trade-pieces" id="org-tasks-list">
          {v.taches.map((task) => (
            <li key={task.id} data-task={task.id} data-status={task.statut} className={task.enRetard ? 'is-late' : undefined}>
              <span>
                <strong>{task.titre}</strong>
                {task.origine && <span className="fin-hint"> · {t('business.tasks.fromChecklist', { id: task.origine })}</span>}
                {task.responsable && <span className="fin-hint"> · {task.responsable}</span>}
                {task.echeance && <span className="fin-hint"> · {formatDate(i18n.language, task.echeance)}</span>}
                {task.enRetard && <span className="label-tag"> {t('business.tasks.late')}</span>}
              </span>
              {canWrite && (
                <span className="business-actions">
                  <select aria-label={t('business.tasks.status')} value={task.statut} onChange={(e) => send(() => api.put(`/fin/entreprise/taches/${task.id}`, { version: task.version, status: e.target.value }), 'business.tasks.saved')} disabled={Boolean(task.origine) && !canChecklist}>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`business.tasks.statuses.${s}`)}
                      </option>
                    ))}
                  </select>
                  <Button type="button" variant="ghost" aria-label={t('business.tasks.delete')} onClick={() => send(() => api.delete(`/fin/entreprise/taches/${task.id}`), 'business.tasks.deleted')}>
                    <Trash2 size={16} aria-hidden="true" />
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {canWrite && (
        <form className="business-form-row" id="org-task-new" onSubmit={create}>
          <label>
            {fieldLabel(t('business.tasks.newTitle'))}
            <input id="org-task-title" value={form.title} maxLength={200} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
          </label>
          <label>
            {fieldLabel(t('business.tasks.owner'))}
            <input id="org-task-owner" value={form.owner} maxLength={120} onChange={(e) => setForm((f) => ({ ...f, owner: e.target.value }))} />
          </label>
          <label>
            {fieldLabel(t('business.tasks.due'))}
            <DateInput id="org-task-due" value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} />
          </label>
          <Button type="submit" variant="secondary">
            <Plus size={16} aria-hidden="true" /> {t('business.tasks.add')}
          </Button>
        </form>
      )}

      {v.obligations && v.obligations.length > 0 && (
        <>
          <h3 className="pilot-subtitle">{t('business.tasks.obligationsTitle')}</h3>
          <p className="inv-muted">{t('business.tasks.obligationsNote')}</p>
          <ul className="trade-pieces" id="org-tasks-obligations">
            {v.obligations.map((o) => (
              <li key={`${o.obligation}|${o.periode}`} data-obligation={o.obligation}>
                <span>
                  {t(`tax.obligations.${o.obligation}`, { defaultValue: o.formulaire })} — {o.periode}
                </span>
                <span className="label-tag">
                  {formatDate(i18n.language, o.echeance)} · {t(`tax.status.${o.statut}`)}
                </span>
              </li>
            ))}
          </ul>
          {taxHref && <Link to={taxHref}>{t('business.tasks.openCalendar')}</Link>}
        </>
      )}

      {v.actionsReferentiel.length > 0 && (
        <>
          <h3 className="pilot-subtitle">{t('business.tasks.checklistTitle', { count: v.actionsReferentiel.length })}</h3>
          <ul className="trade-pieces" id="org-tasks-checklist">
            {pending.map((id) => (
              <li key={id} data-action={id}>
                <span>
                  <span className="fin-hint">{id}</span> {actionText(id)}
                </span>
                {canWrite && canChecklist && (
                  <Button type="button" variant="ghost" onClick={() => send(() => api.post('/fin/entreprise/taches', { title: actionText(id).slice(0, 200), origin: id }), 'business.tasks.created')}>
                    <Plus size={16} aria-hidden="true" /> {t('business.tasks.makeTask')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {v.actionsReferentiel.length > 5 && (
            <Button type="button" variant="ghost" onClick={() => setShowAll((s) => !s)}>
              {showAll ? t('business.tasks.showLess') : t('business.tasks.showAll', { count: v.actionsReferentiel.length })}
            </Button>
          )}
          {companyHref && (
            <p>
              <Link to={companyHref}>{t('business.tasks.openChecklist')}</Link>
            </p>
          )}
        </>
      )}
    </section>
  );
}
