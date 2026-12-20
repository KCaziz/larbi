import { useTranslation } from 'react-i18next';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { WILAYAS } from '../../lib/wilayas.js';
import { ACCOUNTING_REGIMES, ACTIVITY_NATURES, AE_STATUSES, CASNOS_STATUSES, DIASPORA_PROJECTS, FIRM_KINDS, HOLDER_SOCIAL, PROFILE_OF_KIND, PROFILE_REGIMES, RESIDENCES, STARTUP_STAGES, TRADE_FLOWS, VAT_STATUSES } from './activityProfile.js';

// R45-B (2026-12-15): « l'ensemble des informations pour chaque public cible » — the référentiel's « Dossier entité »
// asked at registration: residence, activity, turnover, staff, social status of the holder, regime, start date, then
// what the account's public adds (activityProfile.js). Shown inside the professional identity (ProIdentityFields).

const CHOICES = {
  activityNature: ACTIVITY_NATURES,
  holderSocial: HOLDER_SOCIAL,
  taxRegime: PROFILE_REGIMES,
  vatStatus: VAT_STATUSES,
  accountingRegime: ACCOUNTING_REGIMES,
  stage: STARTUP_STAGES,
  tradeFlow: TRADE_FLOWS,
  projectKind: DIASPORA_PROJECTS,
  firmKind: FIRM_KINDS,
  aeStatus: AE_STATUSES,
  casnosStatus: CASNOS_STATUSES,
};
const TEXTS = { profession: 100, orderNumber: 40, aeCard: 40, microImportCard: 40, mainCountries: 200, residenceCountry: 60, activityCode: 20 };
const CHECKS = ['innovativeLabel', 'startupLabel', 'startupLabelRenewed'];
const HINTS = ['aeStatus', 'casnosStatus', 'activityCode', 'annualRevenue', 'headcount', 'holderSocial', 'taxRegime', 'vatStatus', 'accountingRegime', 'aeCard', 'microImportCard', 'mainCountries', 'orderNumber'];

/** Whether this kind of account has questions of its own (the « specific » step). */
export const hasSpecificFields = (kind) => {
  const own = PROFILE_OF_KIND[kind] ?? {};
  return [...(own.required ?? []), ...(own.requiredCreated ?? []), ...(own.optional ?? [])].length > 0;
};

