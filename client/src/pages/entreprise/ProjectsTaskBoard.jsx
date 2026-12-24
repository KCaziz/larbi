import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KanbanSquare } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// MOD06 (2026-12-23) — the advanced mode's board of the tasks of every project the person reads. Read only: a task is
// moved from its own project. The server restricts the projects (managers all, others those shared with them).

const COLUMNS = ['todo', 'doing', 'blocked', 'review', 'accepted'];

export default function ProjectsTaskBoard() {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectsTaskBoard.${key}`, options);
  const [owner, setOwner] = useState('');
  const [projectId, setProjectId] = useState('');
  const query = new URLSearchParams({ ...(owner ? { owner } : {}), ...(projectId ? { projectId } : {}) }).toString();
  const path = query ? `/fin/entreprise/projets/taches?${query}` : '/fin/entreprise/projets/taches';
  const board = useApi(path, { keep: true });
  const data = board.data;
  if (!data) return null;
  return (
    <div className="dia-shares" id="projects-task-board">
      <h3 className="pilot-subtitle">
        <KanbanSquare size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <div className="business-form">
        <label className="field">
          {fieldLabel(k('project'))}
          <select className="input" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{k('allProjects')}</option>
            {data.projets.map((p) => (
              <option key={p.id} value={p.id}>{k('projectOption', { name: p.nom, count: p.taches })}</option>
            ))}
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('owner'))}
          <select className="input" value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">{k('allOwners')}</option>
            {data.responsables.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </label>
      </div>
      {data.nombre === 0 ? (
        <p className="inv-muted">{k('none')}</p>
      ) : (
        <div className="business-grid">
          {COLUMNS.map((c) => (
            <section key={c} aria-label={t(`business.work.column.${c}`)} data-column={c}>
              <strong>{t(`business.work.column.${c}`)} ({(data.colonnes[c] ?? []).length})</strong>
              <ul className="trade-pieces">
                {(data.colonnes[c] ?? []).map((task) => (
                  <li key={task.id} data-task={task.id}>
                    <strong>{task.titre}</strong> · {task.projet.nom}
                    {task.responsable && ` · ${task.responsable}`}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
