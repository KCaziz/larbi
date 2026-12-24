import { AgeText } from './FreshnessMeasures.jsx';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListChecks } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// test.txt E6 (2026-12-22) — ECR-0317 « Plan des actions ». The actions typed or assigned by the members, and the ones the rules
// raise from the organisation's own figures (cash in tension, a ratio past its limit, a critical risk).

const PATH = '/fin/entreprise/plan-actions';
const PRIORITIES = ['low', 'normal', 'high'];

export function ActionPlanSection({ can, run, onOpen }) {
  const { t } = useTranslation();
  const state = useApi(PATH);
  const data = state.data;
  if (!data) return state.status === 'loading' ? <LoadingState /> : null;
  const write = can('actions.write');
  const after = async (action, okKey) => {
    const ok = await run(action, okKey);
    if (ok) state.reload();
    return ok;
  };
  const k = data.synthese;
  return (
    <section aria-labelledby="actions-title">
      <h2 id="actions-title">
        <ListChecks size={18} aria-hidden="true" /> {t('business.actions.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.actions.intro')}</p>
      {data.collecte && (
        <p className="inv-muted" data-measure="collecte">
          {t('freshness.collected')} <AgeText age={data.collecte} />
        </p>
      )}
      <ul className="prod-kpis">
        <li>
          <span>{t('business.actions.kpi.open')}</span>
          <strong>{k.ouvertes}</strong>
        </li>
        <li className={k.enRetard > 0 ? 'is-alert' : ''}>
          <span>{t('business.actions.kpi.late')}</span>
          <strong>{k.enRetard}</strong>
        </li>
        <li className={k.sansResponsable > 0 ? 'is-alert' : ''}>
          <span>{t('business.actions.kpi.noOwner')}</span>
          <strong>{k.sansResponsable}</strong>
        </li>
      </ul>

      {data.declenchees.length > 0 && (
        <>
          <h3>{t('business.actions.raisedTitle')}</h3>
          <ul className="business-documents" id="actions-raised">
            {data.declenchees.map((r, i) => (
              <li key={`${r.cle}-${i}`} className="business-document is-alert">
                <div>
                  <strong>{t(`business.actions.raised.${r.cle}`, { ...r.params, ratio: r.params.ratio ? t(`business.ratios.names.${r.params.ratio}`) : '' })}</strong>
                </div>
                {onOpen && (
                  <Button type="button" variant="ghost" onClick={() => onOpen(r.onglet)}>
                    {t('business.actions.open')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {data.aucune && <p className="business-hint">{t('business.actions.empty')}</p>}
      <ul className="business-documents" id="actions-list">
        {data.actions.map((a) => (
          <ActionRow key={`${a.id}-${a.version}`} action={a} write={write} after={after} members={data.membres} />
        ))}
      </ul>
      {write && <ActionForm members={data.membres} after={after} />}
    </section>
  );
}

function ActionRow({ action, write, after, members }) {
  const { t } = useTranslation();
  const [outcome, setOutcome] = useState('');
  const finish = (status) => after(() => api.put(`${PATH}/${action.id}`, { version: action.version, status, outcome: outcome.trim() }), 'business.actions.updated');
  return (
    <li className={`business-document${action.enRetard ? ' is-alert' : ''}`}>
      <div>
        <strong>{action.titre}</strong> — {t(`business.actions.status.${action.statut}`)} · {t(`business.actions.priorities.${action.priorite}`)}
        {action.detail && <p>{action.detail}</p>}
        <p className="business-muted">
          {action.responsable ? action.responsable.nom : t('business.actions.noOwner')}
          {action.echeance ? ` · ${t('business.actions.due', { date: action.echeance })}` : ''}
          {action.enRetard ? ` · ${t('business.actions.lateTag')}` : ''}
        </p>
        {action.resultat && <p className="business-muted">{action.resultat}</p>}
      </div>
      {write && action.statut === 'open' && (
        <form
          className="business-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (outcome.trim()) finish('done');
          }}
        >
          <label>
            {fieldLabel(t('business.actions.outcome'))}
            <input maxLength={300} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
          </label>
          <Button type="submit" variant="secondary" disabled={!outcome.trim()}>
            {t('business.actions.markDone')}
          </Button>
          <Button type="button" variant="ghost" disabled={!outcome.trim()} onClick={() => finish('cancelled')}>
            {t('business.actions.cancel')}
          </Button>
          {!action.responsable && members.length > 0 && (
            <select aria-label={t('business.actions.assign')} defaultValue="" onChange={(e) => e.target.value && after(() => api.put(`${PATH}/${action.id}`, { version: action.version, ownerUserId: e.target.value }), 'business.actions.updated')}>
              <option value="">{t('business.actions.assign')}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom}
                </option>
              ))}
            </select>
          )}
        </form>
      )}
    </li>
  );
}

function ActionForm({ members, after }) {
  const { t } = useTranslation();
  const blank = { title: '', detail: '', owner: '', dueAt: '', priority: 'normal' };
  const [form, setForm] = useState(blank);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));
  return (
    <details className="business-form-details">
      <summary>{t('business.actions.add')}</summary>
      <form
        className="business-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = { title: form.title.trim(), priority: form.priority, ...(form.detail.trim() && { detail: form.detail.trim() }), ...(form.owner && { ownerUserId: form.owner }), ...(form.dueAt && { dueAt: form.dueAt }) };
          if (await after(() => api.post(PATH, body, { idempotencyKey: newIdempotencyKey() }), 'business.actions.saved')) setForm(blank);
        }}
      >
        <label>
          {fieldLabel(t('business.actions.f.title'))}
          <input id="act-title" required maxLength={200} value={form.title} onChange={set('title')} />
        </label>
        <label>
          {fieldLabel(`${t('business.actions.f.detail')} (${t('business.prod.optional')})`)}
          <input maxLength={500} value={form.detail} onChange={set('detail')} />
        </label>
        <div className="business-form-row">
          <label>
            {fieldLabel(`${t('business.actions.f.owner')} (${t('business.prod.optional')})`)}
            <select id="act-owner" value={form.owner} onChange={set('owner')}>
              <option value="">{t('business.actions.noOwner')}</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom}
                </option>
              ))}
            </select>
          </label>
          <label>
            {fieldLabel(`${t('business.actions.f.due')} (${t('business.prod.optional')})`)}
            <DateInput value={form.dueAt} onChange={set('dueAt')} />
          </label>
          <label>
            {fieldLabel(t('business.actions.f.priority'))}
            <select value={form.priority} onChange={set('priority')}>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`business.actions.priorities.${p}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Button type="submit">{t('business.actions.save')}</Button>
      </form>
    </details>
  );
}
