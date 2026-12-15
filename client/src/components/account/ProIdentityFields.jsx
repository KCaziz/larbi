import { useTranslation } from 'react-i18next';
import { RuledInput } from '../fincludia/BusinessFields.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import './ProIdentity.css';
import { LEGAL_FORMS, needsTradeRegister } from './proIdentity.js';
import ActivityProfileFields from './ActivityProfileFields.jsx';

// 2026-12-12 (the client): the identity a professional account gives before it
// reaches its space. Same rules as the server (constants/proIdentity.js): a
// company not created yet gives nothing more; a created one gives its name,
// legal form, NIF, NIS and social security number, and its trade register
// unless its form has none.

export default function ProIdentityFields({ value, onChange, idPrefix = 'identity', cabinet = false, kind = null }) {
  const { t } = useTranslation();
  const set = (key, next) => onChange({ ...value, [key]: next });
  const field = (key) => `${idPrefix}-${key}`;
  const rcRequired = needsTradeRegister(value.legalForm);

  return (
    <>
      <fieldset className="identity-fieldset">
        <legend>{t(cabinet ? 'identity.pro.legendCabinet' : 'identity.pro.legend')}</legend>
        <p className="form-hint">{t('identity.pro.intro')}</p>

        <div className="form-field" role="radiogroup" aria-labelledby={field('created-label')}>
          <span id={field('created-label')} className="identity-label">
            {fieldLabel(t(cabinet ? 'identity.pro.createdQuestionCabinet' : 'identity.pro.createdQuestion'))}
          </span>
          <label className="identity-choice">
            <input type="radio" name={field('created')} id={field('created-yes')} checked={value.companyCreated === true} onChange={() => set('companyCreated', true)} /> {t('identity.pro.createdYes')}
          </label>
          <label className="identity-choice">
            <input type="radio" name={field('created')} id={field('created-no')} checked={value.companyCreated === false} onChange={() => set('companyCreated', false)} /> {t('identity.pro.createdNo')}
          </label>
        </div>

        {value.companyCreated === false && <p className="form-hint">{t('identity.pro.notCreatedNote')}</p>}

        {value.companyCreated === true && (
          <>
            <div className="form-field">
              <label htmlFor={field('companyName')}>{fieldLabel(t(cabinet ? 'identity.pro.cabinetName' : 'identity.pro.companyName'))}</label>
              <input id={field('companyName')} type="text" maxLength={160} autoComplete="organization" value={value.companyName} onChange={(e) => set('companyName', e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor={field('legalForm')}>{fieldLabel(t('identity.pro.legalForm'))}</label>
              <select id={field('legalForm')} value={value.legalForm} onChange={(e) => set('legalForm', e.target.value)}>
                <option value="">{t('identity.pro.chooseForm')}</option>
                {LEGAL_FORMS.map((code) => (
                  <option key={code} value={code}>
                    {t(`identity.legalForms.${code}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor={field('taxId')}>{fieldLabel(t('identity.pro.taxId'))}</label>
              <RuledInput kind="nif" id={field('taxId')} value={value.taxId} onChange={(next) => set('taxId', next)} />
            </div>
            <div className="form-field">
              <label htmlFor={field('statisticalId')}>{fieldLabel(t('identity.pro.statisticalId'))}</label>
              <RuledInput kind="nis" id={field('statisticalId')} value={value.statisticalId} onChange={(next) => set('statisticalId', next)} />
            </div>
            <div className="form-field">
              <label htmlFor={field('socialSecurityNumber')}>{fieldLabel(t('identity.pro.socialSecurityNumber'))}</label>
              <RuledInput kind="ss" id={field('socialSecurityNumber')} value={value.socialSecurityNumber} onChange={(next) => set('socialSecurityNumber', next)} />
              <small className="form-hint">{t('identity.pro.socialSecurityHint')}</small>
            </div>
            <div className="form-field">
              <label htmlFor={field('tradeRegister')}>
                {fieldLabel(t('identity.pro.tradeRegister'))}
                {!rcRequired && <span className="form-hint"> — {t('identity.pro.optional')}</span>}
              </label>
              <RuledInput kind="rc" id={field('tradeRegister')} value={value.tradeRegister} onChange={(next) => set('tradeRegister', next)} />
              {value.legalForm && !rcRequired && <small className="form-hint">{t('identity.pro.noTradeRegister')}</small>}
            </div>
          </>
        )}
      </fieldset>
      {/* R45-B: the activity profile, once the person said whether the company exists. */}
      {value.companyCreated !== null && value.companyCreated !== undefined && (
        <ActivityProfileFields value={value.profile} onChange={(profile) => onChange({ ...value, profile })} kind={kind} created={value.companyCreated} idPrefix={idPrefix} />
      )}
    </>
  );
}