// 2026-12-20 (the client): « le formulaire est trop gros, découpe-le en thèmes » — `part` shows one theme only:
// 'activity' (residence and activity), 'figures' (figures, social, regimes), 'specific' (what the public adds);
// without it, everything (the old single form).
export default function ActivityProfileFields({ value = {}, onChange, kind, created, idPrefix = 'identity', part = null }) {
  const { t } = useTranslation();
  const set = (key, next) => onChange({ ...value, [key]: next });
  const id = (key) => `${idPrefix}-profile-${key}`;
  const own = PROFILE_OF_KIND[kind] ?? {};
  const optional = new Set(['activityCode', 'taxRegime', 'vatStatus', 'accountingRegime', 'startedAt', ...(own.optional ?? []), ...(created ? [] : (own.requiredCreated ?? []))]);
  const label = (key) => (
    <label htmlFor={id(key)}>
      <span className="label-text">
        {fieldLabel(t(`identity.profile.fields.${key}${key === 'annualRevenue' && !created ? 'Planned' : ''}`))}
        {optional.has(key) && <span className="label-tag">{t('identity.pro.optional')}</span>}
      </span>
    </label>
  );
  const hint = (key) => (HINTS.includes(key) ? <small className="form-hint">{t(`identity.profile.hints.${key}`)}</small> : null);

  const field = (key) => {
    if (CHOICES[key])
      return (
        <div className="form-field" key={key}>
          {label(key)}
          <select id={id(key)} value={value[key] ?? ''} onChange={(e) => set(key, e.target.value || undefined)}>
            <option value="">{t('identity.profile.choose')}</option>
            {CHOICES[key].map((option) => (
              <option key={option} value={option}>
                {t(`identity.profile.options.${key}.${option}`)}
              </option>
            ))}
          </select>
          {hint(key)}
        </div>
      );
    if (CHECKS.includes(key))
      return (
        <div className="form-field" key={key}>
          <label className="identity-choice">
            <input id={id(key)} type="checkbox" checked={value[key] === true} onChange={(e) => set(key, e.target.checked)} /> {t(`identity.profile.fields.${key}`)}
          </label>
        </div>
      );
    if (key === 'wilaya')
      return (
        <div className="form-field" key={key}>
          {label(key)}
          <select id={id(key)} value={value.wilaya ?? ''} onChange={(e) => set('wilaya', e.target.value || undefined)}>
            <option value="">{t('identity.profile.choose')}</option>
            {WILAYAS.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </div>
      );
    if (key === 'annualRevenue' || key === 'headcount')
      return (
        <div className="form-field" key={key}>
          {label(key)}
          <input id={id(key)} type="number" inputMode="numeric" min="0" step="1" value={value[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
          {hint(key)}
        </div>
      );
    if (key === 'startedAt' || key === 'startupLabelAt' || key === 'aeCardAt' || key === 'aeCardEndAt')
      return (
        <div className="form-field" key={key}>
          {label(key)}
          <input id={id(key)} type="date" value={value[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
        </div>
      );
    return (
      <div className="form-field" key={key}>
        {label(key)}
        <input id={id(key)} type="text" maxLength={TEXTS[key]} value={value[key] ?? ''} onChange={(e) => set(key, e.target.value)} />
        {hint(key)}
      </div>
    );
  };

  // The order of the référentiel's qualification: person and residence, activity, figures, social, regime.
  const activity = [...(value.residence === 'resident' ? ['wilaya'] : value.residence === 'non_resident' ? ['residenceCountry'] : []), 'activityNature', 'activityCode', ...(created ? ['startedAt'] : [])];
  const figures = ['annualRevenue', 'headcount', 'holderSocial', 'taxRegime', 'vatStatus', 'accountingRegime'];
  const common = [...activity, ...figures];
  const specific = [...(own.required ?? []), ...(own.requiredCreated ?? []), ...(own.optional ?? [])].filter((key) => (key !== 'startupLabelAt' && key !== 'startupLabelRenewed') || value.startupLabel === true);

  const residence = (
    <div className="form-field" role="radiogroup" id={id('residence')} aria-labelledby={id('residence-label')}>
      <span id={id('residence-label')} className="identity-label">
        {fieldLabel(t('identity.profile.fields.residence'))}
      </span>
      {RESIDENCES.map((option) => (
        <label className="identity-choice" key={option}>
          <input type="radio" name={id('residence')} id={id(`residence-${option}`)} checked={value.residence === option} onChange={() => set('residence', option)} /> {t(`identity.profile.options.residence.${option}`)}
        </label>
      ))}
    </div>
  );
  if (part === 'activity')
    return (
      <fieldset className="identity-fieldset">
        <legend>{t('identity.steps.activity')}</legend>
        <p className="form-hint">{t('identity.profile.intro')}</p>
        {residence}
        {activity.map(field)}
      </fieldset>
    );
  if (part === 'figures')
    return (
      <fieldset className="identity-fieldset">
        <legend>{t('identity.steps.figures')}</legend>
        {figures.map(field)}
      </fieldset>
    );
  if (part === 'specific')
    return (
      <fieldset className="identity-fieldset">
        <legend>{t(`identity.profile.kinds.${kind}`)}</legend>
        {specific.map(field)}
      </fieldset>
    );

  return (
    <fieldset className="identity-fieldset">
      <legend>{t('identity.profile.legend')}</legend>
      <p className="form-hint">{t('identity.profile.intro')}</p>
      <div className="form-field" role="radiogroup" id={id('residence')} aria-labelledby={id('residence-label')}>
        <span id={id('residence-label')} className="identity-label">
          {fieldLabel(t('identity.profile.fields.residence'))}
        </span>
        {RESIDENCES.map((option) => (
          <label className="identity-choice" key={option}>
            <input type="radio" name={id('residence')} id={id(`residence-${option}`)} checked={value.residence === option} onChange={() => set('residence', option)} /> {t(`identity.profile.options.residence.${option}`)}
          </label>
        ))}
      </div>
      {common.map(field)}
      {specific.length > 0 && (
        <>
          <p className="identity-label">{t(`identity.profile.kinds.${kind}`)}</p>
          {specific.map(field)}
        </>
      )}
    </fieldset>
  );
}
