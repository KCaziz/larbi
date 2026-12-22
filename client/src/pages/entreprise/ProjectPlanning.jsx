import { useTranslation } from 'react-i18next';
import { CalendarClock } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';

// test.txt V2-H (2026-12-23) — the internal planning of one project, read only: the reference dates (frozen at the
// approval), the revised and actual ones, the delay, the working days, and the official due dates never moved.

export default function ProjectPlanning({ base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.planning.${key}`, options);
  const planning = useApi(`${base}/planning`);
  const p = planning.data?.planning;
  if (!p || p.activites.length === 0) return null;
  const day = (value) => (value ? formatDate(i18n.language, value) : k('none'));
  const span = (dates) => (dates.debut ? `${day(dates.debut)} → ${day(dates.fin)}` : k('none'));
  return (
    <div className="dia-shares" id="project-planning">
      <h3 className="pilot-subtitle">
        <CalendarClock size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{p.datesCalculees ? k(p.referenceFigee ? 'frozen' : 'notFrozen') : k('noT0')}</p>
      {p.depassementsOfficiels.length > 0 && <p role="alert" className="business-error">{k('officialPassed', { count: p.depassementsOfficiels.length })}</p>}
      <div className="table-scroll">
        <table className="inv-table">
          <thead>
            <tr>
              <th scope="col">{k('activity')}</th>
              <th scope="col">{k('reference')}</th>
              <th scope="col">{k('revised')}</th>
              <th scope="col">{k('actual')}</th>
              <th scope="col">{k('workDays')}</th>
              <th scope="col">{k('delay')}</th>
              <th scope="col">{k('official')}</th>
            </tr>
          </thead>
          <tbody>
            {p.activites.map((a) => (
              <tr key={a.id} data-id={a.id}>
                <th scope="row">
                  {a.libelle}
                  {a.ajouteeApresReference && <span className="inv-muted"> · {k('added')}</span>}
                </th>
                <td>{span(a.reference)}</td>
                <td>{span(a.revisee)}</td>
                <td>{a.reelle.debut ? `${day(a.reelle.debut)} → ${day(a.reelle.fin)}` : k('none')}</td>
                <td>{a.joursOuvres ?? k('none')}</td>
                <td>{a.retardJours === null ? k('none') : k('days', { count: a.retardJours })}</td>
                <td>
                  {a.echeanceOfficielle ? day(a.echeanceOfficielle) : k('none')}
                  {a.depasseEcheanceOfficielle && <strong> · {k('passed')}</strong>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
