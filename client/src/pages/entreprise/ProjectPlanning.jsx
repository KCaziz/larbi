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
  // SOC-F023: a gap in days against the reference, start and end; « — » when one of the dates is unknown.
  const gap = (g) => (g ? k('gap', { start: signed(g.debutJours), end: signed(g.finJours) }) : k('none'));
  const signed = (n) => (n > 0 ? `+${n}` : String(n));
  const e = p.ecarts;
  return (
    <div className="dia-shares" id="project-planning">
      <h3 className="pilot-subtitle">
        <CalendarClock size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{p.datesCalculees ? k(p.referenceFigee ? 'frozen' : 'notFrozen') : k('noT0')}</p>
      <p className="inv-muted" data-firm-horizon={p.horizonFerme.fenetres}>
        {k('horizon', { count: p.horizonFerme.fenetres, unit: t(`business.planning.unit.${p.unite}`), end: day(p.horizonFerme.fin) })}
        {p.horizonFerme.parDefaut && ` ${k('horizonDefault')}`}
      </p>
      {p.t0Revise && <p className="inv-muted" data-revised-t0>{k('t0Revised', { date: day(p.t0Revise), reference: day(p.t0) })}</p>}
      {p.referenceFigee && (
        <p className="inv-muted" data-gaps>
          {k('gapsSummary', { late: e.reviseesEnRetard.length, early: e.reviseesEnAvance.length, proven: e.reellesProuvees, actualLate: e.reellesEnRetard.length })}
        </p>
      )}
      {e.reellesSansPreuve.length > 0 && <p role="status" className="business-document-warning">{k('actualNoProof', { ids: e.reellesSansPreuve.join(', ') })}</p>}
      {p.depassementsOfficiels.length > 0 && <p role="alert" className="business-error">{k('officialPassed', { count: p.depassementsOfficiels.length })}</p>}
      <div className="table-scroll">
        <table className="inv-table">
          <thead>
            <tr>
              <th scope="col">{k('activity')}</th>
              <th scope="col">{k('reference')}</th>
              <th scope="col">{k('revised')}</th>
              <th scope="col">{k('actual')}</th>
              <th scope="col">{k('gapRevised')}</th>
              <th scope="col">{k('gapActual')}</th>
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
                  {a.indicatif && <span className="inv-muted" data-indicative> · {k('indicative')}</span>}
                  {a.decaleeDe > 0 && <span className="business-document-warning" data-pushed={a.decaleeDe}> · {k('pushed', { count: a.decaleeDe, by: a.decaleePar.join(', ') })}</span>}
                </th>
                <td>{span(a.reference)}</td>
                <td>{span(a.revisee)}</td>
                <td>
                  {a.reelle.debut ? `${day(a.reelle.debut)} → ${day(a.reelle.fin)}` : k('none')}
                  {a.reelle.preuve && <span className="inv-muted"> · {k('proof', { ref: a.reelle.preuve })}</span>}
                </td>
                <td>{gap(a.ecartRevise)}</td>
                <td>{a.reelSansPreuve ? k('noProof') : gap(a.ecartReel)}</td>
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
