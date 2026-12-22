import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Circle, ClipboardCheck, Save } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { AdministrativeProgress } from './FreshnessMeasures.jsx';
import './Watch.css';

// R42-04 (2026-12-10): the « Démarches » of the auto-entrepreneur (ECR-0036 registration and status, ECR-0037 the
// activity, ECR-0038 / ECR-0201 the card). FINCLUDIA does not register anyone: the steps are ticked by hand, with
// their date. The official list of activities is not loaded, so the activity stays « déclarée ». The papers
// themselves go to the vault (Documents).

const emptyForm = (data) => ({
  residence: data?.residence ?? '',
  debutLe: data?.debutLe ?? '',
  code: data?.activite?.code ?? '',
  intitule: data?.activite?.intitule ?? '',
  domaine: data?.activite?.domaine ?? '',
  delivreeLe: data?.carte?.delivreeLe ?? '',
  expireLe: data?.carte?.expireLe ?? '',
});

export function AeFormalitiesSection({ can, run, tabs, onOpen }) {
  const { t, i18n } = useTranslation();
  const formalities = useApi('/fin/entreprise/demarches');
  const data = formalities.data;
  const [form, setForm] = useState(() => emptyForm(null));
  useEffect(() => {
    if (data) setForm(emptyForm(data));
  }, [data]);
  if (!data) return null;
  const write = can('formalities.write');
  const set = (field) => (event) => setForm((previous) => ({ ...previous, [field]: event.target.value }));
  const setValue = (field) => (value) => setForm((previous) => ({ ...previous, [field]: typeof value === 'string' ? value : value?.target?.value ?? '' }));
  const tick = (key, done) => run(() => api.put(`/fin/entreprise/demarches/etapes/${key}`, { done }), 'aeFormalities.saved').then((ok) => ok && formalities.reload());
  const save = (event) => {
    event.preventDefault();
    const body = {
      residence: form.residence || null,
      debutLe: form.debutLe || null,
      activite: form.intitule.trim() ? { code: form.code.trim() || null, intitule: form.intitule.trim(), domaine: form.domaine.trim() || null } : null,
      carte: form.delivreeLe || form.expireLe ? { delivreeLe: form.delivreeLe || null, expireLe: form.expireLe || null } : null,
    };
    run(() => api.put('/fin/entreprise/demarches', body), 'aeFormalities.saved').then((ok) => ok && formalities.reload());
  };
  const { carte } = data;
  const day = (value) => formatDate(i18n.language, value);

  return (
    <section className="startup-creation business-journey" aria-labelledby="ae-formalities-title">
      <h2 id="ae-formalities-title">
        <ClipboardCheck size={18} aria-hidden="true" /> {t('aeFormalities.title')}
      </h2>
      <p className="business-blocked-intro">{t('aeFormalities.intro')}</p>

      {carte.statut === 'expiree' && <p className="business-document-warning" role="status">{t('aeFormalities.card.expired', { date: day(carte.expireLe) })}</p>}
      {carte.statut === 'expire_bientot' && <p className="business-document-warning" role="status">{t('aeFormalities.card.soon', { count: carte.joursRestants, date: day(carte.expireLe) })}</p>}
      {carte.statut === 'valide' && <p className="form-status">{t('aeFormalities.card.valid', { date: day(carte.expireLe) })}</p>}

      <h3>{t('aeFormalities.stepsTitle')}</h3>
      <div className="creation-progress" role="progressbar" aria-valuemin={0} aria-valuemax={data.total} aria-valuenow={data.faites} aria-label={t('aeFormalities.progress', { done: data.faites, total: data.total })}>
        <span style={{ inlineSize: `${Math.round((data.faites / data.total) * 100)}%` }} />
      </div>
      <p className="creation-count">{t('aeFormalities.progress', { done: data.faites, total: data.total })}</p>
      {/* R61-4 (MES-0216; CAL-0079): the same progress as a rate, with the notice that it guarantees nothing. */}
      <AdministrativeProgress progression={data.progression} />
      <ol className="creation-steps">
        {data.etapes.map((step) => (
          <li key={step.key} className={step.faiteLe ? 'is-done' : ''}>
            <span className="creation-icon" aria-hidden="true">
              {step.faiteLe ? <CheckCircle2 size={20} /> : <Circle size={20} />}
            </span>
            <div className="creation-body">
              <strong>{t(`aeFormalities.steps.${step.key}.title`)}</strong>
              <p>{t(`aeFormalities.steps.${step.key}.hint`)}</p>
              {step.faiteLe && <p className="fin-hint">{t('aeFormalities.doneOn', { date: day(step.faiteLe) })}</p>}
              <div className="creation-actions">
                {write && (
                  <label className="creation-tick">
                    <input type="checkbox" checked={Boolean(step.faiteLe)} onChange={(e) => tick(step.key, e.target.checked)} /> {fieldLabel(t('aeFormalities.markDone'))}
                  </label>
                )}
                {step.key === 'pieces' && tabs.includes('documents') && (
                  <Button type="button" variant="ghost" onClick={() => onOpen('documents')}>
                    {t('aeFormalities.openDocuments')}
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      <h3>{t('aeFormalities.profileTitle')}</h3>
      <form className="business-form" onSubmit={save}>
        <fieldset disabled={!write} className="business-fieldset">
          <div className="business-form-row">
            <label>
              {fieldLabel(t('aeFormalities.residence'))}
              <select value={form.residence} onChange={set('residence')}>
                <option value="">{t('aeFormalities.notSaid')}</option>
                <option value="resident">{t('aeFormalities.residences.resident')}</option>
                <option value="non_resident">{t('aeFormalities.residences.non_resident')}</option>
              </select>
            </label>
            <label>
              {fieldLabel(t('aeFormalities.startDate'))}
              <DateInput value={form.debutLe} onChange={setValue('debutLe')} />
            </label>
          </div>
          <p className="fin-hint">{t('aeFormalities.activityNotice')}</p>
          <div className="business-form-row">
            <label>
              {fieldLabel(t('aeFormalities.activity'))}
              <input value={form.intitule} onChange={set('intitule')} maxLength={200} />
            </label>
            <label>
              {fieldLabel(t('aeFormalities.activityCode'))}
              <input value={form.code} onChange={set('code')} maxLength={20} />
            </label>
            <label>
              {fieldLabel(t('aeFormalities.activityDomain'))}
              <input value={form.domaine} onChange={set('domaine')} maxLength={120} />
            </label>
          </div>
          {data.activite && <p className="fin-hint">{t('aeFormalities.declared')}</p>}
          <div className="business-form-row">
            <label>
              {fieldLabel(t('aeFormalities.cardIssued'))}
              <DateInput value={form.delivreeLe} onChange={setValue('delivreeLe')} />
            </label>
            <label>
              {fieldLabel(t('aeFormalities.cardExpires'))}
              <DateInput value={form.expireLe} onChange={setValue('expireLe')} />
            </label>
          </div>
          <p className="fin-hint">{t('aeFormalities.cardReminder', { count: data.seuilRappelJours })}</p>
        </fieldset>
        {write && (
          <div className="business-form-actions">
            <Button type="submit" variant="primary">
              <Save size={16} aria-hidden="true" />
              {t('aeFormalities.save')}
            </Button>
          </div>
        )}
      </form>
    </section>
  );
}
