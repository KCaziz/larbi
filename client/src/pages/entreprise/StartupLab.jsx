import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ClipboardList, Download, FlaskConical, Gavel, TrendingUp, Trash2, Users } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import './Watch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R56-11 — ECR-0054 « Segments et profils clients », ECR-0056 « Entretiens et expériences », ECR-0065 « Acquisition et rétention »,
// ECR-0071 « Décisions et expériences »: the startup's learning loop (PUB-03, PUB-04). The server computes every figure; this
// screen shows them with the rule that explains them and keeps the forms.
const METHODS = ['entretien', 'enquete', 'prototype', 'test_prix', 'autre'];
const DECISION_KINDS = ['poursuivre', 'modifier', 'arreter'];
const VIEWS = [
  ['segments', Users],
  ['experiments', FlaskConical],
  ['acquisition', TrendingUp],
  ['decisions', Gavel],
];
const BASE = '/fin/entreprise/startup-lab';
const num = (v) => (v === '' || v === undefined || v === null ? null : Number(v));
const today = () => new Date().toISOString().slice(0, 10);
const month = () => new Date().toISOString().slice(0, 7);
const pct = (v) => (v === null || v === undefined ? null : `${Math.round(v * 1000) / 10} %`);
const EMPTY_EXPERIMENT = { segmentId: '', method: 'entretien', participants: '', criterion: '', target: '', observations: '', heldAt: today(), cost: '', proofDocumentId: '' };

