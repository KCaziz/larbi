import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ListChecks, Pencil, Save, X } from 'lucide-react';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { useReferenceBase } from '../../lib/useToolsBase.js';
import Button from '../../components/ui/Button.jsx';
import { ChecklistActionText } from '../outils/ReferentielPage.jsx';
import { useReferentiel } from '../outils/referentielData.js';
import { PublicRegimeFacts } from '../outils/RegimeGuide.jsx';
import '../outils/FiscalSocial.css';
import './Watch.css';

// R44-07 (2026-12-12): the operational checklists of the client's « Référentiel Algérie 2026 » (tabs Checklists
// and Suivi), kept on the company file. The organisation retains one or more publics of the référentiel (a
// company may be a PME, a startup and an exporter at once); each action is « À faire », done, or N/A with its
// reason, and the progress is done / applicable, as in the workbook. Read by every member, kept by the holder.

const STATES = ['a_faire', 'fait', 'na'];

// 2026-12-20 (the client: « pour la checklist, retenir juste le public cible, ne pas étaler la base de données »): an
// organisation with a public keeps the public of its space and only the legal forms of that public.
export function ReferentielChecklistSection({ canWrite, taxHref = null, locked = false }) {
  const { t, i18n } = useTranslation();
  const referenceBase = useReferenceBase();
  const checklist = useApi('/fin/entreprise/checklist');
  const { data: ref } = useReferentiel();
  const [editing, setEditing] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [message, setMessage] = useState(null);
  const view = checklist.data;
  if (!view || !ref) return null;

  const publicRow = (key) => ref.publics.find((row) => row.id === key);
  const nameOf = (key) => publicRow(key)?.name ?? key;
  const send = async (call, okKey) => {
    setMessage(null);
    try {
      checklist.setData(await call());
      setMessage({ kind: 'ok', text: t(okKey) });
      return true;
    } catch (err) {
      setMessage({ kind: 'error', text: t(errorKey(err, { 422: 'referentielChecklist.naNeedsReason' })) });
      return false;
    }
  };
  const savePublics = async (event) => {
    event.preventDefault();
    if (await send(() => api.put('/fin/entreprise/checklist/publics', { publics: editing }), 'referentielChecklist.publicsSaved')) setEditing(null);
  };
  const setState = (id, etat) => {
    // N/A asks for its reason first (« N/A si non applicable, avec motif »).
    if (etat === 'na') return setDrafts((previous) => ({ ...previous, [id]: previous[id] ?? '' }));
    setDrafts(({ [id]: _dropped, ...rest }) => rest);
    return send(() => api.put(`/fin/entreprise/checklist/actions/${id}`, { etat }), 'referentielChecklist.saved');
  };
  const saveNa = async (event, id) => {
    event.preventDefault();
    if (await send(() => api.put(`/fin/entreprise/checklist/actions/${id}`, { etat: 'na', note: drafts[id] }), 'referentielChecklist.saved')) {
      setDrafts(({ [id]: _dropped, ...rest }) => rest);
    }
  };
  const saveForm = (forme) => send(() => api.put('/fin/entreprise/checklist/forme', { forme: forme || null }), 'referentielChecklist.form.saved');
  const form = view.forme ? ref.forms.find((row) => row.id === view.forme) : null;
  const allowedForms = new Set(view.publics.flatMap((key) => publicRow(key)?.formIds ?? []));
  const formChoices = locked && allowedForms.size ? ref.forms.filter((row) => allowedForms.has(row.id) || row.id === view.forme) : ref.forms;
  const toggle = (key) => setEditing((previous) => (previous.includes(key) ? previous.filter((item) => item !== key) : [...previous, key]));

  // One tracked line: an action of a public or a creation step of the form, « À faire », done or N/A with its reason.
  const actionRow = (action, text) => {
    const entry = view.actions[action.id];
    const etat = action.id in drafts ? 'na' : (entry?.etat ?? 'a_faire');
    return (
      <li key={action.id} className={`referentiel-action is-${entry?.etat ?? 'a_faire'}`}>
        <div className="referentiel-action-text">
          <span className="activities-code">{action.id}</span> {text}
          {entry && (
            <p className="fin-hint">
              {t(`referentielChecklist.states.${entry.etat}`)} — {formatDate(i18n.language, entry.le)}
              {entry.note && ` — ${t('referentielChecklist.reason')} ${entry.note}`}
            </p>
          )}
        </div>
        {canWrite && (
          <div className="referentiel-action-state">
            <label>
              <span className="sr-only">{t('referentielChecklist.stateOf', { id: action.id })}</span>
              <select id={`chk-${action.id}`} value={etat} onChange={(event) => setState(action.id, event.target.value)}>
                {STATES.map((key) => (
                  <option key={key} value={key}>
                    {t(`referentielChecklist.states.${key}`)}
                  </option>
                ))}
              </select>
            </label>
            {action.id in drafts && (
              <form className="referentiel-na" onSubmit={(event) => saveNa(event, action.id)}>
                <label>
                  {fieldLabel(t('referentielChecklist.reasonLabel'))}
                  <input id={`chk-na-${action.id}`} value={drafts[action.id]} maxLength={300} required onChange={(event) => setDrafts((previous) => ({ ...previous, [action.id]: event.target.value }))} />
                </label>
                <Button type="submit" variant="primary" disabled={!drafts[action.id].trim()}>
                  {t('referentielChecklist.saveNa')}
                </Button>
              </form>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <section className="startup-creation business-journey referentiel-tracker" aria-labelledby="referentiel-checklist-title">
      <h2 id="referentiel-checklist-title">
        <ListChecks size={18} aria-hidden="true" /> {t('referentielChecklist.title')}
      </h2>
      <p className="business-blocked-intro">
        {t('referentielChecklist.intro')} <Link to={`${referenceBase}/publics`}>{t('referentielChecklist.openReferentiel')}</Link>
      </p>

      {editing === null ? (
        <div className="referentiel-publics">
          <p>
            <strong>{fieldLabel(t('referentielChecklist.publics'))}</strong> {view.publics.map(nameOf).join(' · ') || t('referentielChecklist.none')}
          </p>
          {view.parDefaut && view.publics.length > 0 && <p className="fin-hint">{t('referentielChecklist.defaultHint')}</p>}
          {canWrite && !locked && (
            <Button type="button" variant="ghost" onClick={() => setEditing(view.publics)}>
              <Pencil size={16} aria-hidden="true" /> {t('referentielChecklist.choose')}
            </Button>
          )}
        </div>
      ) : (
        <form className="business-form" onSubmit={savePublics}>
          <fieldset className="business-fieldset">
            <legend>{t('referentielChecklist.chooseLegend', { count: 6 })}</legend>
            <div className="referentiel-choice">
              {ref.publics.map((row) => (
                <label key={row.id} className="creation-tick">
                  <input type="checkbox" checked={editing.includes(row.id)} disabled={!editing.includes(row.id) && editing.length >= 6} onChange={() => toggle(row.id)} /> {row.id} — {row.name}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="business-form-actions">
            <Button type="submit" variant="primary" disabled={editing.length === 0}>
              <Save size={16} aria-hidden="true" /> {t('referentielChecklist.savePublics')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
              <X size={16} aria-hidden="true" /> {t('referentielChecklist.cancel')}
            </Button>
          </div>
        </form>
      )}

      {message && (
        <p className={message.kind === 'error' ? 'form-error' : 'form-status'} role={message.kind === 'error' ? 'alert' : 'status'}>
          {message.text}
        </p>
      )}

      {/* test.txt D4: the legal form of the référentiel — its creation steps, tracked, and its obligations after creation. */}
      <div className="referentiel-public-block" id="referentiel-form">
        <h3>{t('referentielChecklist.form.title')}</h3>
        {canWrite ? (
          <label className="referentiel-form-choice">
            {fieldLabel(t('referentielChecklist.form.label'))}
            <select id="referentiel-form-select" value={view.forme ?? ''} onChange={(event) => saveForm(event.target.value)}>
              <option value="">{t('referentielChecklist.form.none')}</option>
              {formChoices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.id} — {row.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>
            <strong>{fieldLabel(t('referentielChecklist.form.label'))}</strong> {form ? `${form.id} — ${form.name}` : t('referentielChecklist.form.none')}
          </p>
        )}
        {view.formeParDefaut && <p className="fin-hint">{t('referentielChecklist.form.defaultHint')}</p>}
        {form && (
          <>
            <dl className="referentiel-facts">
              <dt>{t('referentielChecklist.form.tax')}</dt>
              <dd>{form.tax}</dd>
              <dt>{t('referentielChecklist.form.after')}</dt>
              <dd id="referentiel-form-after">{form.after}</dd>
            </dl>
            {!view.regime.coherent && (
              <p className="form-error" role="alert" id="referentiel-form-regime">
                {t('referentielChecklist.form.regimeMismatch', {
                  declared: t(`tax.regimes.${view.regime.declare}`),
                  expected: view.regime.attendus.map((key) => t(`tax.regimes.${key}`)).join(t('referentielChecklist.form.or')),
                })}{' '}
                {taxHref && <Link to={taxHref}>{t('referentielChecklist.form.openTax')}</Link>}
              </p>
            )}
            {view.regime.coherent && !view.regime.declare && (
              <p className="fin-hint" id="referentiel-form-noregime">
                {t('referentielChecklist.form.noRegime')} {taxHref && <Link to={taxHref}>{t('referentielChecklist.form.openTax')}</Link>}
              </p>
            )}
            {view.suiviForme && (
              <>
                <div className="creation-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={view.suiviForme.avancement} aria-label={t('referentielChecklist.form.progress', view.suiviForme)}>
                  <span style={{ inlineSize: `${view.suiviForme.avancement}%` }} />
                </div>
                <p className="creation-count">{t('referentielChecklist.form.progress', view.suiviForme)}</p>
              </>
            )}
            <ol className="referentiel-actions referentiel-actions-tracked">
              {form.steps.map((step) =>
                actionRow(
                  { id: `${form.id}-${step.n}` },
                  <>
                    {step.action} <span className="fin-hint">{t('referentielChecklist.form.proof', { proof: step.proof })}</span>
                  </>,
                ),
              )}
            </ol>
          </>
        )}
        {!locked && (
          <p className="fin-hint">
            <Link to={`${referenceBase}/formes`}>{t('referentielChecklist.form.openForms')}</Link>
          </p>
        )}
      </div>

      {view.suivi.map((progress) => (
        <div key={progress.public} className="referentiel-public-block">
          <h3>
            {progress.public} — {nameOf(progress.public)}
          </h3>
          {/* R45-E: what the référentiel says of its tax regime and of its social contributions. */}
          <dl className="referentiel-facts">
            <PublicRegimeFacts publicId={progress.public} />
            {/* test.txt D4: the public's path and its obligations, as the référentiel states them. */}
            {publicRow(progress.public)?.creation && (
              <>
                <dt>{t('referentielChecklist.publicPath')}</dt>
                <dd>{publicRow(progress.public).creation}</dd>
              </>
            )}
            {publicRow(progress.public)?.obligations && (
              <>
                <dt>{t('referentielChecklist.publicObligations')}</dt>
                <dd>{publicRow(progress.public).obligations}</dd>
              </>
            )}
          </dl>
          <div className="creation-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.avancement} aria-label={t('referentielChecklist.progress', progress)}>
            <span style={{ inlineSize: `${progress.avancement}%` }} />
          </div>
          <p className="creation-count">{t('referentielChecklist.progress', progress)}</p>
          <ol className="referentiel-actions referentiel-actions-tracked">
            {(ref.checklists[progress.public] ?? []).map((action) => actionRow(action, <ChecklistActionText action={action} />))}
          </ol>
        </div>
      ))}
    </section>
  );
}
