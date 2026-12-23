import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Shuffle } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-V (2026-12-23) — moving a project to another model. First a preview of what changes; then one explicit choice
// for every section that holds data. What the new model no longer holds is set aside in the archive, never deleted.

const MODELS = ['GP03', 'GP04', 'GP05', 'GP06', 'GP07', 'GP08', 'GP09', 'GP10'];

export default function ProjectModelMigration({ project, base, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectMigration.${key}`, options);
  const view = useApi(`${base}/modele`);
  const [to, setTo] = useState('');
  const [preview, setPreview] = useState(null);
  const [choices, setChoices] = useState({});
  const [decision, setDecision] = useState('');
  const [proofRef, setProofRef] = useState('');
  const [error, setError] = useState(null);
  const data = view.data;
  if (!data?.applicable || project.acces !== 'manage') return null;
  const targets = MODELS.filter((m) => m !== data.modele);
  const look = async () => {
    setError(null);
    try {
      setPreview(await api.post(`${base}/migration-modele`, { to }));
      setChoices({});
    } catch (err) {
      setError(err.message);
    }
  };
  const apply = async () => {
    const done = await run(() => api.post(`${base}/migration-modele`, { to, apply: true, choices, ...(decision.trim() ? { decision: decision.trim() } : {}), ...(proofRef.trim() ? { proofRef: proofRef.trim() } : {}) }, { ifMatch: data.version }), 'business.projectMigration.done');
    if (done) {
      setPreview(null);
      setTo('');
      view.reload();
    }
  };
  // TR01: the idea becomes a creation with its prerequisites and a written decision; TR02: the creation becomes an
  // operation with the decision and its external proof (a label is its own procedure).
  const needsProof = data.modele === 'GP04' && to === 'GP05';
  const needsDecision = (data.modele === 'GP03' && to === 'GP04') || needsProof;
  const ready = preview && preview.choicesNeeded.every((id) => choices[id]) && (preview.prerequis ?? []).length === 0 && (!needsDecision || decision.trim().length >= 3) && (!needsProof || proofRef.trim().length > 0);
  return (
    <div className="dia-shares" id="project-migration">
      <h3 className="pilot-subtitle">
        <Shuffle size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro', { model: data.modele })}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(k('field.to'))}
          <select value={to} onChange={(e) => { setTo(e.target.value); setPreview(null); }}>
            <option value="">{k('choose')}</option>
            {targets.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <Button type="button" onClick={look} disabled={!to}>{k('preview')}</Button>
      </div>
      {error && <p role="alert" className="business-document-warning">{error}</p>}
      {preview && (
        <div data-migration-preview>
          <p>{k('diff', { removed: preview.diff.removed.length, added: preview.diff.added.length, changed: preview.diff.changed.length })}</p>
          {preview.choicesNeeded.map((id) => (
            <label key={id}>
              {fieldLabel(k('choiceFor', { section: id }))}
              <select value={choices[id] ?? ''} onChange={(e) => setChoices({ ...choices, [id]: e.target.value })}>
                <option value="">{k('choose')}</option>
                <option value="archiver">{k('archive')}</option>
                {preview.diff.added.map((a) => <option key={a} value={`vers:${a}`}>{k('carryTo', { section: a })}</option>)}
              </select>
            </label>
          ))}
          {preview.choicesNeeded.length === 0 && <p className="inv-muted">{k('nothingToChoose')}</p>}
          {(preview.prerequis ?? []).length > 0 && (
            <ul className="business-document-warning" data-migration-prerequisites>
              {preview.prerequis.map((m) => <li key={m}>{k(`prerequisite.${m}`)}</li>)}
            </ul>
          )}
          {preview.reprise && <p className="inv-muted" data-migration-carry>{k('carry', { pieces: preview.reprise.piecesValidees, piecesWaiting: preview.reprise.piecesEnAttente, costs: preview.reprise.coutsValides, costsWaiting: preview.reprise.coutsEnAttente })}</p>}
          {needsDecision && (
            <label className="field">
              {fieldLabel(k(needsProof ? 'field.decisionOperation' : 'field.decision'))}
              <input className="input" value={decision} onChange={(e) => setDecision(e.target.value)} maxLength={500} />
            </label>
          )}
          {needsProof && (
            <label className="field">
              {fieldLabel(k('field.proofRef'))}
              <input className="input" value={proofRef} onChange={(e) => setProofRef(e.target.value)} maxLength={200} />
              <span className="inv-muted">{k('labelApart')}</span>
            </label>
          )}
          <Button type="button" onClick={apply} disabled={!ready}>{k('apply')}</Button>
        </div>
      )}
    </div>
  );
}
