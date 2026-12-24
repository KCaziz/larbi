import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlaskConical } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt V2-L (2026-12-23) — the hypotheses of the Canvas and their tests. They are saved with the dossier (one version,
// one journal). The approval freezes the nine blocks; the tests go on. A decision needs its proof, a test its method.

const BLOCKS = ['segments', 'valeur', 'canaux', 'relations', 'revenus', 'ressources', 'activites', 'partenaires', 'couts'];
const LEVELS = ['faible', 'moyenne', 'elevee'];
const DECISIONS = ['a_tester', 'en_test', 'confirmee', 'invalidee', 'inconclusive'];
const toCents = (v) => (v === '' || v === null || v === undefined ? null : Math.round(Number(String(v).replace(',', '.')) * 100));

const nextId = (list) => `H${list.reduce((max, h) => Math.max(max, Number(String(h.id).replace(/\D/g, '')) || 0), 0) + 1}`;
const blank = (list) => ({ id: nextId(list), block: 'segments', text: '', decision: 'a_tester' });
const clean = (h) => Object.fromEntries(Object.entries(h).filter(([, v]) => v !== '' && v !== undefined));

export default function ProjectHypotheses({ project, base, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.hypotheses.${key}`, options);
  const view = useApi(`${base}/hypotheses`);
  const data = view.data;
  const [rows, setRows] = useState([]);
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  useEffect(() => {
    if (data?.applicable) setRows(data.hypotheses ?? []);
  }, [data]);
  if (!data?.applicable) return null;
  const s = data.synthese;
  const set = (id, patch) => setRows((list) => list.map((h) => (h.id === id ? { ...h, ...patch } : h)));
  const save = (e) => {
    e.preventDefault();
    const dossier = { ...project.dossier, hypotheses: rows.map(clean) };
    run(() => api.put(`/fin/entreprise/projets/${project.id}/dossier`, dossier, { ifMatch: project.version }), 'projectsSpace.dossier.saved');
  };
  const level = (h, key, name) => (
    <label key={`${h.id}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <select value={h[key] ?? ''} disabled={!canWrite} onChange={(e) => set(h.id, { [key]: e.target.value || undefined })} name={name}>
        <option value="">{k('unknown')}</option>
        {LEVELS.map((l) => (
          <option key={l} value={l}>{k(`level.${l}`)}</option>
        ))}
      </select>
    </label>
  );
  const text = (h, key, extra = {}) => (
    <label key={`${h.id}.${key}`}>
      {fieldLabel(k(`field.${key}`))}
      <input maxLength={400} disabled={!canWrite} value={h[key] ?? ''} onChange={(e) => set(h.id, { [key]: e.target.value })} {...extra} />
    </label>
  );
  return (
    <div className="dia-shares" id="project-hypotheses">
      <h3 className="pilot-subtitle">
        <FlaskConical size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{data.figee ? k('frozen') : k('intro')}</p>
      {data.repriseDe && <p className="inv-muted" data-canvas-source={data.repriseDe.projectId}>{k('reuse.from', { name: data.repriseDe.nom, version: data.repriseDe.versionReference, count: data.repriseDe.hypothesesReprises })}</p>}
      {!data.figee && canWrite && <CanvasReuse project={project} base={base} run={run} />}
      {s.allege && <p className="inv-muted">{k('light', { blocks: s.blocsRequis.map((b) => t(`projectsSpace.dossier.bmc.${b}`)).join(', ') })}</p>}
      <p className="inv-muted" data-hypotheses-total={s.total}>
        {k('summary', { total: s.total, toTest: s.parDecision.a_tester, testing: s.parDecision.en_test, confirmed: s.parDecision.confirmee, invalidated: s.parDecision.invalidee, inconclusive: s.parDecision.inconclusive })}
      </p>
      {s.critiquesATester.length > 0 && <p role="status" className="business-document-warning">{k('criticalUntested', { ids: s.critiquesATester.join(', ') })}</p>}
      {s.aArbitrer.length > 0 && <p role="status" className="business-document-warning">{k('toArbitrate', { ids: s.aArbitrer.join(', ') })}</p>}
      {s.enRetard.length > 0 && <p role="status" className="business-document-warning">{k('late', { ids: s.enRetard.join(', ') })}</p>}
      {s.blocsSansHypothese.length > 0 && <p className="inv-muted">{k('noHypothesis', { blocks: s.blocsSansHypothese.map((b) => t(`projectsSpace.dossier.bmc.${b}`)).join(', ') })}</p>}
      <form onSubmit={save} className="business-form">
        {rows.map((h) => (
          <fieldset key={h.id} data-hypothesis={h.id}>
            <legend>{h.id}</legend>
            {h.origine && <p className="inv-muted">{k('reuse.origin', { id: h.origine.id, decision: k(`decision.${h.origine.decision}`) })}</p>}
            <div className="business-form-row">
              <label>
                {fieldLabel(k('field.block'))}
                <select value={h.block} disabled={!canWrite} onChange={(e) => set(h.id, { block: e.target.value })}>
                  {BLOCKS.map((b) => (
                    <option key={b} value={b}>{t(`projectsSpace.dossier.bmc.${b}`)}</option>
                  ))}
                </select>
              </label>
              {text(h, 'text', { required: true })}
              {level(h, 'criticality', `crit-${h.id}`)}
              {level(h, 'confidence', `conf-${h.id}`)}
            </div>
            <div className="business-form-row">
              {text(h, 'threshold', { required: h.decision === 'en_test' })}
              {text(h, 'method', { required: h.decision === 'en_test' })}
              <label>
                {fieldLabel(k('field.cost'))}
                <input inputMode="decimal" required={h.decision === 'en_test'} disabled={!canWrite} value={h.cost === null || h.cost === undefined ? '' : h.cost / 100} onChange={(e) => set(h.id, { cost: toCents(e.target.value) ?? undefined })} />
              </label>
              {text(h, 'owner', { required: h.decision === 'en_test' })}
              <label>
                {fieldLabel(k('field.dueAt'))}
                <input type="date" required={h.decision === 'en_test'} disabled={!canWrite} value={h.dueAt ?? ''} onChange={(e) => set(h.id, { dueAt: e.target.value || undefined })} />
              </label>
            </div>
            <div className="business-form-row">
              <label>
                {fieldLabel(k('field.decision'))}
                <select value={h.decision ?? 'a_tester'} disabled={!canWrite} onChange={(e) => set(h.id, { decision: e.target.value })}>
                  {DECISIONS.map((d) => (
                    <option key={d} value={d}>{k(`decision.${d}`)}</option>
                  ))}
                </select>
              </label>
              {text(h, 'evidence')}
              {text(h, 'result')}
            </div>
            {canWrite && <Button type="button" variant="ghost" onClick={() => setRows((list) => list.filter((x) => x.id !== h.id))}>{k('remove')}</Button>}
          </fieldset>
        ))}
        {canWrite && (
          <>
            <Button type="button" variant="secondary" onClick={() => setRows((list) => [...list, blank(list)])}>{k('add')}</Button>
            <Button type="submit">{k('save')}</Button>
          </>
        )}
      </form>
    </div>
  );
}

// GP-F14 (2026-12-23): start from the approved Canvas of another project. Only a Canvas frozen by an approval is offered; the
// hypotheses taken with it are to be tested again here. Nothing is frozen until this project's own approval.
function CanvasReuse({ project, base, run }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.hypotheses.reuse.${key}`, options);
  const sources = useApi(`${base}/canvas-sources`);
  const [chosen, setChosen] = useState('');
  const [withHypotheses, setWithHypotheses] = useState(true);
  const list = sources.data?.sources ?? [];
  if (list.length === 0) return <p className="inv-muted" data-canvas-sources="0">{k('none')}</p>;
  const take = (e) => {
    e.preventDefault();
    if (!chosen) return;
    run(() => api.post(`${base}/canvas-reprise`, { sourceId: chosen, withHypotheses }, { ifMatch: project.version }), 'business.hypotheses.reuse.done');
  };
  return (
    <form onSubmit={take} className="business-form" data-canvas-sources={list.length}>
      <h4>{k('title')}</h4>
      <p className="inv-muted">{k('intro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(k('source'))}
          <select value={chosen} onChange={(e) => setChosen(e.target.value)} required>
            <option value="">—</option>
            {list.map((src) => (
              <option key={src.id} value={src.id}>
                {k('option', { name: src.code ? `${src.code} · ${src.nom}` : src.nom, version: src.versionReference, blocks: src.blocsRemplis, count: src.hypotheses })}
              </option>
            ))}
          </select>
        </label>
        <label className="pilot-inline">
          <input type="checkbox" checked={withHypotheses} onChange={(e) => setWithHypotheses(e.target.checked)} /> {k('withHypotheses')}
        </label>
      </div>
      <Button type="submit" variant="secondary" disabled={!chosen}>{k('take')}</Button>
    </form>
  );
}
