import { useEffect, useMemo, useState } from 'react';
import SpaceLink from '../../components/ui/SpaceLink.jsx';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate, formatNumber, formatRatio } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { toolsFor, BMC_BLOCKS, BMC_LIGHT_BLOCKS, CHRONO_STATUSES, CHRONO_UNITS, CHRONO_WINDOW_MAX, MODELS_OF_PUBLIC, PROJECT_MODES, PROJECT_TOOLS, SMART_STATUSES, SPACE_TOOLS, STEP_STATUSES, STEP_TABS, EXTENSION_STEPS, PROJECT_EXTENSIONS, chronoSchedule, wouldCycle, DEFAULT_FORECAST, FORECAST_SCENARIOS, forecastScenario, financingPlan, rollingCash, combineModel, toggleExtension, uncombineModel, dossierFromModel, loadProjectModels, modeOfModel, newId, periodDate, smartResult, switchModel } from './projectModels.js';
import { TAB_SLUGS, tabGroupsOf, tabLabelKey } from '../entreprise/businessTabs.js';
import ProjectWork from '../entreprise/ProjectWork.jsx';
import ProjectReviews from '../entreprise/ProjectReviews.jsx';
import ProjectChanges from '../entreprise/ProjectChanges.jsx';
import ProjectLifecycle from '../entreprise/ProjectLifecycle.jsx';
import ProjectFollowOn from '../entreprise/ProjectFollowOn.jsx';
import { spaceByKey, spaceOfPublicKey } from '../../config/spaces.js';
import '../outils/FiscalSocial.css';
import './Projects.css';

// R45-C (2026-12-15, complément 2): « intégrer le dossier et donner la main à l'utilisateur pour choisir ou
// prioriser les outils de travail qu'il veut utiliser ». The project file: started from the business model of the
// public (GP01 to GP12, the client's référentiel), then the person's own — the tools they keep, in the order they
// put them (the first opens first), and the work of each: SWOT, SMART objectives, Business Model Canvas, chronogram,
// checklist, indicators; the milestones, costs, risks and dashboard of the space are tools too. Saved as a whole on
// the version read; a hidden tool keeps its work.

function useModels() {
  const { i18n } = useTranslation();
  const [models, setModels] = useState(null);
  useEffect(() => {
    let alive = true;
    loadProjectModels(i18n.language)
      .then((data) => alive && setModels(data))
      .catch(() => alive && setModels({ models: [], sections: [] }));
    return () => {
      alive = false;
    };
  }, [i18n.language]);
  return models;
}

export function ProjectDossier({ project, frame, run, publicKey = null }) {
  const { t } = useTranslation();
  const data = useModels();
  const canWrite = project.acces === 'manage' || project.acces === 'contribute';
  if (!data) return <LoadingState />;
  const allowed = MODELS_OF_PUBLIC[publicKey];
  const models = allowed ? data.models.filter((m) => allowed.includes(m.id) || m.id === project.dossier?.model) : data.models;
  return project.dossier ? (
    <DossierEditor key={`${project.id}-${project.version}`} project={project} frame={frame} models={models} canWrite={canWrite} run={run} publicKey={publicKey} />
  ) : canWrite ? (
    <StartDossier project={project} frame={{ ...frame, modeleParDefaut: allowed && !allowed.includes(frame.modeleParDefaut) ? allowed[0] : frame.modeleParDefaut }} models={models} run={run} />
  ) : (
    <p className="business-empty">{t('projectsSpace.dossier.none')}</p>
  );
}

// The file as the server keeps it may list its keys in another order: compared key by key.
const canonical = (value) => JSON.stringify(value, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));
const save = (project, dossier) => api.put(`/fin/entreprise/projets/${project.id}/dossier`, dossier, { ifMatch: project.version });

function StartDossier({ project, frame, models, run }) {
  const { t, i18n } = useTranslation();
  const [modelId, setModelId] = useState(frame.modeleParDefaut ?? 'GP06');
  const model = models.find((m) => m.id === modelId);
  const [mode, setMode] = useState(() => modeOfModel(models.find((m) => m.id === (frame.modeleParDefaut ?? 'GP06'))));
  // GP-F03, SOC-F004 (2026-12-23): the composition — combined model, extensions — previewed by the server against the
  // organisation's profile, then confirmed before the dossier is instantiated.
  const [extra, setExtra] = useState('');
  const [extensions, setExtensions] = useState([]);
  const [confirmed, setConfirmed] = useState(false);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    let alive = true;
    if (!modelId) return undefined;
    api
      .post(`/fin/entreprise/projets/${project.id}/dossier/apercu`, { model: modelId, models: extra ? [extra] : [], extensions, mode })
      .then((r) => {
        if (!alive) return;
        // A changed composition is confirmed again.
        setPreview(r);
        setConfirmed(false);
      })
      .catch(() => alive && setPreview(null));
    return () => {
      alive = false;
    };
  }, [project.id, modelId, extra, extensions, mode]);
  const extraModel = models.find((m) => m.id === extra);
  const build = () => {
    let d = dossierFromModel(model, mode, toolsFor(model.id, frame.modes?.[mode]));
    if (extraModel) d = combineModel(d, extraModel);
    for (const key of extensions) d = toggleExtension(d, key, true);
    return extraModel ? { ...d, confirmModels: true } : d;
  };
  const blocked = preview && (!preview.compatible || (preview.confirmationRequise && !confirmed));
  return (
    <section aria-labelledby="dossier-start" className="dossier-start">
      <h3 id="dossier-start" className="pilot-subtitle">{t('projectsSpace.dossier.startTitle')}</h3>
      <p className="business-blocked-intro">{t('projectsSpace.dossier.startIntro')}</p>
      {model?.library && <p className="inv-muted" id="dossier-library">{t('projectsSpace.dossier.libraryNote', { smart: model.library.smart.length, bmc: model.library.bmc.length })}{i18n.language?.slice(0, 2) !== 'fr' ? ` ${t('projectsSpace.dossier.libraryInFrench')}` : ''}</p>}
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.dossier.model'))}
          <select id="dossier-model" value={modelId} onChange={(e) => { setModelId(e.target.value); setMode(modeOfModel(models.find((m) => m.id === e.target.value))); }}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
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
      <p className="inv-muted">{t('projectsSpace.dossier.modeTools', { tools: toolsFor(model?.id, frame.modes?.[mode]).map((k) => t(`projectsSpace.dossier.tools.${k}`)).join(', ') })}</p>
      <fieldset className="project-model" id="dossier-start-composition">
        <legend>{t('projectsSpace.dossier.composition.title')}</legend>
        <label>
          {fieldLabel(t('projectsSpace.dossier.composition.add'))}
          <select id="dossier-start-combine" value={extra} onChange={(e) => setExtra(e.target.value)}>
            <option value="">{t('projectsSpace.dossier.startCompose.noCombined')}</option>
            {models.filter((m) => m.id !== modelId).map((m) => (
              <option key={m.id} value={m.id}>{m.title}</option>
            ))}
          </select>
        </label>
        <div className="dossier-extensions" role="group" aria-label={t('projectsSpace.dossier.composition.extensions')}>
          {PROJECT_EXTENSIONS.map((key) => {
            const check = preview?.extensions.find((e) => e.key === key);
            return (
              <label key={key} className="pilot-inline">
                <input type="checkbox" id={`dossier-start-ext-${key}`} checked={extensions.includes(key)} onChange={(e) => setExtensions((list) => (e.target.checked ? [...list, key] : list.filter((k) => k !== key)))} />
                {t(`projectsSpace.dossier.extensions.${key}`)}
                {check && !check.compatible && <span className="business-document-warning"> · {t(`projectsSpace.dossier.startCompose.refused.${check.motif}`)}</span>}
              </label>
            );
          })}
        </div>
        {preview && (
          <div id="dossier-start-preview" data-compatible={preview.compatible}>
            <h4 className="pilot-subtitle">{t('projectsSpace.dossier.startCompose.preview')}</h4>
            <p>{t('projectsSpace.dossier.startCompose.models', { models: preview.modeles.join(' + ') })}</p>
            {preview.modeleEnDouble && <p className="business-document-warning">{t('projectsSpace.dossier.startCompose.twice')}</p>}
            <p className="inv-muted">{preview.regimeConnu ? t('projectsSpace.dossier.startCompose.obligations', { count: preview.obligations.length }) : t('business.work.proposalsNoRegime')}</p>
            {preview.obligations.length > 0 && (
              <ul className="trade-pieces">
                {preview.obligations.map((o) => (
                  <li key={`${o.ruleKey}-${o.period}-${o.trigger}`}>{o.label} · {o.period}</li>
                ))}
              </ul>
            )}
            {preview.confirmationRequise && preview.compatible && (
              <label className="pilot-inline">
                <input type="checkbox" id="dossier-start-confirm" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> {t('projectsSpace.dossier.startCompose.confirm')}
              </label>
            )}
          </div>
        )}
      </fieldset>
      <Button type="button" disabled={Boolean(blocked)} onClick={() => run(() => save(project, build()), 'projectsSpace.dossier.started')}>
        {t('projectsSpace.dossier.start')}
      </Button>
    </section>
  );
}

