import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Gauge, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-U (2026-12-23) — the load of each person against the hours the manager declared. A person without declared
// hours is shown as such: the screen never guesses a number of hours.

export default function ProjectCapacity({ project, base, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectCapacity.${key}`, options);
  const view = useApi(`${base}/capacite`);
  const data = view.data;
  const [rows, setRows] = useState(null);
  const canManage = project.acces === 'manage';
  if (!data) return null;
  const edit = rows ?? data.declared.map((p) => ({ name: p.name, hours: String(p.hours) }));
  const save = async (e) => {
    e.preventDefault();
    const people = edit.filter((r) => r.name.trim() && r.hours !== '').map((r) => ({ name: r.name.trim(), hours: Number(r.hours) }));
    const done = await run(() => api.put(`${base}/capacite`, { people }, { ifMatch: data.version }), 'business.projectCapacity.saved');
    if (done) {
      setRows(null);
      view.reload();
    }
  };
  return (
    <div className="dia-shares" id="project-capacity">
      <h3 className="pilot-subtitle">
        <Gauge size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {data.people.length === 0 ? (
        <p className="inv-muted">{k('empty')}</p>
      ) : (
        <ul>
          {data.people.map((p) => (
            <li key={p.name} data-person={p.name} data-status={p.status}>
              <strong>{p.name}</strong> · {k('load', { planned: p.planned, done: p.done })}{' '}
              {p.status === 'unknown' ? k('unknown') : p.status === 'overload' ? <span className="business-document-warning">{k('overload', { hours: Math.abs(p.remaining) })}</span> : k('ok', { hours: p.remaining })}
              {p.withoutEstimate > 0 && <span className="inv-muted"> · {k('withoutEstimate', { count: p.withoutEstimate })}</span>}
            </li>
          ))}
        </ul>
      )}
      {data.besoinEquipe && data.besoinEquipe.heuresACouvrir > 0 && (
        <p data-team-need={data.besoinEquipe.personnesAAjouter ?? 'unknown'}>
          {data.besoinEquipe.personnesAAjouter === null
            ? k('needUnknown', { hours: data.besoinEquipe.heuresACouvrir })
            : k('need', { hours: data.besoinEquipe.heuresACouvrir, people: data.besoinEquipe.personnesAAjouter, perPerson: data.besoinEquipe.heuresParPersonne })}
        </p>
      )}
      {data.unassigned.tasks > 0 && <p className="inv-muted">{k('unassigned', { count: data.unassigned.tasks, hours: data.unassigned.hours })}</p>}
      {canManage && (
        <form onSubmit={save} className="business-form">
          <h4>{k('declareTitle')}</h4>
          {edit.map((r, i) => (
            <div key={i} className="business-form-row">
              <label>
                {fieldLabel(k('field.name'))}
                <input value={r.name} onChange={(e) => setRows(edit.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} maxLength={160} />
              </label>
              <label>
                {fieldLabel(k('field.hours'))}
                <input type="number" min="0" step="0.5" value={r.hours} onChange={(e) => setRows(edit.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))} />
              </label>
              <Button type="button" variant="ghost" onClick={() => setRows(edit.filter((_, j) => j !== i))} aria-label={k('remove')}>
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="ghost" onClick={() => setRows([...edit, { name: '', hours: '' }])}>
            <Plus size={14} aria-hidden="true" /> {k('add')}
          </Button>
          <Button type="submit">{k('save')}</Button>
        </form>
      )}
    </div>
  );
}
