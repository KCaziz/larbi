import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { BMC_BLOCKS, CHRONO_STATUSES, PROJECT_MODES, PROJECT_TOOLS, SMART_STATUSES, SPACE_TOOLS, dossierFromModel, loadProjectModels, modeOfModel, newId, periodDate, smartResult, switchModel } from './projectModels.js';
import '../outils/FiscalSocial.css';
import './Projects.css';

// R45-C (2026-12-15, complément 2): « intégrer le dossier et donner la main à l'utilisateur pour choisir ou
// prioriser les outils de travail qu'il veut utiliser ». The project file: started from the business model of the
// public (GP01 to GP12, the client's référentiel), then the person's own — the tools they keep, in the order they
// put them (the first opens first), and the work of each: SWOT, SMART objectives, Business Model Canvas, chronogram,
// checklist, indicators; the milestones, costs, risks and dashboard of the space are tools too. Saved as a whole on
// the version read; a hidden tool keeps its work.

function useModels() {
  const [models, setModels] = useState(null);
  useEffect(() => {
    let alive = true;
    loadProjectModels()
      .then((data) => alive && setModels(data))
      .catch(() => alive && setModels({ models: [], sections: [] }));
    return () => {
      alive = false;
    };
  }, []);
  return models;
}

export function ProjectDossier({ project, frame, run }) {
  const { t } = useTranslation();
  const data = useModels();
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  if (!data) return <LoadingState />;
  return project.dossier ? (
    <DossierEditor key={`${project.id}-${project.version}`} project={project} frame={frame} models={data.models} canWrite={canWrite} run={run} />
  ) : canWrite ? (
    <StartDossier project={project} frame={frame} models={data.models} run={run} />
  ) : (
    <p className="business-empty">{t('projectsSpace.dossier.none')}</p>
  );
}

// The file as the server keeps it may list its keys in another order: compared key by key.
const canonical = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const save = (project, dossier) => api.put(`/fin/entreprise/projets/${project.id}/dossier`, dossier, { ifMatch: project.version });