/**
 * test.txt B7 / GP-T10: the worksheets of the project (cadrage, SWOT, SMART, planning, KPI), its milestones, costs and
 * journal, in one CSV — after the project is closed too.
 */
export function ProjectExportButton({ project }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <Button type="button" variant="ghost" id="project-export" onClick={async () => setFailed(!(await downloadCsv(`/fin/entreprise/projets/${project.id}/export`, `fincludia-dossier-${(project.code || project.name).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}.csv`)))}>
        <Download size={16} aria-hidden="true" /> {t('projectsSpace.export')}
      </Button>
      {failed && <span className="form-error">{t('projectsSpace.exportFailed')}</span>}
    </>
  );
}

function DossierEditor({ project, frame, models, canWrite, run, publicKey }) {
  const { t } = useTranslation();
  const [d, setD] = useState(() => structuredClone(project.dossier));
  const [tab, setTab] = useState(d.tools[0] ?? null);
  const model = models.find((m) => m.id === d.model);
  const dirty = canonical(d) !== canonical(project.dossier);
  // test.txt B2: a step set aside says why before the file is saved.
  const missingReason = (d.etapes ?? []).some((s) => s.status === 'sans_objet' && !(s.reason ?? '').trim());
  const set = (key, value) => setD((p) => ({ ...p, [key]: typeof value === 'function' ? value(p[key]) : value }));
  const active = d.tools.includes(tab) ? tab : (d.tools[0] ?? null);

  return (
    <div className="dossier">
      <div className="dossier-head">
        <p>
          <strong>{model ? model.title : d.model}</strong> · {t(`projectsSpace.dossier.modes.${d.mode}`)}
        </p>
        <ProjectExportButton project={project} />
        {canWrite && (
          <Button type="button" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty || missingReason} onClick={() => run(() => save(project, d), 'projectsSpace.dossier.saved')}>
            {t('projectsSpace.dossier.save')}
          </Button>
        )}
      </div>
      {dirty && <p className="business-document-warning" role="status">{t('projectsSpace.dossier.unsaved')}</p>}
      {missingReason && <p className="business-document-warning">{t('projectsSpace.dossier.steps.reasonMissing')}</p>}
      {canWrite && models.some((m) => m.id !== d.model) && <ChangeModel d={d} models={models} onChange={(next) => setD((p) => switchModel(p, next))} />}
      <Composition d={d} models={models} canWrite={canWrite} setD={setD} />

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
          <MoreTools d={d} set={set} canWrite={canWrite} onAdded={setTab} />
          <div role="tabpanel" aria-labelledby={`dossier-tab-${active}`} className="dossier-panel">
            {active === 'swot' && <Swot d={d} set={set} canWrite={canWrite} projectId={project.id} />}
            {active === 'smart' && <Smart d={d} set={set} canWrite={canWrite} />}
            {active === 'bmc' && <Bmc d={d} set={set} canWrite={canWrite} publicKey={publicKey} />}
            {active === 'chronogramme' && <Chrono d={d} set={set} canWrite={canWrite} />}
            {active === 'etapes' && <Steps d={d} set={set} canWrite={canWrite} models={models} publicKey={publicKey} />}
            {active === 'checklist' && <Checklist d={d} set={set} canWrite={canWrite} />}
            {active === 'indicateurs' && <Indicators d={d} set={set} canWrite={canWrite} model={model} />}
            {active === 'previsionnel' && <Forecast d={d} set={set} canWrite={canWrite} currency={project.currency} real={project.tresorerieReelle} />}
            {/* GP-F08 (2026-12-24): tasks, documents, decisions and closing open in the file, with the same screens as the space. */}
            {active === 'taches' && <ProjectWork key={`taches-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} part="taches" />}
            {active === 'documents' && <ProjectWork key={`documents-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} part="documents" />}
            {active === 'decisions' && (
              <>
                <ProjectReviews key={`reviews-${project.id}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
                <ProjectChanges key={`changes-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
              </>
            )}
            {active === 'cloture' && (
              <>
                <ProjectLifecycle key={`cycle-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} />
                <ProjectFollowOn key={`suite-${project.id}-${project.version}`} base={`/fin/entreprise/projets/${project.id}`} run={run} />
              </>
            )}
            {SPACE_TOOLS[active] && (
              <p>
                {t(`projectsSpace.dossier.spaceTool.${active}`)}{' '}
                <SpaceLink to={`/projets/${SPACE_TOOLS[active]}?projet=${project.id}`}>{t('projectsSpace.dossier.open', { tool: t(`projectsSpace.dossier.tools.${active}`) })}</SpaceLink>
              </p>
            )}
          </div>
        </>
      )}
      {model && <ModelReminder model={model} />}
    </div>
  );
}

/**
 * test.txt B4 (part 03): the models combined with the main one (GP-T02 / GP-T15) and the extensions. Combining adds
 * what the model proposes once; the obligations and the costs stay the organisation's and the project's.
 */
function Composition({ d, models, canWrite, setD }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  const combined = d.models ?? [];
  const chosen = d.extensions ?? [];
  const next = models.find((m) => m.id === target);
  const titleOf = (id) => models.find((m) => m.id === id)?.title ?? id;
  return (
    <details className="dossier-composition" open={combined.length > 0 || chosen.length > 0 ? true : undefined}>
      <summary>{t('projectsSpace.dossier.composition.title')}</summary>
      <p className="inv-muted">{t('projectsSpace.dossier.composition.hint')}</p>
      <h4 className="pilot-subtitle">{t('projectsSpace.dossier.composition.models')}</h4>
      {combined.length === 0 ? (
        <p className="inv-muted">{t('projectsSpace.dossier.composition.none')}</p>
      ) : (
        <ul className="dossier-rows" id="dossier-combined">
          {combined.map((id) => (
            <li key={id} data-model={id}>
              <span>
                {id} · {titleOf(id)}
              </span>
              {canWrite && (
                <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.composition.remove', { model: id })} onClick={() => setD((p) => uncombineModel(p, id))}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {canWrite && combined.length < 2 && (
        <div className="business-form-row">
          <label>
            {fieldLabel(t('projectsSpace.dossier.composition.add'))}
            <select id="dossier-combine" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">{t('projectsSpace.dossier.chooseModel')}</option>
              {models
                .filter((m) => m.id !== d.model && !combined.includes(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
            </select>
          </label>
          <Button
            type="button"
            variant="secondary"
            disabled={!next}
            onClick={() => {
              // TR05: the click is the explicit confirmation the server asks for a secondary model.
              setD((p) => ({ ...combineModel(p, next), confirmModels: true }));
              setTarget('');
            }}
          >
            {t('projectsSpace.dossier.composition.combine')}
          </Button>
        </div>
      )}
      <h4 className="pilot-subtitle">{t('projectsSpace.dossier.composition.extensions')}</h4>
      <div className="dossier-extensions" role="group" aria-label={t('projectsSpace.dossier.composition.extensions')}>
        {PROJECT_EXTENSIONS.map((key) => (
          <label key={key} className="pilot-inline">
            <input type="checkbox" id={`dossier-ext-${key}`} checked={chosen.includes(key)} disabled={!canWrite} onChange={(e) => setD((p) => toggleExtension(p, key, e.target.checked))} />
            {t(`projectsSpace.dossier.extensions.${key}`)}
          </label>
        ))}
      </div>
      <p className="inv-muted">{t('projectsSpace.dossier.composition.shared')}</p>
    </details>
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
                  {m.title}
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

/**
 * The tools not kept yet, within sight of the tabs and one click from being added: the SWOT, the Business Model
 * Canvas, the milestones, the risks or the dashboard are not lost because the mode did not propose them (the client
 * could not find them, 2026-12-24).
 */
function MoreTools({ d, set, canWrite, onAdded }) {
  const { t } = useTranslation();
  const others = PROJECT_TOOLS.filter((k) => !d.tools.includes(k));
  if (!canWrite || others.length === 0) return null;
  return (
    <div className="dossier-tool-add" role="group" aria-label={t('projectsSpace.dossier.moreTools')}>
      <span className="inv-muted">{t('projectsSpace.dossier.moreTools')}</span>
      {others.map((key) => (
        <Button
          key={key}
          type="button"
          variant="ghost"
          onClick={() => {
            set('tools', (list) => [...list, key]);
            onAdded(key);
          }}
        >
          <Plus size={14} aria-hidden="true" /> {t(`projectsSpace.dossier.tools.${key}`)}
        </Button>
      ))}
    </div>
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
        <select id="dossier-mode-edit" value={d.mode} disabled={!canWrite} onChange={(e) => { set('mode', e.target.value); set('tools', toolsFor(d.model, frame.modes?.[e.target.value] ?? [])); }}>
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

function Swot({ d, set, canWrite, projectId }) {
  const { t } = useTranslation();
  const update = (id, patch) => set('swot', (list) => list.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const ranked = useMemo(() => [...d.swot].sort((a, b) => b.impact * b.urgency - a.impact * a.urgency).slice(0, 3), [d.swot]);
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.swotIntro')}</p>
      <div className="swot-grid">
        {['S', 'W', 'O', 'T'].map((cat) => (
          <section key={cat} className={`swot-cell swot-${cat}`} aria-labelledby={`swot-${cat}`}>
            <h4 id={`swot-${cat}`}>{t(`projectsSpace.dossier.swot.${cat}`)} <span className="inv-muted">· {t(`projectsSpace.dossier.swotScope.${cat === 'S' || cat === 'W' ? 'interne' : 'externe'}`)}</span></h4>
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
                      {/* SOC-F014: the confidence is explicit; a confirmed factor carries its proof. */}
                      <label>
                        {t('projectsSpace.dossier.confidence')}
                        <select value={f.confidence ?? ''} disabled={!canWrite} onChange={(e) => update(f.id, { confidence: e.target.value || undefined })}>
                          <option value="">{t('projectsSpace.dossier.confidenceUnknown')}</option>
                          {['low', 'medium', 'high'].map((c) => <option key={c} value={c}>{t(`projectsSpace.dossier.confidenceLevel.${c}`)}</option>)}
                        </select>
                      </label>
                      <input aria-label={t('projectsSpace.dossier.factorProof')} placeholder={t('projectsSpace.dossier.factorProof')} value={f.proof ?? ''} disabled={!canWrite} maxLength={300} onChange={(e) => update(f.id, { proof: e.target.value || null })} />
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
            <select aria-label={t('projectsSpace.dossier.strategyKind')} value={s.kind} disabled={!canWrite} onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, kind: e.target.value, factorIds: (x.factorIds ?? []).filter((id) => e.target.value.includes(d.swot.find((f) => f.id === id)?.category ?? '-')) } : x)))}>
              {['SO', 'WO', 'ST', 'WT'].map((k) => <option key={k} value={k}>{t(`projectsSpace.dossier.tows.${k}`)}</option>)}
            </select>
            <input aria-label={t('projectsSpace.dossier.strategy')} value={s.label} disabled={!canWrite} maxLength={300} onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, label: e.target.value } : x)))} />
            {/* 22/12 (DATA-25): the factors the strategy crosses (those of its kind), its decision and the reason. */}
            <select aria-label={t('projectsSpace.dossier.towsDecisionLabel')} value={s.decision ?? 'a_decider'} disabled={!canWrite} onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, decision: e.target.value } : x)))}>
              {['a_decider', 'retenue', 'ecartee'].map((k) => <option key={k} value={k}>{t(`projectsSpace.dossier.towsDecision.${k}`)}</option>)}
            </select>
            {(s.decision === 'retenue' || s.decision === 'ecartee') && (
              <input aria-label={t('projectsSpace.dossier.towsReason')} placeholder={t('projectsSpace.dossier.towsReason')} value={s.reason ?? ''} disabled={!canWrite} maxLength={300} required onChange={(e) => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, reason: e.target.value } : x)))} />
            )}
            {d.swot.some((f) => s.kind.includes(f.category)) && (
              <fieldset className="dossier-tows-factors">
                <legend>{t('projectsSpace.dossier.towsFactors')}</legend>
                {d.swot.filter((f) => s.kind.includes(f.category)).map((f) => {
                  const on = (s.factorIds ?? []).includes(f.id);
                  return (
                    <label key={f.id} className="pilot-check">
                      <input type="checkbox" checked={on} disabled={!canWrite || (!on && (s.factorIds ?? []).length >= 10)} onChange={() => set('strategies', (list) => list.map((x) => (x.id === s.id ? { ...x, factorIds: on ? (x.factorIds ?? []).filter((id) => id !== f.id) : [...(x.factorIds ?? []), f.id] } : x)))} />
                      {f.category} · {f.label}
                    </label>
                  );
                })}
              </fieldset>
            )}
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
      <SwotVersions projectId={projectId} />
    </>
  );
}

/**
 * GP-T11 « facteur modifié : version précédente consultable, liens stratégie/objectif préservés » (test.txt B6): each
 * save that changed the SWOT keeps the analysis as it was, in the project's journal; read only when opened.
 */
function SwotVersions({ projectId }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const versions = useApi(open ? `/fin/entreprise/projets/${projectId}/dossier/swot-versions` : null);
  const list = versions.data?.versions ?? [];
  return (
    <details className="swot-versions" id="swot-versions" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t('projectsSpace.dossier.swotVersions.title')}</summary>
      {open && versions.status === 'loading' && <LoadingState />}
      {open && versions.status === 'ready' && list.length === 0 && <p className="inv-muted">{t('projectsSpace.dossier.swotVersions.none')}</p>}
      <ol className="dossier-rows">
        {list.map((v, index) => (
          <li key={`${v.remplaceLe}-${index}`} className="swot-version">
            <p className="inv-muted">{t('projectsSpace.dossier.swotVersions.replaced', { date: formatDate(i18n.language, v.remplaceLe), by: v.par ?? '—' })}</p>
            <ul>
              {v.swot.map((f) => (
                <li key={f.id}>
                  <strong>{t(`projectsSpace.dossier.swot.${f.category}`)}</strong> · {f.label} ({f.impact * f.urgency})
                </li>
              ))}
              {v.strategies.map((s) => (
                <li key={s.id}>
                  <strong>{t(`projectsSpace.dossier.tows.${s.kind}`)}</strong> · {s.label}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Smart({ d, set, canWrite }) {
  // DATA-29 (2026-12-23): the owner of an objective may be a member of the organisation; the name stays for an outside person.
  const memberList = useApi('/fin/entreprise/membres');
  const members = (memberList.data?.membres ?? []).filter((m) => m.status === 'active' && m.userId);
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
            {(o.dueRelative || o.expectedProof) && (
              <p className="inv-muted smart-library">
                {o.dueRelative && t('projectsSpace.dossier.smartRelative', { due: o.dueRelative })}
                {o.dueRelative && o.expectedProof && ' · '}
                {o.expectedProof && t('projectsSpace.dossier.smartExpectedProof', { proof: o.expectedProof })}
              </p>
            )}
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
                  {['>=', '<=', '=', '>', '<', 'between'].map((op) => <option key={op} value={op}>{op === '>=' ? '≥' : op === '<=' ? '≤' : op === 'between' ? t('projectsSpace.dossier.smartInterval') : op}</option>)}
                </select>
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.target'))}
                <input inputMode="decimal" className="smart-target" value={o.target ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { target: numberOrNull(e.target.value) })} />
              </label>
              {o.operator === 'between' && (
                <label>
                  {fieldLabel(t('projectsSpace.dossier.smartFields.targetMax'))}
                  <input inputMode="decimal" className="smart-target-max" value={o.targetMax ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { targetMax: numberOrNull(e.target.value) })} />
                </label>
              )}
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
                <input value={o.owner ?? ''} disabled={!canWrite} maxLength={120} onChange={(e) => update(o.id, { owner: nullable(e.target.value), ownerId: null })} />
              </label>
              {members.length > 0 && (
                <label>
                  {fieldLabel(t('projectsSpace.dossier.smartFields.ownerMember'))}
                  <select value={o.ownerId ?? ''} disabled={!canWrite} onChange={(e) => { const m = members.find((x) => x.userId === e.target.value); update(o.id, { ownerId: e.target.value || null, ...(m ? { owner: (m.name ?? m.email).slice(0, 120) } : {}) }); }}>
                    <option value="">—</option>
                    {members.map((m) => <option key={m.userId} value={m.userId}>{m.name ?? m.email}</option>)}
                  </select>
                </label>
              )}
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
            <div className="business-form-row">
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.baseDate'))}
                <DateInput value={o.baseDate ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { baseDate: e.target.value || null })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.measuredAt'))}
                <DateInput value={o.measuredAt ?? ''} disabled={!canWrite} onChange={(e) => update(o.id, { measuredAt: e.target.value || null })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.measureSource'))}
                <input value={o.measureSource ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(o.id, { measureSource: nullable(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.proofRef'))}
                <input value={o.proofRef ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(o.id, { proofRef: nullable(e.target.value) })} />
              </label>
            </div>
            {(o.history ?? []).length > 0 && (
              <p className="inv-muted" data-smart-history={o.id}>
                {t('projectsSpace.dossier.smartHistory', { list: o.history.map((h) => `${h.period} : ${h.value}${o.unit ? ` ${o.unit}` : ''}`).join(' ; ') })}
              </p>
            )}
            <div className="business-form-row">
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.resources'))}
                <input value={o.resources ?? ''} disabled={!canWrite} maxLength={300} onChange={(e) => update(o.id, { resources: nullable(e.target.value) })} />
              </label>
              <label>
                {fieldLabel(t('projectsSpace.dossier.smartFields.relevance'))}
                <input value={o.relevance ?? ''} disabled={!canWrite} maxLength={300} onChange={(e) => update(o.id, { relevance: nullable(e.target.value) })} />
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

// test.txt B3 (2026-12-16): one canvas. A startup's value proposition (Validation, ECR-0057: segment, problem, benefit)
// is the « segments » and « proposition de valeur » blocks of this canvas: shown here and taken up in one click,
// never kept a second time.
const VALIDATION_PUBLICS = ['PUB-03', 'PUB-04'];

function Bmc({ d, set, canWrite, publicKey }) {
  const { t } = useTranslation();
  const proposition = useApi(VALIDATION_PUBLICS.includes(publicKey) ? '/fin/entreprise/proposition-valeur' : null);
  const current = proposition.data?.actuelle ?? null;
  const light = d.mode === 'essentiel';
  const takeUp = () =>
    set('bmc', (b) => ({
      ...b,
      segments: current.segment,
      valeur: [current.probleme && `${t('startupModel.proposition.probleme')} : ${current.probleme}`, current.benefice && `${t('startupModel.proposition.benefice')} : ${current.benefice}`].filter(Boolean).join('\n'),
    }));
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.bmcIntro')}</p>
      {/* MOD05 (2026-12-24): a short operation (essential mode) keeps a light sheet — the four blocks that matter; the others keep their content. */}
      {light && <p className="inv-muted">{t('projectsSpace.dossier.bmcLight')}</p>}
      {current && (
        <aside className="schema-links bmc-proposition" aria-labelledby="bmc-proposition-title">
          <h4 id="bmc-proposition-title" className="pilot-subtitle">
            {t('projectsSpace.dossier.bmcProposition', { version: current.version })}
          </h4>
          <p>
            <strong>{t('startupModel.proposition.segment')}</strong> : {current.segment}
            <br />
            <strong>{t('startupModel.proposition.probleme')}</strong> : {current.probleme}
            <br />
            <strong>{t('startupModel.proposition.benefice')}</strong> : {current.benefice}
          </p>
          {canWrite && (
            <Button type="button" variant="secondary" onClick={takeUp}>
              {t('projectsSpace.dossier.bmcTakeUp')}
            </Button>
          )}
        </aside>
      )}
      <div className="bmc-grid">
        {BMC_BLOCKS.filter((key) => !light || BMC_LIGHT_BLOCKS.includes(key)).map((key) => (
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
  const update = (id, patch) => set('chrono', (ch) => ({ ...ch, items: ch.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const prefix = t(`projectsSpace.dossier.unitShort.${c.unit}`);
  const date = (period) => periodDate(c.startAt, c.unit, period);
  const windowMax = CHRONO_WINDOW_MAX[c.unit] ?? 104;
  const schedule = useMemo(() => chronoSchedule(c.items), [c.items]);
  const periods = Math.max(6, ...[...schedule.values()].map((s) => s.end));
  const toggleAfter = (item, id, on) => {
    const types = { ...(item.linkTypes ?? {}) };
    if (!on) delete types[id];
    update(item.id, { after: on ? [...(item.after ?? []), id] : (item.after ?? []).filter((x) => x !== id), linkTypes: types });
  };
  // DATA-21: the kind of a link; end-to-start is the default and is not stored.
  const setLinkType = (item, id, kind) => {
    const types = { ...(item.linkTypes ?? {}) };
    if (kind === 'fd') delete types[id];
    else types[id] = kind;
    update(item.id, { linkTypes: types });
  };
  return (
    <>
      <p className="inv-muted">{t('projectsSpace.dossier.chronoIntro')}</p>
      <p className="inv-muted">{t('projectsSpace.dossier.dependencies.intro')}</p>
      <div className="business-form-row">
        <label>
          {fieldLabel(t('projectsSpace.dossier.startAt'))}
          <DateInput id="chrono-start" value={c.startAt ?? ''} disabled={!canWrite} onChange={(e) => set('chrono', (ch) => ({ ...ch, startAt: e.target.value || null }))} />
        </label>
        <label>
          {fieldLabel(t('projectsSpace.dossier.unit'))}
          <select value={c.unit} disabled={!canWrite} onChange={(e) => set('chrono', (ch) => ({ ...ch, unit: e.target.value }))}>
            {CHRONO_UNITS.map((u) => <option key={u} value={u}>{t(`projectsSpace.dossier.units.${u}`)}</option>)}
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
            {c.items.map((item) => {
              const planned = schedule.get(item.id) ?? { start: item.from, end: item.to, shift: 0 };
              const others = c.items.filter((x) => x.id !== item.id);
              return (
              <tr key={item.id} data-id={item.id} className={`chrono-${item.status}`}>
                <th scope="row">
                  <input aria-label={t('projectsSpace.dossier.activity')} value={item.label} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { label: e.target.value })} />
                  {item.prereq && <span className="inv-muted chrono-prereq">{t('projectsSpace.dossier.prereq', { prereq: item.prereq })}</span>}
                  {others.length > 0 && (
                    <details className="chrono-after">
                      <summary>{t('projectsSpace.dossier.dependencies.after', { count: (item.after ?? []).length })}</summary>
                      <ul>
                        {others.map((other) => {
                          const checked = (item.after ?? []).includes(other.id);
                          const loop = !checked && wouldCycle(c.items, item.id, other.id);
                          return (
                            <li key={other.id}>
                              <label className="pilot-check" title={loop ? t('projectsSpace.dossier.dependencies.cycle') : undefined}>
                                <input type="checkbox" data-after={other.id} checked={checked} disabled={!canWrite || loop || (!checked && (item.after ?? []).length >= 10)} onChange={(e) => toggleAfter(item, other.id, e.target.checked)} /> {other.label}
                                {loop && <span className="inv-muted"> · {t('projectsSpace.dossier.dependencies.cycle')}</span>}
                              </label>
                              {checked && (
                                <select aria-label={t('projectsSpace.dossier.dependencies.kind')} data-link-type={other.id} value={item.linkTypes?.[other.id] ?? 'fd'} disabled={!canWrite} onChange={(e) => setLinkType(item, other.id, e.target.value)}>
                                  {['fd', 'dd', 'ff'].map((x) => <option key={x} value={x}>{t(`projectsSpace.dossier.dependencies.kinds.${x}`)}</option>)}
                                </select>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  )}
                  {planned.shift > 0 && (
                    <span className="business-document-warning chrono-shift" role="status">
                      {t('projectsSpace.dossier.dependencies.shift', { start: `${prefix}${planned.start}`, end: `${prefix}${planned.end}`, from: `${prefix}${item.from}`, to: `${prefix}${item.to}` })}
                      {c.startAt && ` (${formatDate(i18n.language, date(planned.start))})`}
                    </span>
                  )}
                </th>
                <td className="chrono-window">
                  <input aria-label={t('projectsSpace.dossier.from')} type="number" min={1} max={windowMax} value={item.from} disabled={!canWrite} onChange={(e) => update(item.id, { from: Math.max(1, Number(e.target.value) || 1), to: Math.max(item.to, Number(e.target.value) || 1) })} />
                  –
                  <input aria-label={t('projectsSpace.dossier.to')} type="number" min={item.from} max={windowMax} value={item.to} disabled={!canWrite} onChange={(e) => update(item.id, { to: Math.max(item.from, Number(e.target.value) || item.from) })} />
                  {c.startAt && <span className="inv-muted chrono-dates">{formatDate(i18n.language, date(item.from))}</span>}
                </td>
                {Array.from({ length: periods }, (_, i) => {
                  const inPlan = i + 1 >= item.from && i + 1 <= item.to;
                  const inShift = planned.shift > 0 && i + 1 >= planned.start && i + 1 <= planned.end;
                  return <td key={i} className={inShift ? 'chrono-shifted' : inPlan ? 'chrono-on' : 'chrono-off'} aria-hidden="true" />;
                })}
                <td>
                  <input aria-label={t('projectsSpace.dossier.ownerProof')} value={item.owner ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { owner: nullable(e.target.value) })} />
                </td>
                <td>
                  <select aria-label={t('business.trade.status')} value={item.status} disabled={!canWrite} onChange={(e) => update(item.id, { status: e.target.value })}>
                    {CHRONO_STATUSES.map((s) => <option key={s} value={s}>{t(`projectsSpace.dossier.chronoStatuses.${s}`)}</option>)}
                  </select>
                  {canWrite && (
                    <button type="button" className="icon-button" aria-label={t('projectsSpace.dossier.remove')} onClick={() => set('chrono', (ch) => ({ ...ch, items: ch.items.filter((x) => x.id !== item.id).map((x) => ({ ...x, after: (x.after ?? []).filter((id) => id !== item.id) })) }))}>
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  )}
                </td>
              </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!c.startAt && <p className="inv-muted">{t('projectsSpace.dossier.noStart')}</p>}
      {canWrite && c.items.length < 60 && (
        <Button type="button" variant="ghost" onClick={() => set('chrono', (ch) => ({ ...ch, items: [...ch.items, { id: newId('A'), label: t('projectsSpace.dossier.newActivity'), from: 1, to: 1, prereq: null, owner: null, status: 'a_faire', after: [] }] }))}>
          <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.addActivity')}
        </Button>
      )}
      <ChronoDates c={c} set={set} canWrite={canWrite} />
    </>
  );
}

// test.txt V2-H (2026-12-23): the working calendar, the revised window, the actual dates with their proof, and an
// official due date with its source. After the approval the reference windows are frozen: a later date goes here.
const WEEK = [0, 1, 2, 3, 4, 5, 6];
function ChronoDates({ c, set, canWrite }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`projectsSpace.dossier.planning.${key}`, options);
  const update = (id, patch) => set('chrono', (ch) => ({ ...ch, items: ch.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const days = c.calendar?.workDays ?? [0, 1, 2, 3, 4];
  const setCalendar = (patch) => set('chrono', (ch) => ({ ...ch, calendar: { workDays: ch.calendar?.workDays ?? [0, 1, 2, 3, 4], holidays: ch.calendar?.holidays ?? [], ...patch } }));
  const toggleDay = (day, on) => {
    const next = on ? [...days, day].sort() : days.filter((x) => x !== day);
    if (next.length > 0) setCalendar({ workDays: next });
  };
  const int = (value) => (value === '' ? null : Math.max(1, Math.min(CHRONO_WINDOW_MAX[c.unit] ?? 104, Math.round(Number(value)))));
  return (
    <details className="chrono-dates" id="chrono-dates">
      <summary>{k('title')}</summary>
      <p className="inv-muted">{k('intro')}</p>
      <label>
        {fieldLabel(k('revisedStartAt'))}
        <DateInput id="chrono-revised-start" value={c.revisedStartAt ?? ''} disabled={!canWrite} onChange={(e) => set('chrono', (ch) => ({ ...ch, revisedStartAt: e.target.value || null }))} />
      </label>
      <fieldset>
        <legend>{k('workDays')}</legend>
        {WEEK.map((day) => (
          <label key={day} className="pilot-check">
            <input type="checkbox" data-day={day} checked={days.includes(day)} disabled={!canWrite} onChange={(e) => toggleDay(day, e.target.checked)} /> {k(`day.${day}`)}
          </label>
        ))}
      </fieldset>
      <label>
        {fieldLabel(k('holidays'))}
        <input value={(c.calendar?.holidays ?? []).join(', ')} disabled={!canWrite} placeholder="2027-01-12, 2027-03-08" onChange={(e) => setCalendar({ holidays: e.target.value.split(/[,;\s]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 60) })} />
      </label>
      {c.items.map((item) => (
        <fieldset key={item.id} data-id={item.id}>
          <legend>{item.label}</legend>
          <div className="business-form-row">
            <label>
              {fieldLabel(k('revisedFrom'))}
              <input type="number" min="1" max={CHRONO_WINDOW_MAX[c.unit] ?? 104} value={item.revisedFrom ?? ''} disabled={!canWrite} onChange={(e) => update(item.id, { revisedFrom: int(e.target.value) })} />
            </label>
            <label>
              {fieldLabel(k('revisedTo'))}
              <input type="number" min="1" max={CHRONO_WINDOW_MAX[c.unit] ?? 104} value={item.revisedTo ?? ''} disabled={!canWrite} onChange={(e) => update(item.id, { revisedTo: int(e.target.value) })} />
            </label>
            <label>
              {fieldLabel(k('actualStart'))}
              <DateInput value={item.actualStart ?? ''} disabled={!canWrite} onChange={(e) => update(item.id, { actualStart: e.target.value || null })} />
            </label>
            <label>
              {fieldLabel(k('actualEnd'))}
              <DateInput value={item.actualEnd ?? ''} disabled={!canWrite} onChange={(e) => update(item.id, { actualEnd: e.target.value || null })} />
            </label>
            <label>
              {fieldLabel(k('proofRef'))}
              <input value={item.proofRef ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { proofRef: nullable(e.target.value) })} />
            </label>
          </div>
          {item.expectedProof && (
            <p className={item.status === 'fait' && !item.proofRef ? 'business-error' : 'inv-muted'} data-expected-proof={item.id}>
              {k('expectedProof', { proof: item.expectedProof })}
            </p>
          )}
          <div className="business-form-row">
            <label>
              {fieldLabel(k('officialDue'))}
              <DateInput value={item.officialDue ?? ''} disabled={!canWrite} onChange={(e) => update(item.id, { officialDue: e.target.value || null })} />
            </label>
            <label>
              {fieldLabel(k('officialSource'))}
              <input value={item.officialSource ?? ''} disabled={!canWrite} maxLength={200} onChange={(e) => update(item.id, { officialSource: nullable(e.target.value) })} />
            </label>
          </div>
        </fieldset>
      ))}
    </details>
  );
}

/**
 * test.txt B2: the model's steps, each with the compartment of the organisation that carries it out, and the
 * organisation's regulatory obligations, referenced and never recreated (GP-T05, GP-T13).
 */
function Steps({ d, set, canWrite, models, publicKey }) {
  const model = models.find((m) => m.id === d.model);
  const { t } = useTranslation();
  const steps = d.etapes ?? [];
  const home = publicKey ? spaceByKey(spaceOfPublicKey(publicKey)).home : null;
  const tabs = new Set(publicKey ? tabGroupsOf(publicKey).flatMap((group) => group.tabs) : []);
  // A step opens the compartment of the model or the extension it comes from (test.txt B2 / B4).
  const origin = (step) => models.find((m) => m.id === (step.source ?? d.model)) ?? null;
  const tabOf = (step) => {
    const ext = step.source?.startsWith('ext:') ? EXTENSION_STEPS[step.source.slice(4)] : null;
    const from = origin(step);
    const index = from ? (from.steps ?? []).findIndex((s) => s[0] === step.label) : -1;
    const tab = ext ? ext.tab : index >= 0 ? STEP_TABS[from.id]?.[index] : null;
    return tab && tabs.has(tab) ? tab : null;
  };
  const change = (id, patch) => set('etapes', (list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const done = steps.filter((s) => s.status === 'fait').length;
  const counted = steps.filter((s) => s.status !== 'sans_objet').length;
  const fromModel = () => set('etapes', (model?.steps ?? []).map((s, i) => ({ id: `E${i + 1}`, label: s[0].slice(0, 200), proof: s[2] ? s[2].slice(0, 300) : null, status: 'a_faire', reason: null })));
  return (
    <>
      <p className="inv-muted" id="dossier-steps-progress">{t('projectsSpace.dossier.steps.progress', { done, total: counted })}</p>
      {steps.length === 0 && canWrite && model?.steps?.length > 0 && (
        <Button type="button" variant="secondary" onClick={fromModel}>
          {t('projectsSpace.dossier.steps.fromModel', { model: model.id })}
        </Button>
      )}
      <ol className="dossier-steps">
        {steps.map((step) => {
          const tab = tabOf(step);
          const actions = (origin(step)?.steps ?? []).find((s) => s[0] === step.label)?.[1];
          const tag = step.source && step.source !== d.model ? (step.source.startsWith('ext:') ? t(`projectsSpace.dossier.extensions.${step.source.slice(4)}`) : step.source) : null;
          return (
            <li key={step.id} className={`dossier-step dossier-step-${step.status}`} data-step={step.id}>
              <div className="dossier-step-head">
                <strong>{step.label}</strong>
                {tag && <span className="inv-badge">{tag}</span>}
                <label className="pilot-inline">
                  <span className="sr-only">{t('projectsSpace.dossier.steps.status', { step: step.label })}</span>
                  <select aria-label={t('projectsSpace.dossier.steps.status', { step: step.label })} value={step.status} disabled={!canWrite} onChange={(e) => change(step.id, { status: e.target.value, reason: e.target.value === 'sans_objet' ? (step.reason ?? '') : null })}>
                    {STEP_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {t(`projectsSpace.dossier.steps.statuses.${s}`)}
                      </option>
                    ))}
                  </select>
                </label>
                {tab && home && (
                  <SpaceLink className="dossier-step-open" to={`${home}/${TAB_SLUGS[tab]}`}>
                    {t('projectsSpace.dossier.steps.open', { tab: t(tabLabelKey(tab, publicKey)) })}
                  </SpaceLink>
                )}
              </div>
              {actions && (
                <p className="inv-muted" lang="fr">
                  {actions}
                </p>
              )}
              {step.proof && <p className="inv-muted">{t('projectsSpace.dossier.steps.proof', { proof: step.proof })}</p>}
              {step.status === 'sans_objet' && (
                <label>
                  {fieldLabel(t('projectsSpace.dossier.steps.reason'))}
                  <input value={step.reason ?? ''} maxLength={300} disabled={!canWrite} required onChange={(e) => change(step.id, { reason: e.target.value })} />
                </label>
              )}
            </li>
          );
        })}
      </ol>
      <section className="dossier-obligations" aria-labelledby="dossier-obligations-title">
        <h3 id="dossier-obligations-title" className="pilot-subtitle">
          {t('projectsSpace.dossier.steps.obligationsTitle')}
        </h3>
        <p>{t('projectsSpace.dossier.steps.obligationsRule')}</p>
        {home && tabs.has('accounting') && <SpaceLink to={`${home}/${TAB_SLUGS.accounting}`}>{t('projectsSpace.dossier.steps.obligationsOpen')}</SpaceLink>}
      </section>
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

const FORECAST_AMOUNTS = ['openingCash', 'minCash', 'price', 'quantity', 'variableCost', 'fixedCosts', 'capex', 'funding'];

/**
 * test.txt B5, part 07: the forecast of the project — 36 months (or the length of the operation) in three scenarios,
 * and the 13-week rolling cash. Hypotheses entered here, never the accounts: nothing is posted or paid.
 */
function Forecast({ d, set, canWrite, currency, real = null }) {
  const { t, i18n } = useTranslation();
  const f = d.forecast ?? null;
  const [shown, setShown] = useState('central');
  const results = useMemo(() => (f ? FORECAST_SCENARIOS.map((key) => forecastScenario(f, key)) : []), [f]);
  const plan = useMemo(() => (f ? financingPlan(f) : null), [f]);
  const weeks = useMemo(() => (f ? rollingCash(f) : []), [f]);
  const money = (v) => (v === null || v === undefined ? t('projectsSpace.dossier.forecast.notComputed') : formatAmount(i18n.language, Math.round(v * 100), currency));
  if (!f) {
    return (
      <>
        <p className="inv-muted">{t('projectsSpace.dossier.forecast.intro')}</p>
        {canWrite ? (
          <Button type="button" variant="secondary" id="forecast-start" onClick={() => set('forecast', structuredClone(DEFAULT_FORECAST))}>
            <Plus size={14} aria-hidden="true" /> {t('projectsSpace.dossier.forecast.start')}
          </Button>
        ) : (
          <p className="business-empty">{t('projectsSpace.dossier.forecast.none')}</p>
        )}
      </>
    );
  }
  const change = (key, value) => set('forecast', (p) => ({ ...p, [key]: value }));
  const num = (raw) => (raw === '' || Number.isNaN(Number(raw)) ? 0 : Number(raw));
  const factor = (scenario, key, raw) => set('forecast', (p) => ({ ...p, scenarios: { ...p.scenarios, [scenario]: { ...p.scenarios[scenario], [key]: num(raw) } } }));
  const current = results.find((r) => r.scenario === shown);
  return (
    <div className="dossier-forecast">
      <p className="inv-muted">{t('projectsSpace.dossier.forecast.intro')}</p>
      <fieldset className="business-fieldset" disabled={!canWrite}>
        <legend>{t('projectsSpace.dossier.forecast.hypotheses')}</legend>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('projectsSpace.dossier.forecast.fields.horizon'))}
            <input id="forecast-horizon" type="number" min={1} max={36} step={1} value={f.horizon} onChange={(e) => change('horizon', Math.min(36, Math.max(1, Math.round(num(e.target.value)) || 1)))} />
          </label>
          <label>
            {fieldLabel(t('projectsSpace.dossier.forecast.fields.startAt'))}
            <DateInput id="forecast-start-at" value={f.startAt ?? ''} onChange={(e) => change('startAt', e.target.value || null)} />
          </label>
          <label>
            {fieldLabel(t('projectsSpace.dossier.forecast.fields.growth'))}
            <input id="forecast-growth" type="number" min={-50} max={100} step={0.5} value={f.growth} onChange={(e) => change('growth', Math.min(100, Math.max(-50, num(e.target.value))))} />
          </label>
        </div>
        <div className="business-form-row">
          {FORECAST_AMOUNTS.map((key) => (
            <label key={key}>
              {fieldLabel(t(`projectsSpace.dossier.forecast.fields.${key}`))}
              <input id={`forecast-${key}`} type="number" min={0} step="any" value={f[key]} onChange={(e) => change(key, Math.max(0, num(e.target.value)))} />
            </label>
          ))}
          {['collectionDelay', 'paymentDelay'].map((key) => (
            <label key={key}>
              {fieldLabel(t(`projectsSpace.dossier.forecast.fields.${key}`))}
              <select id={`forecast-${key}`} value={f[key]} onChange={(e) => change(key, Number(e.target.value))}>
                {[0, 1, 2, 3].map((n) => (
                  <option key={n} value={n}>
                    {t('projectsSpace.dossier.forecast.months', { count: n })}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="business-form-row">
          {['prudent', 'favorable'].map((scenario) =>
            ['volume', 'cost'].map((key) => (
              <label key={`${scenario}-${key}`}>
                {fieldLabel(t(`projectsSpace.dossier.forecast.factor.${key}`, { scenario: t(`projectsSpace.dossier.forecast.scenarios.${scenario}`) }))}
                <input id={`forecast-${scenario}-${key}`} type="number" min={0.1} max={5} step={0.05} value={f.scenarios[scenario][key]} onChange={(e) => factor(scenario, key, e.target.value)} />
              </label>
            )),
          )}
        </div>
      </fieldset>

      <div className="business-table-wrap">
        <table className="doc-table" id="forecast-financing">
          <caption>{t('projectsSpace.dossier.forecast.financing.title')}</caption>
          <tbody>
            {[['need', plan.need], ['resources', plan.resources], plan.surplus > 0 ? ['surplus', plan.surplus] : ['gap', plan.gap]].map(([key, value]) => (
              <tr key={key} data-financing={key}>
                <th scope="row">{t(`projectsSpace.dossier.forecast.financing.${key}`)}</th>
                <td className={key === 'gap' && value > 0 ? 'is-negative' : undefined}>{money(value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="business-table-wrap">
        <table className="doc-table" id="forecast-summary">
          <caption>{t('projectsSpace.dossier.forecast.summary', { count: f.horizon })}</caption>
          <thead>
            <tr>
              <th scope="col">{t('projectsSpace.dossier.forecast.indicator')}</th>
              {results.map((r) => (
                <th key={r.scenario} scope="col">
                  {t(`projectsSpace.dossier.forecast.scenarios.${r.scenario}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              ['revenue', (r) => money(r.revenue)],
              ['result', (r) => money(r.result)],
              ['marginRate', (r) => (r.marginRate === null ? t('projectsSpace.dossier.forecast.notComputed') : formatRatio(i18n.language, r.marginRate))],
              ['breakEven', (r) => money(r.breakEven)],
              ['breakEvenUnits', (r) => (r.breakEvenUnits === null ? t('projectsSpace.dossier.forecast.notComputed') : formatNumber(i18n.language, r.breakEvenUnits, { digits: 0 }))],
              ['closingCash', (r) => money(r.closingCash)],
              ['lowest', (r) => (r.lowest ? t('projectsSpace.dossier.forecast.lowestAt', { cash: money(r.lowest.cash), month: r.lowest.month }) : '—')],
              ['firstAlert', (r) => (r.firstAlert ? t('projectsSpace.dossier.forecast.alertAt', { month: r.firstAlert }) : t('projectsSpace.dossier.forecast.noAlert'))],
              ['bfr', (r) => money(r.bfr)],
              ['runway', (r) => (r.runway === null ? t('projectsSpace.dossier.forecast.noBurn') : t('projectsSpace.dossier.forecast.runwayMonths', { count: Math.floor(r.runway), value: formatNumber(i18n.language, r.runway) }))],
            ].map(([key, show]) => (
              <tr key={key} data-forecast={key}>
                <th scope="row">{t(`projectsSpace.dossier.forecast.rows.${key}`)}</th>
                {results.map((r) => (
                  <td key={r.scenario} className={key === 'firstAlert' && r.firstAlert ? 'is-negative' : undefined}>
                    {show(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="inv-muted">{t('projectsSpace.dossier.forecast.convention')}</p>

      <details className="dossier-forecast-months">
        <summary>{t('projectsSpace.dossier.forecast.monthly')}</summary>
        <label>
          {fieldLabel(t('projectsSpace.dossier.forecast.scenario'))}
          <select id="forecast-scenario" value={shown} onChange={(e) => setShown(e.target.value)}>
            {FORECAST_SCENARIOS.map((key) => (
              <option key={key} value={key}>
                {t(`projectsSpace.dossier.forecast.scenarios.${key}`)}
              </option>
            ))}
          </select>
        </label>
        <div className="business-table-wrap">
          <table className="doc-table" id="forecast-months">
            <thead>
              <tr>
                {['month', 'revenue', 'variable', 'fixed', 'result', 'receipts', 'payments', 'cash'].map((key) => (
                  <th key={key} scope="col">
                    {t(`projectsSpace.dossier.forecast.cols.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {current.months.map((row) => (
                <tr key={row.month} className={row.alert ? 'is-alert' : undefined}>
                  <th scope="row">{f.startAt ? formatDate(i18n.language, periodDate(f.startAt, 'mois', row.month)) : t('projectsSpace.dossier.forecast.monthN', { n: row.month })}</th>
                  <td>{money(row.revenue)}</td>
                  <td>{money(row.variable)}</td>
                  <td>{money(row.fixed)}</td>
                  <td>{money(row.result)}</td>
                  <td>{money(row.receipts)}</td>
                  <td>{money(row.payments)}</td>
                  <td className={row.alert ? 'is-negative' : undefined}>{money(row.cash)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <h4 className="pilot-subtitle">{t('projectsSpace.dossier.forecast.weeksTitle')}</h4>
      <p className="inv-muted">{t('projectsSpace.dossier.forecast.weeksIntro')}</p>
      <div className="business-table-wrap">
        <table className="doc-table" id="forecast-weeks">
          <thead>
            <tr>
              {['week', 'from', 'receipts', 'payments', 'cash'].map((key) => (
                <th key={key} scope="col">
                  {t(`projectsSpace.dossier.forecast.cols.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.week} className={w.alert ? 'is-alert' : undefined}>
                <th scope="row">{t('projectsSpace.dossier.forecast.weekN', { n: w.week })}</th>
                <td>{formatDate(i18n.language, w.from)}</td>
                <td>{w.outside ? '—' : money(w.receipts)}</td>
                <td>{w.outside ? '—' : money(w.payments)}</td>
                <td className={w.alert ? 'is-negative' : undefined}>{money(w.cash)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RealWeeks real={real} money={(v) => formatAmount(i18n.language, v, currency)} lang={i18n.language} />
      {canWrite && (
        <Button type="button" variant="ghost" onClick={() => set('forecast', null)}>
          <Trash2 size={14} aria-hidden="true" /> {t('projectsSpace.dossier.forecast.clear')}
        </Button>
      )}
    </div>
  );
}

/** The model the file started from, as the client wrote it: steps, controls, risks, adaptation. */
function ModelReminder({ model }) {
  const { t } = useTranslation();
  return (
    <details className="dossier-model" lang="fr">
      <summary>{t('projectsSpace.dossier.modelReminder', { model: model.title })}</summary>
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

/** test.txt B5: the 13 weeks from the project's real invoices (its analytic key), beside the forecast. */
function RealWeeks({ real, money, lang }) {
  const { t } = useTranslation();
  if (!real) return <p className="inv-muted" id="forecast-real-none">{t('projectsSpace.dossier.forecast.realNone')}</p>;
  return (
    <>
      <h4 className="pilot-subtitle">{t('projectsSpace.dossier.forecast.realTitle')}</h4>
      <p className="inv-muted">{t('projectsSpace.dossier.forecast.realIntro', { count: real.factures, start: money(real.depart) })}</p>
      <div className="business-table-wrap">
        <table className="doc-table" id="forecast-real-weeks">
          <thead>
            <tr>
              {['week', 'from', 'receipts', 'payments', 'cash'].map((key) => (
                <th key={key} scope="col">
                  {t(`projectsSpace.dossier.forecast.cols.${key}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {real.semaines.map((w) => (
              <tr key={w.week}>
                <th scope="row">{t('projectsSpace.dossier.forecast.weekN', { n: w.week })}</th>
                <td>{formatDate(lang, w.from)}</td>
                <td>{money(w.receipts)}</td>
                <td>{money(w.payments)}</td>
                <td className={w.cash < 0 ? 'is-negative' : undefined}>{money(w.cash)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(real.enRetard.receipts !== 0 || real.enRetard.payments !== 0) && <p className="inv-muted">{t('projectsSpace.dossier.forecast.realOverdue', { receipts: money(real.enRetard.receipts), payments: money(real.enRetard.payments) })}</p>}
      {(real.auDela.receipts !== 0 || real.auDela.payments !== 0) && <p className="inv-muted">{t('projectsSpace.dossier.forecast.realLater', { receipts: money(real.auDela.receipts), payments: money(real.auDela.payments) })}</p>}
    </>
  );
}
