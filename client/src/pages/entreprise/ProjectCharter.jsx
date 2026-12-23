import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { invoicingError } from './Invoicing.jsx';
import { loadProjectModels } from '../projets/projectModels.js';

// test.txt V2-A and V2-C (2026-12-23) — the qualification of a project (an unknown stays unknown), what the model will
// bring (the preview before the work starts), and the charter, frozen in the baseline at the approval.

const CONTEXTS = ['creation', 'exploitation', 'croissance', 'changement_statut', 'international', 'financement', 'difficulte', 'cessation'];
const RESIDENCES = ['algerie', 'etranger', 'mixte'];
// DATA-09, DATA-10 (2026-12-23): controlled lists.
const LEGAL_FORMS = ['auto_entrepreneur', 'personne_physique_ifu', 'personne_physique_reel', 'eurl', 'sarl', 'snc', 'spas', 'spa', 'association', 'cooperative', 'autre'];
const CHOICES = { legalForm: LEGAL_FORMS, fiscalResidence: ['algerie', 'etranger'], exchangeResidence: ['resident', 'non_resident'] };
const TEXT = ['activity', 'status', 'objective', 'resources'];
const NUMBERS = ['partners', 'employees'];

export default function ProjectCharter({ base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.charter.${key}`, options);
  const qualification = useApi(`${base}/qualification`);
  const charter = useApi(`${base}/fiche`);
  const cycle = useApi(`${base}/cycle`);
  const [form, setForm] = useState({});
  const [fiche, setFiche] = useState({ objective: '', scope: '', exclusions: '', beneficiary: '', deliverables: '' });
  const [model, setModel] = useState(null);
  const [error, setError] = useState(null);
  const [saved, setSaved] = useState(null);
  const q = qualification.data?.qualification;
  const c = charter.data?.fiche;

  useEffect(() => {
    if (q) setForm({ ...(q.qualification ?? {}) });
  }, [q]);
  useEffect(() => {
    if (c?.fiche) setFiche({ objective: c.fiche.objective ?? '', scope: c.fiche.scope ?? '', exclusions: c.fiche.exclusions ?? '', beneficiary: c.fiche.beneficiary ?? '', deliverables: (c.fiche.deliverables ?? []).join('\n') });
  }, [c]);
  // The preview before the work: the steps, the checklist, the indicators and the risks of the model the project follows.
  const modelId = cycle.data?.cycle?.modele ?? null;
  useEffect(() => {
    let alive = true;
    loadProjectModels(i18n.language).then((data) => {
      if (alive) setModel(data.models.find((m) => m.id === (modelId ?? 'GP01')) ?? null);
    });
    return () => {
      alive = false;
    };
  }, [i18n.language, modelId]);

  const set = (field) => (e) => setForm((p) => ({ ...p, [field]: e.target.value }));
  const frozen = Boolean(c?.figee);
  // SOC-F040: a change of status of the organisation reopens the qualification, even of a frozen project.
  const qualificationFrozen = frozen && !q?.requalification;
  const send = async (path, body, reload) => {
    setError(null);
    setSaved(null);
    try {
      await api.put(`${base}/${path}`, body, { ifMatch: path === 'qualification' ? q.version : c.version });
      setSaved(path);
      reload();
    } catch (err) {
      setError(err.details?.reason === 'baselineFrozen' ? k('frozenError') : invoicingError(t, err));
    }
  };
  const saveQualification = (e) => {
    e.preventDefault();
    const body = {};
    for (const field of [...TEXT, 'context', 'residence', ...Object.keys(CHOICES), 'statusKind', 'currency', 'deadline']) body[field] = form[field] ?? '';
    for (const field of NUMBERS) body[field] = form[field] === '' || form[field] === undefined || form[field] === null ? '' : Math.round(Number(form[field]));
    if (form.newEffectiveAt) body.effectiveAt = form.newEffectiveAt;
    send('qualification', body, () => {
      qualification.reload();
      cycle.reload();
    });
  };
  const saveFiche = (e) => {
    e.preventDefault();
    send('fiche', { ...fiche, deliverables: fiche.deliverables.split('\n').map((x) => x.trim()).filter(Boolean) }, charter.reload);
  };

  if (!q || !c) return null;
  return (
    <div className="dia-shares" id="project-charter">
      <h3 className="pilot-subtitle">
        <ClipboardList size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      {q.requalification && (
        <p role="status" className="business-document-warning" data-requalify={q.requalification.changement.vers}>
          {k('requalify', { from: q.requalification.changement.de ? t(`business.trn.statuses.${q.requalification.changement.de}`) : '—', to: t(`business.trn.statuses.${q.requalification.changement.vers}`), date: q.requalification.changement.effetLe })}
          {' '}{k(`requalifyWay.${q.requalification.voie}`)}
        </p>
      )}
      {q.inconnus.length > 0 && <p className="inv-muted">{k('toCheck')} : {q.inconnus.map((f) => k(`field.${f}`)).join(', ')}</p>}
      {error && <p role="alert" className="business-error">{error}</p>}
      {saved && <p role="status" className="inv-muted">{k('saved')}</p>}

      <form onSubmit={saveQualification} className="business-form">
        <h4>{k('qualification')}</h4>
        {TEXT.map((f) => (
          <label className="field" key={f}>
            {fieldLabel(k(`field.${f}`))}
            <input className="input" value={form[f] ?? ''} onChange={set(f)} disabled={qualificationFrozen} maxLength={300} />
          </label>
        ))}
        <label className="field">
          {fieldLabel(k('field.statusKind'))}
          <select className="input" value={form.statusKind ?? ''} onChange={set('statusKind')} disabled={qualificationFrozen}>
            <option value="">{k('unknown')}</option>
            <option value="acquis">{k('kind.acquis')}</option>
            <option value="vise">{k('kind.vise')}</option>
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('field.context'))}
          <select className="input" value={form.context ?? ''} onChange={set('context')} disabled={qualificationFrozen}>
            <option value="">{k('unknown')}</option>
            {CONTEXTS.map((x) => <option key={x} value={x}>{k(`context.${x}`)}</option>)}
          </select>
        </label>
        <label className="field">
          {fieldLabel(k('field.residence'))}
          <select className="input" value={form.residence ?? ''} onChange={set('residence')} disabled={qualificationFrozen}>
            <option value="">{k('unknown')}</option>
            {RESIDENCES.map((x) => <option key={x} value={x}>{k(`residence.${x}`)}</option>)}
          </select>
        </label>
        {Object.entries(CHOICES).map(([f, list]) => (
          <label className="field" key={f}>
            {fieldLabel(k(`field.${f}`))}
            <select className="input" value={form[f] ?? ''} onChange={set(f)} disabled={qualificationFrozen}>
              <option value="">{k('unknown')}</option>
              {list.map((x) => <option key={x} value={x}>{k(`choice.${f}.${x}`)}</option>)}
            </select>
          </label>
        ))}
        {NUMBERS.map((f) => (
          <label className="field" key={f}>
            {fieldLabel(k(`field.${f}`))}
            <input className="input" type="number" min="0" value={form[f] ?? ''} onChange={set(f)} disabled={qualificationFrozen} />
          </label>
        ))}
        <label className="field">
          {fieldLabel(k('field.deadline'))}
          <input className="input" type="date" value={String(form.deadline ?? '').slice(0, 10)} onChange={set('deadline')} disabled={qualificationFrozen} />
        </label>
        <label className="field">
          {fieldLabel(`${k('field.effectiveAt')} (${k('optional')})`)}
          <input className="input" type="date" value={form.newEffectiveAt ?? ''} min={q.effetLe ?? undefined} onChange={set('newEffectiveAt')} disabled={qualificationFrozen} />
        </label>
        {q.revision && <p className="inv-muted" data-qualification-revision={q.revision}>{k('revision', { revision: q.revision, date: q.effetLe ?? '—' })}</p>}
        {q.revisions?.length > 0 && (
          <details>
            <summary>{k('revisions', { count: q.revisions.length })}</summary>
            <ul>
              {[...q.revisions].reverse().map((r) => (
                <li key={r.revision}>{k('revisionLine', { revision: r.revision, date: r.effetLe ?? '—', values: Object.entries(r.valeurs).filter(([, v]) => v !== null && v !== '').map(([f, v]) => `${k(`field.${f}`)} : ${v}`).join(' · ') || '—' })}</li>
              ))}
            </ul>
          </details>
        )}
        {!qualificationFrozen && <Button type="submit">{k('saveQualification')}</Button>}
      </form>

      <form onSubmit={saveFiche} className="business-form">
        <h4>{k('charter')}</h4>
        {frozen && <p className="inv-muted">{k('frozen', { date: c.referenceLe ? formatDate(i18n.language, c.referenceLe) : '' })}</p>}
        {['objective', 'scope', 'exclusions', 'beneficiary'].map((f) => (
          <label className="field" key={f}>
            {fieldLabel(k(`charterField.${f}`))}
            <input className="input" value={fiche[f]} onChange={(e) => setFiche((p) => ({ ...p, [f]: e.target.value }))} disabled={frozen} maxLength={600} />
          </label>
        ))}
        <label className="field">
          {fieldLabel(k('charterField.deliverables'))}
          <textarea className="input" rows={3} value={fiche.deliverables} onChange={(e) => setFiche((p) => ({ ...p, deliverables: e.target.value }))} disabled={frozen} />
        </label>
        {!frozen && <Button type="submit">{k('saveCharter')}</Button>}
      </form>
      {c.versions.length > 0 && (
        <details>
          <summary>{k('versions', { count: c.versions.length })}</summary>
          <ul className="trade-pieces">
            {c.versions.map((v, i) => (
              <li key={i}>{formatDate(i18n.language, v.le)} · {v.par ?? '—'} · {v.avant?.objective ?? k('unknown')}</li>
            ))}
          </ul>
        </details>
      )}

      {model && (
        <details>
          <summary>{k('preview', { model: model.id })}</summary>
          <p className="inv-muted">{k('previewNote')}</p>
          <h5>{k('previewSteps')}</h5>
          <ol>{model.steps.map((s, i) => <li key={i}><strong>{s[0]}</strong> · {s[1]}</li>)}</ol>
          <h5>{k('previewChecklist')}</h5>
          <ul>{model.checklist.map((x, i) => <li key={i}>{x}</li>)}</ul>
          <h5>{k('previewIndicators')}</h5>
          <ul>{model.indicators.map((x, i) => <li key={i}>{typeof x === 'string' ? x : x[0]}</li>)}</ul>
          <h5>{k('previewRisks')}</h5>
          <ul>{model.risks.map((x, i) => <li key={i}>{typeof x === 'string' ? x : x[0]}</li>)}</ul>
        </details>
      )}
    </div>
  );
}
