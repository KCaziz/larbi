import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FolderKanban } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { api } from '../../lib/api.js';
import Button from '../../components/ui/Button.jsx';
import { invoicingError } from '../entreprise/Invoicing.jsx';

// QUESTIONS_AU_CLIENT point 9 (validated 2026-12-22) — the firm's side: the projects of the mandates in force, and only them.
// Once the end date has passed, the project is gone from the list.

function FirmProject({ base, id }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`firm.projects.${key}`, options);
  const view = useApi(`${base}/${id}`);
  const d = view.data;
  if (!d) return null;
  return (
    <div className="dia-shares">
      <p>
        {k('budget')} : {d.projet.budget} {d.projet.devise} — {k('phase')} : {d.projet.phase}
      </p>
      <h4>{k('milestones')}</h4>
      <ul>{d.jalons.map((j, i) => <li key={i}>{j.label} {j.dueAt ? `(${j.dueAt})` : ''} — {j.status}</li>)}</ul>
      <h4>{k('expenses')}</h4>
      <ul>{d.depenses.map((e, i) => <li key={i}>{e.label} — {e.amount} {e.currency} — {e.spentAt}</li>)}</ul>
      <h4>{k('fundings')}</h4>
      <ul>{d.financements.map((f, i) => <li key={i}>{f.label} — {f.amount} {f.currency} — {f.status}</li>)}</ul>
    </div>
  );
}

// DATA-48: the manager assigns a mandate to named collaborators; with no assignment, every member of the firm sees it.
function Assignees({ base, mandate, members, current, onDone }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`firm.projects.${key}`, options);
  const [chosen, setChosen] = useState(current ?? []);
  const [msg, setMsg] = useState(null);
  const save = async () => {
    try {
      await api.put(`${base}/${mandate}/collaborateurs`, { userIds: chosen });
      setMsg({ ok: true, text: k('assigned') });
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: invoicingError(t, err) });
    }
  };
  return (
    <fieldset className="business-form" data-firm-assignees={mandate}>
      <legend>{k('assignees')}</legend>
      <p className="inv-muted">{current ? k('assignedTo', { count: current.length }) : k('wholeFirm')}</p>
      {members.filter((m) => m.role !== 'manager').map((m) => (
        <label key={m.userId} className="pilot-check">
          <input type="checkbox" checked={chosen.includes(m.userId)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, m.userId] : c.filter((x) => x !== m.userId)))} /> {m.nom}
        </label>
      ))}
      <Button type="button" variant="secondary" onClick={save}>{k('saveAssignees')}</Button>
      {msg && <p role="status" className={msg.ok ? 'inv-muted' : 'business-error'}>{msg.text}</p>}
    </fieldset>
  );
}

export default function FirmProjects({ spaceId, members = [], isManager = false }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`firm.projects.${key}`, options);
  const base = `/fin/partenaire/espaces/${spaceId}/projets`;
  const view = useApi(base);
  const [open, setOpen] = useState(null);
  const d = view.data;
  if (!d) return null;
  return (
    <section aria-labelledby="firm-projects-title">
      <h3 id="firm-projects-title">
        <FolderKanban size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {d.projets.length === 0 ? (
        <p className="inv-muted">{k('none')}</p>
      ) : (
        <ul className="business-documents">
          {d.projets.map((p) => (
            <li key={p.mandat} className="business-document">
              <button type="button" onClick={() => setOpen(open === p.mandat ? null : p.mandat)}>
                <strong>{p.projet.nom}</strong> — {p.projet.entreprise}
              </button>
              <small> — {t(`business.projectMandates.purpose.${p.purpose}`)} — {k('until', { date: p.endsAt })}</small>
              {open === p.mandat && <FirmProject base={base} id={p.mandat} />}
              {open === p.mandat && isManager && <Assignees base={base} mandate={p.mandat} members={members} current={p.collaborateurs} onDone={() => view.reload()} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
