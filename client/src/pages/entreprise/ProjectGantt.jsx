import { useTranslation } from 'react-i18next';
import { GanttChart } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';

// test.txt V2-R (2026-12-23) — the computed Gantt: links end to start, overlaps allowed but shown, the critical path only
// when the data allow it, the delay against the frozen reference. The server computes; this screen draws and writes nothing.

export default function ProjectGantt({ base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectGantt.${key}`, options);
  const view = useApi(`${base}/gantt`);
  const data = view.data;
  if (!data?.applicable) return null;
  const path = data.cheminCritique;
  const date = (d) => (d ? formatDate(i18n.language, d) : k('noDate'));
  return (
    <div className="dia-shares" id="project-gantt">
      <h3 className="pilot-subtitle">
        <GanttChart size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{data.referenceIntacte ? k('referenceKept') : k('referenceOpen')}</p>
      {!data.datesCalculees && <p className="inv-muted">{k('noT0')}</p>}
      <p className="inv-muted" data-critical-path={path.suffisant ? 'yes' : 'no'}>
        {path.suffisant ? k('critical', { duration: path.duree, unit: k(`unit.${data.unite}`), ids: path.ids.join(', ') }) : k(`notComputed.${path.motif}`)}
      </p>
      {data.aReviser.length > 0 && <p role="status" className="business-document-warning">{k('toRevise', { ids: data.aReviser.join(', ') })}</p>}
      {data.depassementsOfficiels.length > 0 && <p role="status" className="business-document-warning">{k('officialPassed', { ids: data.depassementsOfficiels.join(', ') })}</p>}
      <table className="business-table" data-gantt>
        <thead>
          <tr>
            <th>{k('col.activity')}</th>
            <th>{k('col.follows')}</th>
            <th>{k('col.window')}</th>
            <th>{k('col.dates')}</th>
            <th>{k('col.delay')}</th>
            <th>{k('col.notes')}</th>
          </tr>
        </thead>
        <tbody>
          {data.activites.map((a) => (
            <tr key={a.id} data-gantt-activity={a.id}>
              <td>{a.id} — {a.libelle}{a.critique ? ` (${k('criticalMark')})` : ''}</td>
              <td>{a.apres.length > 0 ? a.apres.map((p) => `${p} (${t(`projectsSpace.dossier.dependencies.kinds.${a.typesLiens?.[p] ?? 'fd'}`)})`).join(', ') : '—'}</td>
              <td>{a.fenetre[0]}–{a.fenetre[1]}</td>
              <td>{date(a.revisee.debut)} → {date(a.revisee.fin)}</td>
              <td>{a.retardJours === null ? k('noDate') : k('days', { count: a.retardJours })}</td>
              <td>
                {a.chevauchements.map((o) => <span key={o.avec}>{k('overlap', { with: o.avec, count: o.fenetres })} </span>)}
                {a.prerequisNonLeves.length > 0 && <span className="form-error">{k('notLifted', { ids: a.prerequisNonLeves.join(', ') })}</span>}
                {a.marge !== null && a.marge > 0 && <span className="inv-muted">{k('slack', { count: a.marge })}</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
