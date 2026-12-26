import { useState } from 'react';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';

// R61-22 (2026-12-26): the sheet « Chronogrammes » of the trade cahier — the indicative window of each activity, in weeks
// from the qualification of the file (J0 to S8). The legal and contractual dates stay the clocks of the file.
const STATUSES = ['planned', 'in_progress', 'accepted', 'blocked'];

function Step({ a, base, k, run, write, language, weeks }) {
  const [status, setStatus] = useState(a.statut);
  const [note, setNote] = useState(a.motif ?? '');
  const cells = Array.from({ length: weeks + 1 }, (_, w) => w >= a.debut && w <= a.fin);
  return (
    <tr data-timeline-activity={a.id} data-timeline-status={a.statut} data-timeline-late={a.horsFenetre ? 'yes' : 'no'}>
      <th scope="row">
        {k(`timeline.activities.${a.id}`)}
        <br />
        <small className="inv-muted">{a.responsables.map((r) => k(`timeline.parties.${r}`)).join(' / ')}</small>
      </th>
      {cells.map((on, w) => (
        <td key={w} className={on ? 'trade-timeline-on' : undefined} aria-label={on ? k('timeline.inWindow') : undefined} />
      ))}
      <td>
        {formatDate(language, a.du)} – {formatDate(language, a.au)}
        {a.horsFenetre && <><br /><strong className="form-error">{k('timeline.late')}</strong></>}
      </td>
      <td>
        {write ? (
          <form
            className="inv-line"
            onSubmit={(e) => {
              e.preventDefault();
              return run(() => api.put(`${base}/chronogramme/${a.id}`, { status, note: note.trim() || null }));
            }}
          >
            <select aria-label={k('timeline.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((s) => <option key={s} value={s}>{k(`timeline.statuses.${s}`)}</option>)}
            </select>
            {status === 'blocked' && <input aria-label={k('timeline.reason')} placeholder={k('timeline.reason')} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} required />}
            <Button type="submit" variant="ghost">{k('timeline.save')}</Button>
          </form>
        ) : (
          <>{k(`timeline.statuses.${a.statut}`)}{a.motif && ` · ${a.motif}`}</>
        )}
      </td>
    </tr>
  );
}

export default function TradeTimeline({ plan, base, k, run, write, language }) {
  if (!plan) return null;
  const weeks = Array.from({ length: plan.semaines + 1 }, (_, w) => (w === 0 ? 'J0' : `S${w}`));
  return (
    <details data-trade-timeline={plan.activites.length}>
      <summary>{k('timeline.title')}</summary>
      <p className="inv-muted">{k('timeline.intro', { date: formatDate(language, plan.ouverture) })}</p>
      <p data-timeline-counts>
        {STATUSES.map((s) => `${k(`timeline.statuses.${s}`)} : ${plan.compteurs[s]}`).join(' · ')}
        {plan.compteurs.horsFenetre > 0 && ` · ${k('timeline.lateCount', { count: plan.compteurs.horsFenetre })}`}
      </p>
      <div className="table-scroll">
        <table className="trade-timeline">
          <thead>
            <tr>
              <th scope="col">{k('timeline.activity')}</th>
              {weeks.map((w, i) => <th key={w} scope="col" className={i === plan.semaineCourante ? 'trade-timeline-now' : undefined}>{w}</th>)}
              <th scope="col">{k('timeline.window')}</th>
              <th scope="col">{k('timeline.status')}</th>
            </tr>
          </thead>
          <tbody>
            {plan.activites.map((a) => <Step key={`${a.id}-${a.statut}-${a.misAJourLe ?? ''}`} a={a} base={base} k={k} run={run} write={write} language={language} weeks={plan.semaines} />)}
          </tbody>
        </table>
      </div>
    </details>
  );
}