function save(name, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function Table({ title, head, rows, t, scope, write, onDelete }) {
  return (
    <div className="pilot-table-wrap">
      {title && <h4>{title}</h4>}
      <table className="pilot-table">
        <thead>
          <tr>
            {head.map((c) => (
              <th key={c}>{t(`startupLab.${scope}.cols.${c}`)}</th>
            ))}
            {onDelete && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((c, i) => (
                <td key={`${r.key}-${i}`}>{c ?? '—'}</td>
              ))}
              {onDelete && (
                <td>
                  {r.alert && <AlertTriangle size={14} aria-label={t('startupLab.acquisition.cacAlert')} />}
                  {write && (
                    <button type="button" className="inv-icon" aria-label={t('startupLab.delete')} onClick={() => onDelete(r.id)}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StartupLabSection({ can, run, currency }) {
  const { t, i18n } = useTranslation();
  // TST-00103: the model and the main indicator, kept in this browser (a default choice, to be confirmed).
  const [model, setModel] = useState(() => window.localStorage.getItem('startupLab.model') ?? '');
  const [indicator, setIndicator] = useState(() => window.localStorage.getItem('startupLab.indicator') ?? '');
  const lab = useApi(model ? `${BASE}?modele=${model}${indicator ? `&indicateur=${indicator}` : ''}` : BASE, { keep: true });
  const write = can('validation.write');
  const [view, setView] = useState('segments');
  const [draft, setDraft] = useState({});
  const [segment, setSegment] = useState({ name: '', size: '', sizeSource: '', needs: '', channel: '' });
  const [experiment, setExperiment] = useState(EMPTY_EXPERIMENT);
  const [acq, setAcq] = useState({ period: month(), channel: '', marketingBudget: '', newPayers: '', clientsStart: '', clientsLost: '', clientMargin: '' });
  const [decision, setDecision] = useState({ decision: '', owner: '', targetDate: '', experimentId: '', milestoneId: '' });
  const vault = useApi(can('vault.read') ? '/fin/entreprise/coffre' : null);
  if (lab.status === 'loading' && !lab.data) return <LoadingState />;
  if (!lab.data) return null;
  const { segments, experiences, acquisition, decisions, options } = lab.data;
  const money = (v) => (v === null || v === undefined ? null : new Intl.NumberFormat(i18n.language, { style: 'currency', currency: currency || 'DZD', maximumFractionDigits: 0 }).format(v));
  const dash = (v) => v ?? t('fincludia.notComputed');
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) lab.reload();
    return done;
  };
  const draftOf = (id, key) => draft[`${id}.${key}`] ?? '';
  const setDraftOf = (id, key, value) => setDraft((d) => ({ ...d, [`${id}.${key}`]: value }));
  const badges = { segments: segments.sansEntretien, experiments: 0, acquisition: acquisition.alertes, decisions: decisions.sansTrace };
  const cac = (v) => (v === null ? t('startupLab.acquisition.cacNone') : money(v));

  const downloadGuide = () => {
    const questions = t('startupLab.guide.questions', { returnObjects: true });
    save(`${t('startupLab.guide.file')}.txt`, [t('startupLab.guide.title'), '', ...questions.map((q, i) => `${i + 1}. ${q}`)].join('\r\n'));
  };
  const exportDecisions = () => {
    const header = ['decision', 'owner', 'targetDate', 'status', 'experiment', 'result', 'milestone'].map((k) => t(`startupLab.export.${k}`));
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = decisions.lignes.map((d) => [d.decision, d.responsable, d.echeance, t(`startupLab.decisions.status.${d.statut}`), d.experience?.critere, d.experience?.resultat ? t(`startupLab.outcome.${d.experience.resultat}`) : '', d.jalon?.libelle]);
    save(`${t('startupLab.export.file')}.csv`, '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n'));
  };

  return (
    <section className="startup-validation" aria-labelledby="startup-lab-title">
      <h2 id="startup-lab-title">
        <ClipboardList size={18} aria-hidden="true" /> {t('startupLab.title')}
      </h2>
      <p className="business-blocked-intro">{t('startupLab.intro')}</p>
      <div className="business-form-row" data-startup="main-indicator">
        <label>
          {fieldLabel(t('startupLab.main.model'))}
          <select
            value={model}
            onChange={(e) => {
              setModel(e.target.value);
              setIndicator('');
              window.localStorage.setItem('startupLab.model', e.target.value);
              window.localStorage.removeItem('startupLab.indicator');
            }}
          >
            <option value="">{t('startupLab.main.chooseModel')}</option>
            {(lab.data.modeles ?? []).map((m) => (
              <option key={m} value={m}>
                {t(`startupLab.main.models.${m}`)}
              </option>
            ))}
          </select>
        </label>
        {lab.data.indicateurPrincipal && (
          <label>
            {fieldLabel(t('startupLab.main.indicator'))}
            <select
              value={lab.data.indicateurPrincipal.cle}
              onChange={(e) => {
                setIndicator(e.target.value);
                window.localStorage.setItem('startupLab.indicator', e.target.value);
              }}
            >
              {lab.data.indicateurPrincipal.possibles.map((k) => (
                <option key={k} value={k}>
                  {t(`startupLab.main.indicators.${k}`)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {lab.data.indicateurPrincipal && (
        <p role="status" className="fin-hint">
          {t('startupLab.main.value', { name: t(`startupLab.main.indicators.${lab.data.indicateurPrincipal.cle}`), value: lab.data.indicateurPrincipal.valeur === null ? t('fincludia.notComputed') : lab.data.indicateurPrincipal.cle === 'cacMarge' ? `${lab.data.indicateurPrincipal.valeur}` : pct(lab.data.indicateurPrincipal.valeur) })}{' '}
          {t('startupLab.main.defaultRule')}
        </p>
      )}
      <div className="business-tabs watch-views" role="tablist" aria-label={t('startupLab.title')}>
        {VIEWS.map(([key, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={view === key} className={view === key ? 'business-tab is-on' : 'business-tab'} onClick={() => setView(key)}>
            <Icon size={16} aria-hidden="true" />
            {t(`startupLab.views.${key}`)}
            {badges[key] > 0 ? ` (${badges[key]})` : ''}
          </button>
        ))}
      </div>

      {view === 'segments' && (
        <>
          <h3>{t('startupLab.segments.title')}</h3>
          <p className="inv-muted">{t('startupLab.segments.rule')}</p>
          {segments.concentration && <p role="status">{t('startupLab.segments.concentration', { level: t(`startupLab.segments.levels.${segments.concentration.niveau}`), share: pct(segments.concentration.partMax) })}</p>}
          {segments.sansEntretien > 0 && (
            <p className="business-late-due" role="status">
              <AlertTriangle size={14} aria-hidden="true" /> {t('startupLab.segments.reminder', { count: segments.sansEntretien })}
            </p>
          )}
          {segments.lignes.length === 0 ? (
            <p className="business-empty">{t('startupLab.segments.empty')}</p>
          ) : (
            <div className="pilot-table-wrap">
              <table className="pilot-table">
                <thead>
                  <tr>
                    {['name', 'size', 'needs', 'channel', 'tests', 'status'].map((c) => (
                      <th key={c}>{t(`startupLab.segments.cols.${c}`)}</th>
                    ))}
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {segments.lignes.map((s) => (
                    <tr key={s.id}>
                      <td>{s.nom}</td>
                      <td>
                        {s.taille === null ? '—' : s.taille.toLocaleString(i18n.language)}
                        {s.declaratif && <em> · {t('startupLab.segments.declared')}</em>}
                        {s.sourceTaille && <small> · {s.sourceTaille}</small>}
                      </td>
                      <td>{s.besoins ?? '—'}</td>
                      <td>{s.canal ?? '—'}</td>
                      <td>{s.tests}</td>
                      <td>{t(`startupLab.segments.statuses.${s.statut}`)}</td>
                      <td>
                        {write && (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() => {
                                setExperiment((x) => ({ ...x, segmentId: s.id }));
                                setView('experiments');
                              }}
                            >
                              {t('startupLab.segments.prepare')}
                            </Button>
                            <button type="button" className="inv-icon" aria-label={t('startupLab.delete')} onClick={() => act(() => api.delete(`${BASE}/segments/${s.id}`), 'startupLab.deleted')}>
                              <Trash2 size={16} aria-hidden="true" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {write && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const done = await act(() => api.post(`${BASE}/segments`, { name: segment.name.trim(), size: num(segment.size), sizeSource: segment.sizeSource.trim() || null, needs: segment.needs.trim() || null, channel: segment.channel.trim() || null }), 'startupLab.added');
                if (done) setSegment({ name: '', size: '', sizeSource: '', needs: '', channel: '' });
              }}
            >
              <h3>{t('startupLab.segments.add')}</h3>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('startupLab.segments.cols.name'))}
                  <input value={segment.name} onChange={(e) => setSegment({ ...segment, name: e.target.value })} required minLength={2} maxLength={120} />
                </label>
                <label>
                  {t('startupLab.segments.cols.size')}
                  <input type="number" min={0} value={segment.size} onChange={(e) => setSegment({ ...segment, size: e.target.value })} />
                </label>
                <label>
                  {t('startupLab.segments.sizeSource')}
                  <input value={segment.sizeSource} onChange={(e) => setSegment({ ...segment, sizeSource: e.target.value })} maxLength={300} />
                </label>
              </div>
              <div className="business-form-row">
                <label className="regw-wide">
                  {t('startupLab.segments.cols.needs')}
                  <input value={segment.needs} onChange={(e) => setSegment({ ...segment, needs: e.target.value })} maxLength={500} />
                </label>
                <label>
                  {t('startupLab.segments.cols.channel')}
                  <input value={segment.channel} onChange={(e) => setSegment({ ...segment, channel: e.target.value })} maxLength={120} />
                </label>
              </div>
              <Button type="submit">{t('startupLab.add')}</Button>
            </form>
          )}
        </>
      )}

      {view === 'experiments' && (
        <>
          <h3>{t('startupLab.experiments.title')}</h3>
          <p className="inv-muted">{t('startupLab.experiments.rule')}</p>
          {experiences.lignes.length === 0 ? (
            <div className="business-empty">
              <p>{t('startupLab.experiments.empty')}</p>
              <Button type="button" variant="secondary" onClick={downloadGuide}>
                <Download size={15} aria-hidden="true" /> {t('startupLab.experiments.guide')}
              </Button>
            </div>
          ) : (
            <>
              <ul className="startup-stats">
                <li>
                  <span>{t('startupLab.experiments.kpis.reached')}</span>
                  <strong>{experiences.atteintes}</strong>
                </li>
                <li>
                  <span>{t('startupLab.experiments.kpis.notReached')}</span>
                  <strong>{experiences.nonAtteintes}</strong>
                </li>
                <li>
                  <span>{t('startupLab.experiments.kpis.cost')}</span>
                  <strong>{dash(experiences.cout ? money(experiences.cout) : null)}</strong>
                </li>
              </ul>
              <div className="pilot-table-wrap">
                <table className="pilot-table">
                  <thead>
                    <tr>
                      {['date', 'segment', 'method', 'participants', 'criterion', 'target', 'measured', 'outcome', 'decision'].map((c) => (
                        <th key={c}>{t(`startupLab.experiments.cols.${c}`)}</th>
                      ))}
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {experiences.lignes.map((e) => (
                      <tr key={e.id}>
                        <td>{formatDate(i18n.language, e.date)}</td>
                        <td>{e.segment ?? '—'}</td>
                        <td>{t(`startupLab.methods.${e.methode}`)}</td>
                        <td>{e.participants}</td>
                        <td>{e.critere}</td>
                        <td>{e.cible ?? '—'}</td>
                        <td>{e.mesure ?? (write ? <input aria-label={t('startupLab.experiments.cols.measured')} type="number" step="any" value={draftOf(e.id, 'measured')} onChange={(x) => setDraftOf(e.id, 'measured', x.target.value)} style={{ width: 90 }} /> : '—')}</td>
                        <td>{e.resultat ? t(`startupLab.outcome.${e.resultat}`) : t('startupLab.outcome.pending')}</td>
                        <td>
                          {e.decision ? (
                            t(`startupLab.decisionKinds.${e.decision}`)
                          ) : write ? (
                            <select aria-label={t('startupLab.experiments.cols.decision')} value={draftOf(e.id, 'decision')} onChange={(x) => setDraftOf(e.id, 'decision', x.target.value)}>
                              <option value="">—</option>
                              {DECISION_KINDS.map((d) => (
                                <option key={d} value={d}>
                                  {t(`startupLab.decisionKinds.${d}`)}
                                </option>
                              ))}
                            </select>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          {write && (
                            <>
                              {(e.mesure === null || !e.decision) && (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  onClick={() => {
                                    const measured = e.mesure ?? num(draftOf(e.id, 'measured'));
                                    const kind = e.decision ?? (draftOf(e.id, 'decision') || null);
                                    return act(() => api.put(`${BASE}/experiments/${e.id}`, { ...(measured !== null ? { measured } : {}), ...(kind ? { decision: kind } : {}) }), 'startupLab.saved');
                                  }}
                                >
                                  {t('startupLab.experiments.decide')}
                                </Button>
                              )}
                              <button type="button" className="inv-icon" aria-label={t('startupLab.delete')} onClick={() => act(() => api.delete(`${BASE}/experiments/${e.id}`), 'startupLab.deleted')}>
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {write && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const done = await act(
                  () =>
                    api.post(`${BASE}/experiments`, {
                      segmentId: experiment.segmentId || null,
                      method: experiment.method,
                      participants: Number(experiment.participants),
                      criterion: experiment.criterion.trim(),
                      target: num(experiment.target),
                      observations: experiment.observations.trim() || null,
                      proofDocumentId: experiment.proofDocumentId || null,
                      cost: num(experiment.cost),
                      heldAt: experiment.heldAt,
                    }),
                  'startupLab.added',
                );
                if (done) setExperiment(EMPTY_EXPERIMENT);
              }}
            >
              <h3>{t('startupLab.experiments.add')}</h3>
              <div className="business-form-row">
                <label>
                  {t('startupLab.experiments.cols.segment')}
                  <select value={experiment.segmentId} onChange={(e) => setExperiment({ ...experiment, segmentId: e.target.value })}>
                    <option value="">—</option>
                    {segments.lignes.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nom}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {fieldLabel(t('startupLab.experiments.cols.method'))}
                  <select value={experiment.method} onChange={(e) => setExperiment({ ...experiment, method: e.target.value })}>
                    {METHODS.map((m) => (
                      <option key={m} value={m}>
                        {t(`startupLab.methods.${m}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {fieldLabel(t('startupLab.experiments.cols.participants'))}
                  <input type="number" min={0} value={experiment.participants} onChange={(e) => setExperiment({ ...experiment, participants: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupLab.experiments.cols.date'))}
                  <DateInput value={experiment.heldAt} onChange={(e) => setExperiment({ ...experiment, heldAt: e.target.value })} />
                </label>
              </div>
              <div className="business-form-row">
                <label className="regw-wide">
                  {fieldLabel(t('startupLab.experiments.cols.criterion'))}
                  <input value={experiment.criterion} onChange={(e) => setExperiment({ ...experiment, criterion: e.target.value })} required minLength={3} maxLength={300} placeholder={t('startupLab.experiments.criterionPlaceholder')} />
                </label>
                <label>
                  {t('startupLab.experiments.cols.target')}
                  <input type="number" step="any" value={experiment.target} onChange={(e) => setExperiment({ ...experiment, target: e.target.value })} />
                </label>
                <label>
                  {t('startupLab.experiments.cols.cost')}
                  <input type="number" min={0} step="any" value={experiment.cost} onChange={(e) => setExperiment({ ...experiment, cost: e.target.value })} />
                </label>
              </div>
              <div className="business-form-row">
                <label className="regw-wide">
                  {t('startupLab.experiments.observations')}
                  <input value={experiment.observations} onChange={(e) => setExperiment({ ...experiment, observations: e.target.value })} maxLength={1000} />
                </label>
                {vault.data?.documents?.length > 0 && (
                  <label>
                    {t('startupLab.experiments.proof')}
                    <select value={experiment.proofDocumentId} onChange={(e) => setExperiment({ ...experiment, proofDocumentId: e.target.value })}>
                      <option value="">—</option>
                      {vault.data.documents
                        .filter((d) => d.statut === 'actif' && !d.confidentiel)
                        .map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.titre}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
              </div>
              <Button type="submit">{t('startupLab.experiments.record')}</Button>
            </form>
          )}
        </>
      )}

      {view === 'acquisition' && (
        <>
          <h3>{t('startupLab.acquisition.title')}</h3>
          <p className="inv-muted">{t('startupLab.acquisition.rule')}</p>
          {acquisition.alertes > 0 && (
            <p className="business-late-due" role="status">
              <AlertTriangle size={14} aria-hidden="true" /> {t('startupLab.acquisition.alert', { count: acquisition.alertes })}
            </p>
          )}
          {acquisition.lignes.length === 0 ? (
            <p className="business-empty">{t('startupLab.acquisition.empty')}</p>
          ) : (
            <>
              <Table
                title={t('startupLab.acquisition.rows')}
                scope="acquisition"
                head={['period', 'channel', 'budget', 'newPayers', 'cac', 'churn', 'retention']}
                rows={acquisition.lignes.map((r) => ({ key: r.id, id: r.id, alert: r.alerteCac, cells: [r.periode, r.canal, money(r.budget), r.nouveauxPayants, cac(r.cac), pct(r.attrition), pct(r.retention)] }))}
                t={t}
                write={write}
                onDelete={(id) => act(() => api.delete(`${BASE}/acquisition/${id}`), 'startupLab.deleted')}
              />
              <Table title={t('startupLab.acquisition.byChannel')} scope="acquisition" head={['channel', 'budget', 'newPayers', 'cac', 'churn', 'retention']} rows={acquisition.parCanal.map((r) => ({ key: r.canal, cells: [r.canal, money(r.budget), r.nouveauxPayants, cac(r.cac), pct(r.attrition), pct(r.retention)] }))} t={t} />
              <Table title={t('startupLab.acquisition.cohorts')} scope="acquisition" head={['period', 'clientsStart', 'clientsLost', 'churn', 'retention']} rows={acquisition.cohortes.map((r) => ({ key: r.periode, cells: [r.periode, r.clientsDebut, r.clientsPerdus, pct(r.attrition), pct(r.retention)] }))} t={t} />
            </>
          )}
          {write && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const done = await act(
                  () => api.put(`${BASE}/acquisition`, { period: acq.period, channel: acq.channel.trim(), marketingBudget: Number(acq.marketingBudget), newPayers: Number(acq.newPayers), clientsStart: Number(acq.clientsStart), clientsLost: Number(acq.clientsLost), clientMargin: num(acq.clientMargin) }),
                  'startupLab.saved',
                );
                if (done) setAcq({ ...acq, channel: '', marketingBudget: '', newPayers: '', clientsStart: '', clientsLost: '', clientMargin: '' });
              }}
            >
              <h3>{t('startupLab.acquisition.add')}</h3>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.period'))}
                  <input type="month" value={acq.period} onChange={(e) => setAcq({ ...acq, period: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.channel'))}
                  <input value={acq.channel} onChange={(e) => setAcq({ ...acq, channel: e.target.value })} required minLength={2} maxLength={80} />
                </label>
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.budget'))}
                  <input type="number" min={0} step="any" value={acq.marketingBudget} onChange={(e) => setAcq({ ...acq, marketingBudget: e.target.value })} required />
                </label>
              </div>
              <div className="business-form-row">
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.newPayers'))}
                  <input type="number" min={0} value={acq.newPayers} onChange={(e) => setAcq({ ...acq, newPayers: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.clientsStart'))}
                  <input type="number" min={0} value={acq.clientsStart} onChange={(e) => setAcq({ ...acq, clientsStart: e.target.value })} required />
                </label>
                <label>
                  {fieldLabel(t('startupLab.acquisition.cols.clientsLost'))}
                  <input type="number" min={0} value={acq.clientsLost} onChange={(e) => setAcq({ ...acq, clientsLost: e.target.value })} required />
                </label>
                <label>
                  {t('startupLab.acquisition.cols.margin')}
                  <input type="number" min={0} step="any" value={acq.clientMargin} onChange={(e) => setAcq({ ...acq, clientMargin: e.target.value })} />
                </label>
              </div>
              <Button type="submit">{t('startupLab.acquisition.calculate')}</Button>
            </form>
          )}
        </>
      )}

      {view === 'decisions' && (
        <>
          <h3>{t('startupLab.decisions.title')}</h3>
          <p className="inv-muted">{t('startupLab.decisions.rule')}</p>
          <ul className="startup-stats">
            <li>
              <span>{t('startupLab.decisions.kpis.open')}</span>
              <strong>{decisions.ouvertes}</strong>
            </li>
            <li>
              <span>{t('startupLab.decisions.kpis.noTrace')}</span>
              <strong>{decisions.sansTrace}</strong>
            </li>
            <li>
              <span>{t('startupLab.decisions.kpis.cost')}</span>
              <strong>{dash(decisions.coutTeste ? money(decisions.coutTeste) : null)}</strong>
            </li>
          </ul>
          {decisions.lignes.length === 0 ? (
            <p className="business-empty">{t('startupLab.decisions.empty')}</p>
          ) : (
            <ul className="watch-list">
              {decisions.lignes.map((d) => (
                <li key={d.id} className="watch-card">
                  <div className="watch-card-top">
                    <span className="watch-theme">{t(`startupLab.decisions.status.${d.statut}`)}</span>
                    {d.echeance && <span className="watch-ref">{t('startupLab.decisions.dueLine', { date: formatDate(i18n.language, d.echeance) })}</span>}
                  </div>
                  <h3>{d.decision}</h3>
                  <p className="watch-ref">{t('startupLab.decisions.ownerLine', { owner: d.responsable })}</p>
                  {d.experience && <p className="watch-ref">{t('startupLab.decisions.traceLine', { criterion: d.experience.critere, outcome: d.experience.resultat ? t(`startupLab.outcome.${d.experience.resultat}`) : t('startupLab.outcome.pending') })}</p>}
                  {d.jalon && <p className="watch-ref">{t('startupLab.decisions.milestoneLine', { label: d.jalon.libelle })}</p>}
                  {d.noteCloture && <p className="watch-summary">{d.noteCloture}</p>}
                  {(d.sansTrace || d.enRetard || d.jalonNonAtteint) && (
                    <p className="business-late-due" role="status">
                      <AlertTriangle size={14} aria-hidden="true" />{' '}
                      {[d.sansTrace && t('startupLab.decisions.flags.noTrace'), d.enRetard && t('startupLab.decisions.flags.late'), d.jalonNonAtteint && t('startupLab.decisions.flags.milestone')].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {write && (
                    <div className="watch-actions">
                      {d.statut === 'open' && (
                        <>
                          <input className="hyp-result" value={draftOf(d.id, 'note')} onChange={(e) => setDraftOf(d.id, 'note', e.target.value)} placeholder={t('startupLab.decisions.notePlaceholder')} aria-label={t('startupLab.decisions.note')} maxLength={300} />
                          <Button type="button" variant="secondary" onClick={() => act(() => api.put(`${BASE}/decisions/${d.id}`, { status: 'closed', closeNote: draftOf(d.id, 'note').trim() || null }), 'startupLab.saved')}>
                            {t('startupLab.decisions.close')}
                          </Button>
                          <Button type="button" variant="ghost" onClick={() => setView('experiments')}>
                            {t('startupLab.decisions.nextExperiment')}
                          </Button>
                        </>
                      )}
                      <button type="button" className="inv-icon" aria-label={t('startupLab.delete')} onClick={() => act(() => api.delete(`${BASE}/decisions/${d.id}`), 'startupLab.deleted')}>
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {decisions.lignes.length > 0 && (
            <Button type="button" variant="ghost" onClick={exportDecisions}>
              <Download size={15} aria-hidden="true" /> {t('startupLab.decisions.export')}
            </Button>
          )}
          {write && (
            <form
              className="business-form"
              onSubmit={async (e) => {
                e.preventDefault();
                const done = await act(() => api.post(`${BASE}/decisions`, { decision: decision.decision.trim(), owner: decision.owner.trim(), targetDate: decision.targetDate || null, experimentId: decision.experimentId || null, milestoneId: decision.milestoneId || null }), 'startupLab.added');
                if (done) setDecision({ decision: '', owner: '', targetDate: '', experimentId: '', milestoneId: '' });
              }}
            >
              <h3>{t('startupLab.decisions.add')}</h3>
              <div className="business-form-row">
                <label className="regw-wide">
                  {fieldLabel(t('startupLab.decisions.cols.decision'))}
                  <input value={decision.decision} onChange={(e) => setDecision({ ...decision, decision: e.target.value })} required minLength={5} maxLength={500} />
                </label>
                <label>
                  {fieldLabel(t('startupLab.decisions.cols.owner'))}
                  <input value={decision.owner} onChange={(e) => setDecision({ ...decision, owner: e.target.value })} required minLength={2} maxLength={120} />
                </label>
                <label>
                  {t('startupLab.decisions.cols.targetDate')}
                  <DateInput value={decision.targetDate} onChange={(e) => setDecision({ ...decision, targetDate: e.target.value })} />
                </label>
              </div>
              <div className="business-form-row">
                <label>
                  {t('startupLab.decisions.cols.experiment')}
                  <select value={decision.experimentId} onChange={(e) => setDecision({ ...decision, experimentId: e.target.value })}>
                    <option value="">—</option>
                    {options.experiences.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.libelle}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t('startupLab.decisions.cols.milestone')}
                  <select value={decision.milestoneId} onChange={(e) => setDecision({ ...decision, milestoneId: e.target.value })}>
                    <option value="">—</option>
                    {options.jalons.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.libelle}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Button type="submit">{t('startupLab.decisions.record')}</Button>
            </form>
          )}
        </>
      )}
    </section>
  );
}
