import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Flag } from 'lucide-react';
import { api, ApiError } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';

// test.txt V2-B (2026-12-23) — the life cycle of one project, from the first draft to the closing: the gates, what each
// one asks, a refusal that goes back with its reason, a pause that returns where it was, an abandon that keeps the
// history. The server decides; this only shows what it answers.

const PHASES = ['draft', 'framed', 'validating', 'approved', 'running', 'acceptance', 'closed'];

export default function ProjectLifecycle({ base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.lifecycle.${key}`, options);
  const cycle = useApi(`${base}/cycle`);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState([]);
  const [key, setKey] = useState(newIdempotencyKey);
  const state = cycle.data?.cycle;

  const move = async (to, needsReason = false) => {
    setError(null);
    setMissing([]);
    if (needsReason && note.trim().length < 3) {
      setError(k('errors.reasonRequired'));
      return;
    }
    try {
      await api.post(`${base}/cycle`, { to, ...(note.trim() ? { note: note.trim() } : {}) }, { idempotencyKey: key, ifMatch: state.version });
      setNote('');
      setKey(newIdempotencyKey());
      cycle.reload();
    } catch (err) {
      const reason = err instanceof ApiError ? err.details?.reason : null;
      if (reason === 'gateRequirements') setMissing(err.details.missing ?? []);
      else if (['reasonRequired', 'projectOver', 'inOrder', 'backOneGate', 'resumeWhereItWas', 'notActive', 'staleVersion'].includes(reason)) setError(k(`errors.${reason}`));
      else setError(invoicingError(t, err));
    }
  };

  if (!state) return null;
  const paused = state.phase === 'suspended' || state.phase === 'blocked';
  const current = paused ? state.avantPause : state.phase;
  return (
    <div className="dia-shares" id="project-lifecycle">
      <h3 className="pilot-subtitle">
        <Flag size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <ol className="trade-pieces" aria-label={k('title')}>
        {PHASES.map((phase, index) => (
          <li key={phase} data-phase={phase} aria-current={phase === current ? 'step' : undefined}>
            <strong>J{index}</strong> · {k(`phase.${phase}`)}
            {phase === current && <span className="inv-muted"> · {k('here')}</span>}
          </li>
        ))}
      </ol>
      <p>
        <strong>{k(`phase.${state.phase}`)}</strong>
        {state.depuis && <span className="inv-muted"> · {formatDate(i18n.language, state.depuis)}</span>}
        {state.motif && <span className="inv-muted"> · {state.motif}</span>}
      </p>
      {state.terminal ? (
        <>
          <p className="business-empty">{k('over')}</p>
          {state.resteASuivre?.length > 0 && (
            <div data-follow-up={state.resteASuivre.length}>
              <h4 className="pilot-subtitle">{k('followTitle')}</h4>
              <ul className="trade-pieces">
                {state.resteASuivre.map((o) => (
                  <li key={o.id}>
                    {k('followLine', { label: o.libelle, state: t(`business.work.obligationState.${o.etat}`), due: o.echeance ? k('followDue', { date: formatDate(i18n.language, o.echeance) }) : '' })}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <>
          {state.prochaine && !paused && (
            <p className="inv-muted">
              {k('next', { gate: state.prochaine.jalon, phase: k(`phase.${state.prochaine.phase}`) })}
              {state.prochaine.manque.length > 0 && <> · {k('missing')} : {state.prochaine.manque.map((m) => k(`need.${m}`)).join(' ; ')}</>}
            </p>
          )}
          {missing.length > 0 && (
            <p role="alert" className="business-error">
              {k('refused')} : {missing.map((m) => k(`need.${m}`)).join(' ; ')}
            </p>
          )}
          {error && (
            <p role="alert" className="business-error">
              {error}
            </p>
          )}
          <label className="field">
            {fieldLabel(k('reason'))}
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
          </label>
          <div className="inv-actions">
            {state.prochaine && !paused && <Button onClick={() => move(state.prochaine.phase, state.prochaine.phase === 'closed')}>{k('advance', { gate: state.prochaine.jalon })}</Button>}
            {state.retourPossible && !paused && <Button variant="secondary" onClick={() => move(PHASES[PHASES.indexOf(state.phase) - 1], true)}>{k('refuse')}</Button>}
            {paused && <Button onClick={() => move(state.avantPause)}>{k('resume')}</Button>}
            {state.peutSuspendre && !paused && <Button variant="secondary" onClick={() => move('suspended', true)}>{k('pause')}</Button>}
            {state.peutSuspendre && !paused && <Button variant="secondary" onClick={() => move('blocked', true)}>{k('block')}</Button>}
            {state.peutAbandonner && <Button variant="secondary" onClick={() => move('abandoned', true)}>{k('abandon')}</Button>}
          </div>
        </>
      )}
      {state.historique.length > 0 && (
        <details>
          <summary>{k('history')}</summary>
          <ul className="trade-pieces">
            {state.historique.map((row, index) => (
              <li key={index}>
                {formatDate(i18n.language, row.le)} · {row.par ?? '—'} · {k(`phase.${row.de}`)} → {k(`phase.${row.vers}`)}
                {row.motif && <span className="inv-muted"> · {row.motif}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
