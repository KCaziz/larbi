import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/useAuth.js';
import { useApi } from '../../lib/useApi.js';
import { errorKey } from '../../lib/api.js';
import { accountTypeLabel, typeReached, useAccountTypes } from '../../lib/accountTypes.js';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import '../Pages.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

export default function AccountTypePage() {
  const { t } = useTranslation();
  const { user, updateAccountType } = useAuth();
  const accountTypes = useAccountTypes();
  // R29: the windows the person already works in (their organisations' publics).
  const windows = useApi('/fin/entreprise/organisations?toutes=1');
  const [selected, setSelected] = useState(user.accountType);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus(null);
    setSaving(true);
    try {
      await updateAccountType(selected);
      setStatus({ type: 'success', text: t('account.type.saved') });
    } catch (err) {
      setStatus({ type: 'error', text: t(errorKey(err)) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader icon={BadgeCheck} title={t('account.type.title')} subtitle={t('account.type.intro')} />
      <div className="settings-page">
      <div className="form-card form-card-sm">
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="accountType">{fieldLabel(t('account.type.categoryLabel'))}</label>
            <select
              id="accountType"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              disabled={accountTypes.status !== 'ready'}
            >
              {accountTypes.status !== 'ready' && (
                <option value={user.accountType}>{accountTypeLabel(user.accountType)}</option>
              )}
              {accountTypes.types.filter((type) => typeReached(user, type, windows.data?.organisations ?? [])).map((type) => (
                <option key={type.value} value={type.value}>
                  {accountTypeLabel(type)}
                </option>
              ))}
            </select>
            <small className="form-hint">{t('account.type.otherSpaces')}</small>
            {accountTypes.status === 'error' && (
              <small className="form-hint form-hint-error" role="alert">
                {t('auth.register.accountTypesError')}
              </small>
            )}
          </div>
          {status && (
            <p
              className={`form-status ${status.type === 'error' ? 'form-status-error' : ''}`}
              role={status.type === 'error' ? 'alert' : 'status'}
            >
              {status.text}
            </p>
          )}
          <Button
            type="submit"
            disabled={saving || accountTypes.status !== 'ready' || selected === user.accountType}
          >
            {saving ? t('state.sending') : t('account.type.save')}
          </Button>
        </form>
      </div>
    </div>
    </>
  );
}
