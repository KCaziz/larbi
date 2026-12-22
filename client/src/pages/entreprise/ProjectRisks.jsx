import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Check, Gavel, Plus, Siren, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// ECR-0182 (2026-12-07) « Risques, incidents et arbitrages projet », common to every public. The level is
// probability × impact on the scale of the trade register; the server computes, this page lays out.

const PATH = '/fin/entreprise/risques-projets';
const SCALE = [1, 2, 3, 4, 5];
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const iso = (date) => new Date(`${date}T08:00:00.000Z`).toISOString();
const optionalLabel = (t, key) => fieldLabel(`${t(key)} (${t('business.prod.optional')})`);
const FILTERS = ['open', 'escalated', 'incidents', 'closed', 'all'];
const keep = {
  open: (r) => r.statut === 'open',
  escalated: (r) => r.statut === 'open' && r.escalade?.enAttente,
  incidents: (r) => r.nature === 'incident',
  closed: (r) => r.statut === 'closed',
  all: () => true,
};

export function ProjectRisksSection({ can, run }) {
  const { t } = useTranslation();
  const board = useApi(PATH);
  const [filter, setFilter] = useState('open');
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) board.reload();
    return ok;
  };
  const data = board.data;
  if (!data) return board.status === 'loading' ? <LoadingState /> : null;
  const k = data.synthese;
  const write = can('projectrisk.write');
  const shown = data.risques.filter(keep[filter]);
  return (
    <>
      <section aria-labelledby="prk-title">
        <h2 id="prk-title">
          <AlertTriangle size={18} aria-hidden="true" /> {t('business.prk.title')}
        </h2>
        <p className="business-blocked-intro">{t('business.prk.intro')}</p>
        <ul className="prod-kpis">
          <li>
            <span>{t('business.prk.kpi.open')}</span>
            <strong>{k.ouverts}</strong>
          </li>
          <li className={k.incidentsOuverts > 0 ? 'is-alert' : ''}>
            <span>{t('business.prk.kpi.incidents')}</span>
            <strong>{k.incidentsOuverts}</strong>
          </li>
          <li className={k.critiques > 0 ? 'is-alert' : ''}>
            <span>{t('business.prk.kpi.criticalHigh')}</span>
            <strong>
              {k.critiques} / {k.eleves}
            </strong>
          </li>
          <li className={k.sansMitigation > 0 ? 'is-alert' : ''}>
            <span>{t('business.prk.kpi.noMitigation')}</span>
            <strong>{k.sansMitigation}</strong>
          </li>
          <li className={k.escaladesEnAttente > 0 ? 'is-alert' : ''}>
            <span>{t('business.prk.kpi.escalated')}</span>
            <strong>{k.escaladesEnAttente}</strong>
          </li>
          <li className={k.actionsEnRetard > 0 ? 'is-alert' : ''}>
            <span>{t('business.prk.kpi.lateActions')}</span>
            <strong>{k.actionsEnRetard}</strong>
          </li>
        </ul>
        <Matrix rows={data.matrice} />
        {write && <RiskForm refs={data.references} after={after} />}
      </section>
      <section aria-labelledby="prk-list">
        <h2 id="prk-list">{t('business.prk.listTitle')}</h2>
        <div className="inv-filters" role="group" aria-label={t('business.prk.filterLabel')}>
          {FILTERS.map((key) => (
            <button key={key} type="button" className={`inv-filter${filter === key ? ' is-on' : ''}`} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {t(`business.prk.filters.${key}`)}
            </button>
          ))}
        </div>
        {data.risques.length === 0 ? (
          <p className="business-empty">{t('business.prk.empty')}</p>
        ) : shown.length === 0 ? (
          <p className="business-empty">{t('business.prk.noneHere')}</p>
        ) : (
          <ul className="business-documents">
            {shown.map((r) => (
              <RiskCard key={r.id} risk={r} write={write} decide={data.peutArbitrer} after={after} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Matrix({ rows }) {
  const { t } = useTranslation();
  return (
    <div className="prk-matrix-wrap">
      <table className="prk-matrix">
        <caption>{t('business.prk.matrix.caption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('business.prk.matrix.corner')}</th>
            {SCALE.map((p) => (
              <th scope="col" key={p}>
                {p}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.impact}>
              <th scope="row">{row.impact}</th>
              {row.cellules.map((c) => (
                <td key={c.probabilite} className={`prk-cell prk-${c.bande}`} title={t(`business.risk.bands.${c.bande}`)}>
                  {c.nombre > 0 ? c.nombre : ''}
                  <span className="sr-only">{` ${t(`business.risk.bands.${c.bande}`)}`}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="prk-legend">
        {['low', 'moderate', 'high', 'critical'].map((b) => (
          <li key={b}>
            <span className={`prk-swatch prk-${b}`} aria-hidden="true" /> {t(`business.risk.bands.${b}`)}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ScaleSelect({ id, label, value, onChange }) {
  const { t } = useTranslation();
  return (
    <label>
      {fieldLabel(label)}
      <select id={id} value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {SCALE.map((n) => (
          <option key={n} value={n}>
            {n} — {t(`business.risk.scale.${n}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

function RiskForm({ refs, after }) {
  const { t } = useTranslation();
  const empty = { kind: 'risk', scope: '', projectId: '', title: '', category: 'delai', probability: 3, impact: 3, ownerName: '', mitigation: '', occurredAt: today(), reviewAt: '', description: '' };
  const [form, setForm] = useState(empty);
  const [key, setKey] = useState(newIdempotencyKey());
  const set = (field) => (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const incident = form.kind === 'incident';
  const level = (incident ? 5 : form.probability) * form.impact;
  return (
    <details className="trade-details">
      <summary>
        <Plus size={14} aria-hidden="true" /> {t('business.prk.add')}
      </summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = {
            kind: form.kind,
            scope: form.scope.trim(),
            ...(form.projectId ? { projectId: form.projectId } : {}),
            title: form.title.trim(),
            category: form.category,
            ...(incident ? { occurredAt: iso(form.occurredAt) } : { probability: form.probability }),
            impact: form.impact,
            ownerName: form.ownerName.trim(),
            ...(form.mitigation.trim() ? { mitigation: form.mitigation.trim() } : {}),
            ...(form.reviewAt ? { reviewAt: iso(form.reviewAt) } : {}),
            ...(form.description.trim() ? { description: form.description.trim() } : {}),
          };
          if (await after(() => api.post(PATH, body, { idempotencyKey: key }), incident ? 'business.prk.incidentCreated' : 'business.prk.created')) {
            setForm(empty);
            setKey(newIdempotencyKey());
          }
        }}
      >
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.prk.kind'))}
            <select id="prk-kind" value={form.kind} onChange={set('kind')}>
              {refs.natures.map((n) => (
                <option key={n} value={n}>
                  {t(`business.prk.kinds.${n}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.prk.scope'))}
            <input id="prk-scope" type="text" maxLength={160} value={form.scope} onChange={set('scope')} placeholder={t('business.prk.scopeHint')} required />
          </label>
          {refs.projets.length > 0 && (
            <label>
              {optionalLabel(t, 'business.prk.project')}
              <select value={form.projectId} onChange={set('projectId')}>
                <option value="">{t('business.prk.noProject')}</option>
                {refs.projets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nom}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="business-form-row">
          <label>
            {fieldLabel(t('business.prk.titleField'))}
            <input id="prk-name" type="text" maxLength={200} value={form.title} onChange={set('title')} required />
          </label>
          <label>
            {fieldLabel(t('business.prk.category'))}
            <select id="prk-category" value={form.category} onChange={set('category')}>
              {refs.categories.map((c) => (
                <option key={c} value={c}>
                  {t(`business.prk.categories.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(t('business.prk.owner'))}
            <input id="prk-owner" type="text" maxLength={160} value={form.ownerName} onChange={set('ownerName')} required />
          </label>
        </div>
        <div className="business-form-row">
          {incident ? (
            <label>
              {fieldLabel(t('business.prk.occurredAt'))}
              <DateInput value={form.occurredAt} onChange={set('occurredAt')} max={today()} required />
            </label>
          ) : (
            <ScaleSelect id="prk-probability" label={t('business.risk.probability')} value={form.probability} onChange={(v) => setForm((f) => ({ ...f, probability: v }))} />
          )}
          <ScaleSelect id="prk-impact" label={t('business.risk.impact')} value={form.impact} onChange={(v) => setForm((f) => ({ ...f, impact: v }))} />
          <label>
            {optionalLabel(t, 'business.risk.reviewAt')}
            <DateInput value={form.reviewAt} onChange={set('reviewAt')} />
          </label>
        </div>
        <p className="fin-hint">{incident ? t('business.prk.incidentHint', { level }) : t('business.risk.levelPreview', { level })}</p>
        <label>
          {optionalLabel(t, 'business.prk.mitigation')}
          <textarea id="prk-mitigation" rows={2} maxLength={1000} value={form.mitigation} onChange={set('mitigation')} />
        </label>
        <label>
          {optionalLabel(t, 'business.prk.description')}
          <textarea rows={2} maxLength={1000} value={form.description} onChange={set('description')} />
        </label>
        <Button type="submit" variant="secondary">
          {incident ? t('business.prk.createIncident') : t('business.prk.create')}
        </Button>
      </form>
    </details>
  );
}

function RiskCard({ risk, write, decide, after }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [open, setOpen] = useState(null);
  const base = `${PATH}/${risk.id}`;
  const toggle = (name) => setOpen(open === name ? null : name);
  const active = risk.statut === 'open';
  const pending = Boolean(risk.escalade?.enAttente);
  const done = () => setOpen(null);
  return (
    <li className={`business-document prk-card risk-${risk.bande}${active ? '' : ' risk-closed'}`}>
      <div className="pur-order-head">
        <strong>{risk.titre}</strong>
        <span className="steer-tag">{t(`business.prk.kinds.${risk.nature}`)}</span>
        <span className="steer-tag">{t(`business.prk.categories.${risk.categorie}`)}</span>
        <span className={`steer-tag prk-tag-${risk.bande}`}>{t('business.risk.levelLine', { level: risk.niveau, band: t(`business.risk.bands.${risk.bande}`) })}</span>
        {!active && <span className="steer-tag">{t('business.risk.statusClosed')}</span>}
        {pending && (
          <span className="steer-tag is-alert">
            <Siren size={12} aria-hidden="true" /> {t('business.prk.awaitingDecision')}
          </span>
        )}
      </div>
      <p className="inv-muted">
        {risk.perimetre} · {t('business.prk.ownedBy', { owner: risk.proprietaire })} ·{' '}
        {risk.nature === 'incident' ? t('business.prk.occurredOn', { date: formatDate(lang, risk.survenuLe) }) : t('business.risk.ratingLine', { p: risk.probabilite, i: risk.impact })}
        {risk.revueLe && ` · ${t('business.prk.reviewOn', { date: formatDate(lang, risk.revueLe) })}`}
        {risk.revueEnRetard && ` · ${t('business.prk.reviewLate')}`}
      </p>
      {risk.description && <p>{risk.description}</p>}
      {risk.residuel && <p className="inv-muted">{risk.residuel.prouve ? t('business.prk.v2.residualProven', { level: risk.residuel.niveau, evidence: risk.preuve }) : t('business.prk.v2.residualUnproven', { level: risk.residuel.niveau })}</p>}
      {risk.bloquant && active && <p className="form-error">{t('business.prk.v2.blockerActive')}</p>}
      {risk.mitigation ? (
        <p>
          <strong>{t('business.prk.mitigation')} :</strong> {risk.mitigation}
        </p>
      ) : (
        active && <p className={risk.sansMitigation ? 'form-error' : 'inv-muted'}>{risk.sansMitigation ? t('business.prk.noMitigationAlert') : t('business.prk.noMitigation')}</p>
      )}
      {risk.escalade && (
        <p className={pending ? 'form-error' : 'inv-muted'}>
          {t('business.prk.escalatedOn', { date: formatDate(lang, risk.escalade.le), note: risk.escalade.motif })}
        </p>
      )}
      {risk.arbitrage && (
        <p>
          <Gavel size={14} aria-hidden="true" /> {t('business.prk.decidedOn', { date: formatDate(lang, risk.arbitrage.le), decision: risk.arbitrage.decision })}
        </p>
      )}
      {risk.actions.length > 0 && (
        <ul className="inv-line-list">
          {risk.actions.map((a) => (
            <li key={a.id}>
              <span>
                {a.libelle} — {a.porteur}
              </span>
              <span className={a.enRetard ? 'form-error' : 'inv-muted'}>
                {a.faiteLe
                  ? t('business.prk.actionDoneOn', { date: formatDate(lang, a.faiteLe) })
                  : a.echeance
                    ? t(a.enRetard ? 'business.prk.actionLate' : 'business.prk.actionDue', { date: formatDate(lang, a.echeance) })
                    : t('business.prk.actionNoDate')}
              </span>
              {write && active && !a.faiteLe && (
                <Button variant="ghost" onClick={() => after(() => api.post(`${base}/actions/${a.id}/faite`, {}), 'business.prk.actionMarked')}>
                  <Check size={14} aria-hidden="true" /> {t('business.prk.markDone')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!active && risk.motifCloture && <p className="inv-muted">{t('business.prk.closedBecause', { date: formatDate(lang, risk.clotureLe), note: risk.motifCloture })}</p>}
      {active && (write || (decide && pending)) && (
        <div className="business-form-actions">
          {write && (
            <Button variant="secondary" onClick={() => toggle('rate')} aria-expanded={open === 'rate'}>
              {t('business.prk.reassess')}
            </Button>
          )}
          {write && (
            <Button variant="ghost" onClick={() => toggle('action')} aria-expanded={open === 'action'}>
              <Plus size={14} aria-hidden="true" /> {t('business.prk.assign')}
            </Button>
          )}
          {write && !pending && (
            <Button variant="ghost" onClick={() => toggle('escalate')} aria-expanded={open === 'escalate'}>
              <Siren size={14} aria-hidden="true" /> {t('business.prk.escalate')}
            </Button>
          )}
          {decide && pending && (
            <Button variant="secondary" onClick={() => toggle('decide')} aria-expanded={open === 'decide'}>
              <Gavel size={14} aria-hidden="true" /> {t('business.prk.decide')}
            </Button>
          )}
          {write && (
            <Button variant="ghost" onClick={() => toggle('close')} aria-expanded={open === 'close'}>
              <X size={14} aria-hidden="true" /> {t('business.prk.close')}
            </Button>
          )}
        </div>
      )}
      {open === 'rate' && <RateForm risk={risk} base={base} after={after} onDone={done} />}
      {open === 'action' && <ActionForm base={base} after={after} onDone={done} />}
      {open === 'escalate' && <NoteForm url={`${base}/escalader`} field="note" label="business.prk.escalationNote" submit="business.prk.doEscalate" okKey="business.prk.escalated" after={after} onDone={done} />}
      {open === 'decide' && <NoteForm url={`${base}/arbitrer`} field="decision" label="business.prk.decision" submit="business.prk.doDecide" okKey="business.prk.decided" after={after} onDone={done} long />}
      {open === 'close' && <NoteForm url={`${base}/cloturer`} field="note" label="business.prk.closeNote" submit="business.prk.doClose" okKey="business.prk.closed" after={after} onDone={done} />}
    </li>
  );
}

function RateForm({ risk, base, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ residualProbability: risk.residuel?.probabilite ?? '', residualImpact: risk.residuel?.impact ?? '', evidence: risk.preuve ?? '', blocker: risk.bloquant === true, probability: risk.probabilite, impact: risk.impact, mitigation: risk.mitigation ?? '', ownerName: risk.proprietaire, reviewAt: risk.revueLe ? risk.revueLe.slice(0, 10) : '' });
  const incident = risk.nature === 'incident';
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = {
          ...(incident ? {} : { probability: form.probability }),
          impact: form.impact,
          mitigation: form.mitigation.trim() || null,
          residualProbability: form.residualProbability === '' ? null : Number(form.residualProbability),
          residualImpact: form.residualImpact === '' ? null : Number(form.residualImpact),
          evidence: form.evidence.trim() || null,
          blocker: form.blocker,
          ownerName: form.ownerName.trim(),
          reviewAt: form.reviewAt ? iso(form.reviewAt) : null,
          version: risk.version,
        };
        if (await after(() => api.put(base, body), 'business.prk.updated')) onDone();
      }}
    >
      <div className="business-form-row">
        {!incident && <ScaleSelect id={`prk-p-${risk.id}`} label={t('business.risk.probability')} value={form.probability} onChange={(v) => setForm((f) => ({ ...f, probability: v }))} />}
        <ScaleSelect id={`prk-i-${risk.id}`} label={t('business.risk.impact')} value={form.impact} onChange={(v) => setForm((f) => ({ ...f, impact: v }))} />
        <label>
          {fieldLabel(t('business.prk.owner'))}
          <input type="text" maxLength={160} value={form.ownerName} onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))} required />
        </label>
        <label>
          {optionalLabel(t, 'business.risk.reviewAt')}
          <DateInput value={form.reviewAt} onChange={(e) => setForm((f) => ({ ...f, reviewAt: e.target.value }))} />
        </label>
      </div>
      <label>
        {optionalLabel(t, 'business.prk.mitigation')}
        <textarea id={`prk-mit-${risk.id}`} rows={2} maxLength={1000} value={form.mitigation} onChange={(e) => setForm((f) => ({ ...f, mitigation: e.target.value }))} />
      </label>
      <p className="fin-hint">{t('business.risk.levelPreview', { level: (incident ? 5 : form.probability) * form.impact })}</p>
      <div className="business-form-row">
        {['residualProbability', 'residualImpact'].map((field) => (
          <label key={field}>
            {optionalLabel(t, `business.prk.v2.${field}`)}
            <select value={form[field]} onChange={(e) => setForm((f) => ({ ...f, [field]: e.target.value }))}>
              <option value="">{t('business.prk.v2.none')}</option>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          {optionalLabel(t, 'business.prk.v2.evidence')}
          <input type="text" maxLength={300} value={form.evidence} onChange={(e) => setForm((f) => ({ ...f, evidence: e.target.value }))} />
        </label>
        <label>
          <input type="checkbox" checked={form.blocker} onChange={(e) => setForm((f) => ({ ...f, blocker: e.target.checked }))} /> {t('business.prk.v2.blocker')}
        </label>
      </div>
      <p className="fin-hint">{t('business.prk.v2.hint')}</p>
      <Button type="submit" variant="secondary">
        {t('business.prk.saveRating')}
      </Button>
    </form>
  );
}

function ActionForm({ base, after, onDone }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ label: '', ownerName: '', dueAt: '' });
  const [key] = useState(newIdempotencyKey());
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const body = { label: form.label.trim(), ownerName: form.ownerName.trim(), ...(form.dueAt ? { dueAt: iso(form.dueAt) } : {}) };
        if (await after(() => api.post(`${base}/actions`, body, { idempotencyKey: key }), 'business.prk.actionAdded')) onDone();
      }}
    >
      <div className="business-form-row">
        <label>
          {fieldLabel(t('business.prk.actionLabel'))}
          <input type="text" maxLength={255} value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} required />
        </label>
        <label>
          {fieldLabel(t('business.prk.actionOwner'))}
          <input type="text" maxLength={160} value={form.ownerName} onChange={(e) => setForm((f) => ({ ...f, ownerName: e.target.value }))} required />
        </label>
        <label>
          {optionalLabel(t, 'business.prk.actionDueField')}
          <DateInput value={form.dueAt} onChange={(e) => setForm((f) => ({ ...f, dueAt: e.target.value }))} />
        </label>
      </div>
      <Button type="submit" variant="secondary">
        {t('business.prk.saveAction')}
      </Button>
    </form>
  );
}

function NoteForm({ url, field, label, submit, okKey, after, onDone, long = false }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  return (
    <form
      className="business-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (await after(() => api.post(url, { [field]: text.trim() }), okKey)) onDone();
      }}
    >
      <label>
        {fieldLabel(t(label))}
        <textarea rows={long ? 3 : 2} minLength={3} maxLength={long ? 1000 : 500} value={text} onChange={(e) => setText(e.target.value)} required />
      </label>
      <Button type="submit" variant="secondary">
        {t(submit)}
      </Button>
    </form>
  );
}