function StartDossier({ project, frame, models, run }) {
  const { t } = useTranslation();
  const [modelId, setModelId] = useState(frame.modeleParDefaut ?? 'GP06');
  const model = models.find((m) => m.id === modelId);
  const [mode, setMode] = useState(() => modeOfModel(models.find((m) => m.id === (frame.modeleParDefaut ?? 'GP06'))));
  return (
    <section aria-labelledby="dossier-start" className="dossier-start">
      <h3 id="dossier-start" className="pilot-subtitle">{t('projectsSpace.dossier.startTitle')}</h3>
      <p className="business-blocked-intro">{t('projectsSpace.dossier.startIntro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.dossier.model'))}
          <select id="dossier-model" value={modelId} onChange={(e) => { setModelId(e.target.value); setMode(modeOfModel(models.find((m) => m.id === e.target.value))); }}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} · {m.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {fieldLabel(t('projectsSpace.dossier.mode'))}
          <select id="dossier-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
            {PROJECT_MODES.map((m) => (
              <option key={m} value={m}>
                {t(`projectsSpace.dossier.modes.${m}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {model && (
        <div lang="fr" className="dossier-model-summary">
          <p>{model.summary}</p>
          {model.mode && <p className="inv-muted">{t('projectsSpace.dossier.modelMode', { mode: model.mode })}</p>}
        </div>
      )}
      <p className="inv-muted">{t('projectsSpace.dossier.modeTools', { tools: (frame.modes?.[mode] ?? []).map((k) => t(`projectsSpace.dossier.tools.${k}`)).join(', ') })}</p>
      <Button type="button" onClick={() => run(() => save(project, dossierFromModel(model, mode, frame.modes?.[mode] ?? ['checklist'])), 'projectsSpace.dossier.started')}>
        {t('projectsSpace.dossier.start')}
      </Button>
    </section>
  );
}

function DossierEditor({ project, frame, models, canWrite, run }) {
  const { t } = useTranslation();
  const [d, setD] = useState(() => structuredClone(project.dossier));
  const [tab, setTab] = useState(d.tools[0] ?? null);
  const model = models.find((m) => m.id === d.model);
  const dirty = canonical(d) !== canonical(project.dossier);
  const set = (key, value) => setD((p) => ({ ...p, [key]: typeof value === 'function' ? value(p[key]) : value }));
  const active = d.tools.includes(tab) ? tab : (d.tools[0] ?? null);

  return (
    <div className="dossier">
      <div className="dossier-head">
        <p>
          <strong>{model ? `${model.id} · ${model.title}` : d.model}</strong> · {t(`projectsSpace.dossier.modes.${d.mode}`)}
        </p>
        {canWrite && (
          <Button type="button" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty} onClick={() => run(() => save(project, d), 'projectsSpace.dossier.saved')}>
            {t('projectsSpace.dossier.save')}
          </Button>
        )}
      </div>
      {dirty && <p className="business-document-warning" role="status">{t('projectsSpace.dossier.unsaved')}</p>}
      {canWrite && <ChangeModel d={d} models={models} onChange={(next) => setD((p) => switchModel(p, next))} />}

      <ToolChooser d={d} set={set} frame={frame} canWrite={canWrite} />

      {d.tools.length === 0 ? (
        <p className="business-empty">{t('projectsSpace.dossier.noTool')}</p>
      ) : (
        <>
          <div className="business-tabs" role="tablist" aria-label={t('projectsSpace.dossier.toolsLabel')}>
            {d.tools.map((key) => (
              <button key={key} type="button" role="tab" id={`dossier-tab-${key}`} aria-selected={active === key} className={active === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setTab(key)}>
                {t(`projectsSpace.dossier.tools.${key}`)}
              </button>
            ))}
          </div>
          <div role="tabpanel" aria-labelledby={`dossier-tab-${active}`} className="dossier-panel">
            {active === 'swot' && <Swot d={d} set={set} canWrite={canWrite} />}
            {active === 'smart' && <Smart d={d} set={set} canWrite={canWrite} />}
            {active === 'bmc' && <Bmc d={d} set={set} canWrite={canWrite} />}
            {active === 'chronogramme' && <Chrono d={d} set={set} canWrite={canWrite} />}
            {active === 'checklist' && <Checklist d={d} set={set} canWrite={canWrite} />}
            {active === 'indicateurs' && <Indicators d={d} set={set} canWrite={canWrite} model={model} />}
            {SPACE_TOOLS[active] && (
              <p>
                {t(`projectsSpace.dossier.spaceTool.${active}`)}{' '}
                <Link to={`/projets/${SPACE_TOOLS[active]}?projet=${project.id}`}>{t('projectsSpace.dossier.open', { tool: t(`projectsSpace.dossier.tools.${active}`) })}</Link>
              </p>
            )}
          </div>
        </>
      )}
      {model && <ModelReminder model={model} />}
    </div>
  );
}

/** GP-T16: another model for this file; what is written stays, the new model's proposals are added (to save). */
function ChangeModel({ d, models, onChange }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  const next = models.find((m) => m.id === target);
  return (
    <details className="dossier-change-model">
      <summary>{t('projectsSpace.dossier.changeModel')}</summary>
      <p className="inv-muted">{t('projectsSpace.dossier.changeModelHint')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.dossier.model'))}
          <select id="dossier-model-change" value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{t('projectsSpace.dossier.chooseModel')}</option>
            {models
              .filter((m) => m.id !== d.model)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} · {m.title}
                </option>
              ))}
          </select>
        </label>
        <Button
          type="button"
          variant="secondary"
          disabled={!next}
          onClick={() => {
            onChange(next);
            setTarget('');
          }}
        >
          {t('projectsSpace.dossier.applyModel')}
        </Button>
      </div>
    </details>
  );
}

/** The person's tools: kept or not, and in which order — the first is the one the file opens on. */
function ToolChooser({ d, set, frame, canWrite }) {
  const { t } = useTranslation();
  const others = PROJECT_TOOLS.filter((k) => !d.tools.includes(k));
  const move = (i, step) =>
    set('tools', (list) => {
      const next = [...list];
      [next[i], next[i + step]] = [next[i + step], next[i]];
      return next;
    });
  return (
    <details className="dossier-tools" open={d.tools.length === 0}>
      <summary>{t('projectsSpace.dossier.chooseTools')}</summary>
      <p className="inv-muted">{t('projectsSpace.dossier.chooseIntro')}</p>
      <label className="pilot-inline">
        {fieldLabel(t('projectsSpace.dossier.mode'))}
        <select id="dossier-mode-edit" value={d.mode} disabled={!canWrite} onChange={(e) => { set('mode', e.target.value); set('tools', frame.modes?.[e.target.value] ?? []); }}>
          {PROJECT_MODES.map((m) => (
            <option key={m} value={m}>
              {t(`projectsSpace.dossier.modes.${m}`)}
            </option>
          ))}
        </select>
      </label>
      <ol className="dossier-tool-list" id="dossier-tool-order">
        {d.tools.map((key, i) => (
          <li key={key} data-tool={key}>
            <span className="dossier-tool-name">{t(`projectsSpace.dossier.tools.${key}`)}</span>
            {canWrite && (
              <span className="dossier-tool-actions">
                <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.up', { tool: t(`projectsSpace.dossier.tools.${key}`) })} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp size={16} aria-hidden="true" />
                </button>
                <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.down', { tool: t(`projectsSpace.dossier.tools.${key}`) })} disabled={i === d.tools.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown size={16} aria-hidden="true" />
                </button>
                <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.hide', { tool: t(`projectsSpace.dossier.tools.${key}`) })} onClick={() => set('tools', (list) => list.filter((k) => k !== key))}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      {canWrite && others.length > 0 && (
        <div className="dossier-tool-add">
          {others.map((key) => (
            <Button key={key} type="button" variant="ghost" onClick={() => set('tools', (list) => [...list, key])}>
              <Plus size={14} aria-hidden="true" /> {t(`projectsSpace.dossier.tools.${key}`)}
            </Button>
          ))}
        </div>
      )}
    </details>
  );
}

const SCORES = [1, 2, 3, 4, 5];
const nullable = (v) => (v.trim() === '' ? null : v);
const numberOrNull = (v) => (v === '' || Number.isNaN(Number(v)) ? null : Number(v));

function Swot({ d, set, canWrite }) {
  const { t } = useTranslation();
  const update = (id, patch) => set('swot', (list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const ranked = useMemo(() => [...d.swot].sort((a, b) => b.impact * b.urgency - a.impact * a.urgency).slice(0, 3), [d.swot]);
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.swotIntro')}</p>
      <div className="swot-grid">
        {['S', 'W', 'O', 'T'].map((cat) => (
          <section key={cat} className={`swot-cell swot-${cat}`} aria-labelledby={`swot-${cat}`}>
            <h4 id={`swot-${cat}`}>{t(`projectsSpace.dossier.swot.${cat}`)}</h4>
            <ul>
              {d.swot
                .filter((f) => f.category === cat)
                .map((f) => (
                  <li key={f.id} className="swot-factor">
                    <input aria-label={t('projectsSpace.dossier.factor')} value={f.label} disabled={!canWrite} maxLength={300} onChange={(e) => update(f.id, { label: e.target.value })} />
                    <span className="swot-scores">
                      <label>
                        {t('projectsSpace.dossier.impact')}
                        <select value={f.impact} disabled={!canWrite} onChange={(e) => update(f.id, { impact: Number(e.target.value) })}>
                          {SCORES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </label>
                      <label>
                        {t('projectsSpace.dossier.urgency')}
                        <select value={f.urgency} disabled={!canWrite} onChange={(e) => update(f.id, { urgency: Number(e.target.value) })}>
                          {SCORES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </label>
                      <span className="tax-chip">{t('projectsSpace.dossier.score', { score: f.impact * f.urgency })}</span>
                      <label className="pilot-check">
                        <input type="checkbox" checked={f.confirmed} disabled={!canWrite} onChange={(e) => update(f.id, { confirmed: e.target.checked })} /> {t('projectsSpace.dossier.confirmed')}
                      </label>
                      {canWrite && (
                        <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('swot', (list) => list.filter((x) => x.id !== f.id))}>
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
            {canWrite && (
              <Button type="button" variant="ghost" onClick={() => set('swot', (list) => [...list, { id: newId(cat), category: cat, label: t('projectsSpace.dossier.newFactor'), proof: null, impact: 3, urgency: 3, confirmed: false }])}>
                <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addFactor')}
              </Button>
            )}
          </section>
        ))}
      </div>
      {ranked.length > 0 && (
        <p className="inv-muted" id="swot-priorities">
          {t('projectsSpace.dossier.priorities')} {ranked.map((f) => `${f.label} (${f.impact * f.urgency})`).join(' · ')}
        </p>
      )}
      <h4>{t('projectsSpace.dossier.strategies')}</h4>
      <ul className="dossier-rows">
        {d.strategies.map((s) => (
          <li key={s.id}>
            <select aria-label={t('projectsSpace.dossier.strategyKind')} value={s.kind} disabled={!canWrite} onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, kind: e.target.value } : x)))}>
              {['SO', 'WO', 'ST', 'WT'].map((k) => <option key={k} value={k}>{t(`projectsSpace.dossier.tows.${k}`)}</option>)}
            </select>
            <input aria-label={t('projectsSpace.dossier.strategy')} value={s.label} disabled={!canWrite} maxLength={300} onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)))} />
            {canWrite && (
              <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('strategies', (list) => list.filter((x) => x.id !== s.id))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canWrite && d.strategies.length < 20 && (
        <Button type="button" variant="ghost" onClick={() => set('strategies', (list) => [...list, { id: newId('ST'), kind: 'SO', label: t('projectsSpace.dossier.newStrategy') }])}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addStrategy')}
        </Button>
      )}
    </>
  );
}

function Smart({ d, set, canWrite }) {
  const { t } = useTranslation();
  const update = (id, patch) => set('smart', (list) => list.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.smartIntro')}</p>
      {d.smart.map((o) => {
        const result = smartResult(o);
        return (
          <fieldset key={o.id} className="smart-card" data-id={o.id}>
            <legend>
              {o.id} <span className={`tax-chip smart-${result}`}>{t(`projectsSpace.dossier.results.${result}`)}</span>
            </legend>
            <label className="smart-wide">
              {fieldLabel(t('projectsSpace.dossier.smartFields.label'))}
              <textarea value={o.label} disabled={!canWrite} maxLength={400} rows={2} onChange={(e) => update(o.id, { label: e.target.value })} />
            </label>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.indicator'))}
                <input value={o.indicator ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(o.id, { indicator: nullable(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.base'))}
                <input inputMode="decimal" value={o.base ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { base: numberOrNull(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.operator'))}
                <select value={o.operator} disabled={!canWrite} onChange={(e) => update(o.id, { operator: e.target.value })}>
                  {['>=', '<=', '='].map((op) => <option key={op} value={op}>{op === '>=' ? '≥' : op === '<=' ? '≤' : '='}</option>)}
                </select>
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.target'))}
                <input inputMode="decimal" className="smart-target" value={o.target ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { target: numberOrNull(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.unit'))}
                <input value={o.unit ?? ''} disabled={!canWrite} maxLength={30} onChange={(e) => update(o.id, { unit: nullable(e.target.value) })} />
              </label>
            </div>
            <div className="business-form-row">
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.dueAt'))}
                <DateInput value={o.dueAt ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { dueAt: e.target.value || null })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.owner'))}
                <input value={o.owner ?? ''} disabled={!canWrite} maxLength={120} onChange={(e) => update(o.id, { owner: nullable(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.status'))}
                <select value={o.status} disabled={!canWrite} onChange={(e) => update(o.id, { status: e.target.value })}>
                  {SMART_STATUSES.map((s) => <option key={s} value={s}>{t(`projectsSpace.dossier.smartStatuses.${s}`)}</option>)}
                </select>
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.measure'))}
                <input inputMode="decimal" className="smart-measure" value={o.measure ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { measure: numberOrNull(e.target.value) })} />
              </label>
            </div>
            {canWrite && (
              <Button type="button" variant="ghost" onClick={() => set('smart', (list) => list.filter((x) => x.id !== o.id))}>
                <Trash2 size={14} aria-hidden="true" /> {t('projectsSpace.dossier.remove')}
              </Button>
            )}
          </fieldset>
        );
      })}
      {canWrite && d.smart.length < 30 && (
        <Button type="button" variant="ghost" onClick={() => set('smart', (list) => [...list, { id: `O${list.length + 1}`.slice(0, 12), label: t('projectsSpace.dossier.newObjective'), indicator: null, base: null, target: null, operator: '>=', unit: null, dueAt: null, owner: null, status: 'brouillon', measure: null }])}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addObjective')}
        </Button>
      )}
    </>
  );
}

function Bmc({ d, set, canWrite }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.bmcIntro')}</p>
      <div className="bmc-grid">
        {BMC_BLOCKS.map((key) => (
          <label key={key} className={`bmc-${key}`}>
            <span className="bmc-title">{t(`projectsSpace.dossier.bmc.${key}`)}</span>
            <span className="inv-muted">{t(`projectsSpace.dossier.bmcHints.${key}`)}</span>
            <textarea id={`bmc-${key}`} value={d.bmc[key]} disabled={!canWrite} maxLength={1000} rows={4} onChange={(e) => set('bmc', (b) => ({ ...b, [key]: e.target.value }))} />
          </label>
        ))}
      </div>
    </>
  );
}

function Chrono({ d, set, canWrite }) {
  const { t, i18n } = useTranslation();
  const c = d.chrono;
  const periods = Math.max(6, ...c.items.map((i) => i.to));
  const update = (id, patch) => set('chrono', (ch) => ({ ...ch, items: ch.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const prefix = t(`projectsSpace.dossier.unitShort.${c.unit}`);
  const date = (period) => periodDate(c.startAt, c.unit, period);
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.chronoIntro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.dossier.startAt'))}
          <DateInput id="chrono-start" value={c.startAt ?? ''} disabled={!canWrite} onChange={(e) => set('chrono', (ch) => ({ ...ch, startAt: e.target.value || null }))} />
        </label>
        <label>
          {fieldLabel(t('projectsSpace.dossier.unit'))}
          <select value={c.unit} disabled={!canWrite} onChange={(e) => set('chrono', (ch) => ({ ...ch, unit: e.target.value }))}>
            {['semaine', 'mois'].map((u) => <option key={u} value={u}>{t(`projectsSpace.dossier.units.${u}`)}</option>)}
          </select>
        </label>
      </div>
      <div className="table-scroll">
        <table className="inv-table chrono-table">
          <thead>
            <tr>
              <th scope="col">{t('projectsSpace.dossier.activity')}</th>
              <th scope="col">{t('projectsSpace.dossier.window')}</th>
              {Array.from({ length: periods }, (_, i) => (
                <th key={i} scope="col" className="chrono-period">
                  {prefix}
                  {i + 1}
                </th>
              ))}
              <th scope="col">{t('projectsSpace.dossier.ownerProof')}</th>
              <th scope="col">{t('business.trade.status')}</th>
            </tr>
          </thead>
          <tbody>
            {c.items.map((item) => (
              <tr key={item.id} data-id={item.id} className={`chrono-${item.status}`}>
                <th scope="row">
                  <input aria-label={t('projectsSpace.dossier.activity')} value={item.label} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { label: e.target.value })} />
                  {item.prereq && <span className="inv-muted chrono-prereq">{t('projectsSpace.dossier.prereq', { prereq: item.prereq })}</span>}
                </th>
                <td className="chrono-window">
                  <input aria-label={t('projectsSpace.dossier.from')} type="number" min={1} max={104} value={item.from} disabled={!canWrite} onChange={(e) => update(item.id, { from: Math.max(1, Number(e.target.value) || 1), to: Math.max(item.to, Number(e.target.value) || 1) })} />
                  –
                  <input aria-label={t('projectsSpace.dossier.to')} type="number" min={item.from} max={104} value={item.to} disabled={!canWrite} onChange={(e) => update(item.id, { to: Math.max(item.from, Number(e.target.value) || item.from) })} />
                  {c.startAt && <span className="inv-muted chrono-dates">{formatDate(i18n.language, date(item.from))}</span>}
                </td>
                {Array.from({ length: periods }, (_, i) => (
                  <td key={i} className={i + 1 >= item.from && i + 1 <= item.to ? 'chrono-on' : 'chrono-off'} aria-hidden="true" />
                ))}
                <td>
                  <input aria-label={t('projectsSpace.dossier.ownerProof')} value={item.owner ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { owner: nullable(e.target.value) })} />
                </td>
                <td>
                  <select aria-label={t('business.trade.status')} value={item.status} disabled={!canWrite} onChange={(e) => update(item.id, { status: e.target.value })}>
                    {CHRONO_STATUSES.map((s) => <option key={s} value={s}>{t(`projectsSpace.dossier.chronoStatuses.${s}`)}</option>)}
                  </select>
                  {canWrite && (
                    <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('chrono', (ch) => ({ ...ch, items: ch.items.filter((x) => x.id !== item.id) }))}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!c.startAt && <p className="inv-muted">{t('projectsSpace.dossier.noStart')}</p>}
      {canWrite && c.items.length < 60 && (
        <Button type="button" variant="ghost" onClick={() => set('chrono', (ch) => ({ ...ch, items: [...ch.items, { id: newId('A'), label: t('projectsSpace.dossier.newActivity'), from: 1, to: 1, prereq: null, owner: null, status: 'a_faire' }] }))}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addActivity')}
        </Button>
      )}
    </>
  );
}

function Checklist({ d, set, canWrite }) {
  const { t } = useTranslation();
  const done = d.checklist.filter((c) => c.done).length;
  return (
    <>
      <p className="inv-muted" id="dossier-checklist-progress">{t('projectsSpace.dossier.checklistProgress', { done, total: d.checklist.length })}</p>
      <ul className="dossier-rows">
        {d.checklist.map((c) => (
          <li key={c.id}>
            <input type="checkbox" aria-label={c.label} checked={c.done} disabled={!canWrite} onChange={(e) => set('checklist', (list) => list.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)))} />
            <input aria-label={t('projectsSpace.dossier.checkItem')} value={c.label} disabled={!canWrite} maxLength={300} onChange={(e) => set('checklist', (list) => list.map((x) => (x.id === c.id ? { ...x, label: e.target.value } : x)))} />
            {canWrite && (
              <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('checklist', (list) => list.filter((x) => x.id !== c.id))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canWrite && d.checklist.length < 60 && (
        <Button type="button" variant="ghost" onClick={() => set('checklist', (list) => [...list, { id: newId('C'), label: t('projectsSpace.dossier.newCheck'), done: false }])}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addCheck')}
        </Button>
      )}
    </>
  );
}

function Indicators({ d, set, canWrite, model }) {
  const { t } = useTranslation();
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.indicatorsIntro')}</p>
      <ul className="dossier-rows">
        {d.indicators.map((k) => (
          <li key={k.id}>
            <input aria-label={t('projectsSpace.dossier.indicator')} value={k.label} disabled={!canWrite} maxLength={200} onChange={(e) => set('indicators', (list) => list.map((x) => (x.id === k.id ? { ...x, label: e.target.value } : x)))} />
            <input aria-label={t('projectsSpace.dossier.indicatorValue')} placeholder={t('projectsSpace.dossier.indicatorValue')} value={k.value ?? ''} disabled={!canWrite} maxLength={100} onChange={(e) => set('indicators', (list) => list.map((x) => (x.id === k.id ? { ...x, value: nullable(e.target.value) } : x)))} />
            {canWrite && (
              <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('indicators', (list) => list.filter((x) => x.id !== k.id))}>
                <Trash2 size={14} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {canWrite && d.indicators.length < 30 && (
        <Button type="button" variant="ghost" onClick={() => set('indicators', (list) => [...list, { id: newId('I'), label: t('projectsSpace.dossier.newIndicator'), value: null }])}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addIndicator')}
        </Button>
      )}
      {model?.risks?.length > 0 && <p className="inv-muted">{t('projectsSpace.dossier.modelRisks', { risks: model.risks.join(', ') })}</p>}
    </>
  );
}

/** The model the file started from, as the client wrote it: steps, controls, risks, adaptation. */
function ModelReminder({ model }) {
  const { t } = useTranslation();
  return (
    <details className="dossier-model" lang="fr">
      <summary>{t('projectsSpace.dossier.modelReminder', { model: `${model.id} · ${model.title}` })}</summary>
      <p>{model.summary}</p>
      {model.variants && <p className="inv-muted">{model.variants}</p>}
      <table className="doc-table">
        <thead>
          <tr>
            <th scope="col">Étape</th>
            <th scope="col">Actions principales</th>
            <th scope="col">Preuve / livrable</th>
          </tr>
        </thead>
        <tbody>
          {model.steps.map((s) => (
            <tr key={s[0]}>
              <th scope="row">{s[0]}</th>
              <td>{s[1]}</td>
              <td>{s[2]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {model.plan?.adaptation && <p>{model.plan.adaptation}</p>}
      {model.link && <p className="inv-muted">{model.link}</p>}
      <Notice variant="info">{t('projectsSpace.dossier.modelNote')}</Notice>
    </details>
  );
}
