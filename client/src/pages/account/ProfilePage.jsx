import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Mail, SlidersHorizontal, Tag, UserRound } from 'lucide-react';
import { useAuth } from '../../auth/useAuth.js';
import { useApi } from '../../lib/useApi.js';
import { ApiError, api, errorKey } from '../../lib/api.js';
import { accountTypeLabel, typeReached, useAccountTypes } from '../../lib/accountTypes.js';
import Button from '../../components/ui/Button.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import '../Pages.css';
import '../../components/account/ProIdentity.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

const fields = [
  { key: 'name', icon: UserRound, tone: 'tone-primary' },
  { key: 'email', icon: Mail, tone: 'tone-blue' },
  { key: 'accountType', icon: Tag, tone: 'tone-brass' },
  { key: 'accessLevel', icon: SlidersHorizontal, tone: 'tone-green' },
];

function Status({ status }) {
  if (!status) return null;
  return (
    <p className={`form-status ${status.type === 'error' ? 'form-status-error' : ''}`} role={status.type === 'error' ? 'alert' : 'status'}>
      {status.text}
    </p>
  );
}

const failureKey = (err) => {
  if (err instanceof ApiError && err.status === 409) return 'account.profile.edit.emailTaken';
  if (err instanceof ApiError && err.status === 403) return 'account.profile.edit.wrongPassword';
  return errorKey(err);
};

// Name, e-mail (which asks for the current password) and account type. The
// server checks everything again; nothing here is a protection.
function EditProfile() {
  const { t } = useTranslation();
  const { user, updateProfile } = useAuth();
  const accountTypes = useAccountTypes();
  // R29: the windows the person already works in (their organisations' publics).
  const windows = useApi('/fin/entreprise/organisations?toutes=1');
  const [form, setForm] = useState({ firstName: user.firstName ?? '', lastName: user.lastName ?? '', email: user.email, accountType: user.accountType, currentPassword: '' });
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const emailChanged = form.email.trim().toLowerCase() !== user.email;
  const changed = form.firstName.trim() !== (user.firstName ?? '') || form.lastName.trim() !== (user.lastName ?? '') || emailChanged || form.accountType !== user.accountType;
  const set = (event) => setForm((f) => ({ ...f, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()) return setStatus({ type: 'error', text: t('account.profile.edit.required') });
    if (emailChanged && !form.currentPassword) return setStatus({ type: 'error', text: t('account.profile.edit.passwordNeeded') });
    setStatus(null);
    setSaving(true);
    try {
      // 2026-12-12: first and last name (the server keeps the full name in step).
      const payload = { firstName: form.firstName.trim(), lastName: form.lastName.trim(), accountType: form.accountType };
      if (emailChanged) Object.assign(payload, { email: form.email.trim(), currentPassword: form.currentPassword });
      await updateProfile(payload);
      setForm((f) => ({ ...f, currentPassword: '' }));
      setStatus({ type: 'success', text: t('account.profile.edit.saved') });
    } catch (err) {
      setStatus({ type: 'error', text: t(failureKey(err)) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <details className="form-card form-card-sm account-edit account-toggle">
      <summary>
        <h3>{t('account.profile.edit.title')}</h3>
        <ChevronDown className="account-toggle-chevron" size={18} strokeWidth={1.9} aria-hidden="true" />
      </summary>
      <form className="form-stack" onSubmit={submit} noValidate>
        <div className="form-row-2">
          <div className="form-field">
            <label htmlFor="p-firstName">{fieldLabel(t('auth.register.firstNameLabel'))}</label>
            <input id="p-firstName" name="firstName" maxLength={60} value={form.firstName} onChange={set} autoComplete="given-name" />
          </div>
          <div className="form-field">
            <label htmlFor="p-lastName">{fieldLabel(t('auth.register.lastNameLabel'))}</label>
            <input id="p-lastName" name="lastName" maxLength={60} value={form.lastName} onChange={set} autoComplete="family-name" />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="p-email">{fieldLabel(t('account.profile.fields.email'))}</label>
          <input id="p-email" name="email" type="email" maxLength={254} value={form.email} onChange={set} autoComplete="email" />
        </div>
        {emailChanged && (
          <div className="form-field">
            <label htmlFor="p-current">{fieldLabel(t('account.profile.edit.currentPassword'))}</label>
            <input id="p-current" name="currentPassword" type="password" maxLength={72} value={form.currentPassword} onChange={set} autoComplete="current-password" />
            <small className="form-hint">{t('account.profile.edit.emailHint')}</small>
          </div>
        )}
        <div className="form-field">
          <label htmlFor="p-type">{fieldLabel(t('account.profile.fields.accountType'))}</label>
          <select id="p-type" name="accountType" value={form.accountType} onChange={set} disabled={accountTypes.status !== 'ready'}>
            {accountTypes.status !== 'ready' && <option value={user.accountType}>{accountTypeLabel(user.accountType)}</option>}
            {accountTypes.types.filter((type) => typeReached(user, type, windows.data?.organisations ?? [])).map((type) => (
              <option key={type.value} value={type.value}>
                {accountTypeLabel(type)}
              </option>
            ))}
          </select>
        </div>
        <Status status={status} />
        <Button type="submit" disabled={saving || !changed}>
          {saving ? t('state.sending') : t('account.profile.edit.save')}
        </Button>
      </form>
    </details>
  );
}

function ChangePassword() {
  const { t } = useTranslation();
  const { changePassword } = useAuth();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (event) => setForm((f) => ({ ...f, [event.target.name]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    if (!form.currentPassword || !form.newPassword) return setStatus({ type: 'error', text: t('account.profile.edit.required') });
    if (form.newPassword.length < 8) return setStatus({ type: 'error', text: t('account.profile.password.tooShort') });
    if (form.newPassword !== form.confirm) return setStatus({ type: 'error', text: t('account.profile.password.mismatch') });
    setStatus(null);
    setSaving(true);
    try {
      await changePassword(form.currentPassword, form.newPassword);
      setForm({ currentPassword: '', newPassword: '', confirm: '' });
      setStatus({ type: 'success', text: t('account.profile.password.saved') });
    } catch (err) {
      setStatus({ type: 'error', text: t(failureKey(err)) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <details className="form-card form-card-sm account-edit account-toggle">
      <summary>
        <h3>{t('account.profile.password.title')}</h3>
        <ChevronDown className="account-toggle-chevron" size={18} strokeWidth={1.9} aria-hidden="true" />
      </summary>
      <form className="form-stack" onSubmit={submit} noValidate>
        <div className="form-field">
          <label htmlFor="pw-current">{fieldLabel(t('account.profile.edit.currentPassword'))}</label>
          <input id="pw-current" name="currentPassword" type="password" maxLength={72} value={form.currentPassword} onChange={set} autoComplete="current-password" />
        </div>
        <div className="form-field">
          <label htmlFor="pw-new">{fieldLabel(t('account.profile.password.new'))}</label>
          <input id="pw-new" name="newPassword" type="password" maxLength={72} value={form.newPassword} onChange={set} autoComplete="new-password" />
          <small className="form-hint">{t('account.profile.password.hint')}</small>
        </div>
        <div className="form-field">
          <label htmlFor="pw-confirm">{fieldLabel(t('account.profile.password.confirm'))}</label>
          <input id="pw-confirm" name="confirm" type="password" maxLength={72} value={form.confirm} onChange={set} autoComplete="new-password" />
        </div>
        <Status status={status} />
        <Button type="submit" disabled={saving}>
          {saving ? t('state.sending') : t('account.profile.password.save')}
        </Button>
      </form>
    </details>
  );
}

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  // R27: the account type's name, never its code (« startup-creation »).
  const accountTypes = useAccountTypes();
  const ownType = accountTypes.types.find((type) => type.value === user.accountType);
  const values = {
    name: user.name,
    email: user.email,
    accountType: ownType ? accountTypeLabel(ownType) : accountTypes.status === 'loading' ? '…' : accountTypeLabel(user.accountType),
    accessLevel: t(`accountTypes.${user.accessLevel}`),
  };

  return (
    <>
      <PageHeader icon={UserRound} title={t('account.profile.title')} subtitle={t('account.profile.intro')} />
      <div className="settings-page">
      <div className="skeleton-grid">
        {fields.map((field) => {
          const Icon = field.icon;
          return (
            <div className={`skeleton-item ${field.tone}`} key={field.key}>
              <span className="icon-badge" aria-hidden="true">
                <Icon size={22} strokeWidth={1.6} />
              </span>
              <div>
                <div className="label">{t(`account.profile.fields.${field.key}`)}</div>
                <div className="value">{values[field.key]}</div>
              </div>
            </div>
          );
        })}
      </div>
      <EditProfile />
      <ChangePassword />
      <TwoFactor />
    </div>
    </>
  );
}

/** complement 3: two-factor sign-in with an authenticator app (one-time codes). */
function TwoFactor() {
  const { t } = useTranslation();
  const { user, refresh } = useAuth();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState(null);
  const fail = (err) => {
    const reason = err instanceof ApiError ? err.details?.reason : null;
    const known = { mfaInvalid: 'account.profile.mfa.invalid', wrongPassword: 'account.profile.mfa.wrongPassword', mfaRequiredByFirm: 'account.profile.mfa.requiredByFirm' };
    setStatus({ type: 'error', text: t(known[reason] ?? errorKey(err)) });
  };
  const act = async (call, okKey) => {
    setStatus(null);
    try {
      await call();
      setCode('');
      setPassword('');
      setSetup(null);
      await refresh?.();
      setStatus({ type: 'success', text: t(okKey) });
    } catch (err) {
      fail(err);
    }
  };
  return (
    <details className="form-card form-card-sm account-edit account-toggle" id="account-mfa">
      <summary>
        <h3>{t('account.profile.mfa.title')}</h3>
        <ChevronDown className="account-toggle-chevron" size={18} strokeWidth={1.9} aria-hidden="true" />
      </summary>
      <p className="form-hint" id="account-mfa-state" data-mfa={user.mfa ? 'on' : 'off'}>
        {user.mfa ? t('account.profile.mfa.on') : t('account.profile.mfa.off')}
      </p>
      {!user.mfa && !setup && (
        <Button
          type="button"
          id="account-mfa-start"
          onClick={async () => {
            setStatus(null);
            try {
              setSetup(await api.post('/auth/mfa/preparer', {}));
            } catch (err) {
              fail(err);
            }
          }}
        >
          {t('account.profile.mfa.start')}
        </Button>
      )}
      {!user.mfa && setup && (
        <form className="form-stack" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/auth/mfa/activer', { code: code.trim() }), 'account.profile.mfa.enabled'); }} noValidate>
          <p>{t('account.profile.mfa.step1')}</p>
          <p>
            <code id="account-mfa-secret">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
          </p>
          <p className="form-hint">
            <a href={setup.uri}>{t('account.profile.mfa.openApp')}</a>
          </p>
          <div className="form-field">
            <label htmlFor="mfa-code">{fieldLabel(t('account.profile.mfa.code'))}</label>
            <input id="mfa-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <Button type="submit">{t('account.profile.mfa.enable')}</Button>
        </form>
      )}
      {user.mfa && (
        <form className="form-stack" onSubmit={(e) => { e.preventDefault(); act(() => api.post('/auth/mfa/desactiver', { password, code: code.trim() }), 'account.profile.mfa.disabled'); }} noValidate>
          <div className="form-field">
            <label htmlFor="mfa-off-password">{fieldLabel(t('account.profile.edit.currentPassword'))}</label>
            <input id="mfa-off-password" type="password" maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </div>
          <div className="form-field">
            <label htmlFor="mfa-off-code">{fieldLabel(t('account.profile.mfa.code'))}</label>
            <input id="mfa-off-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <Button type="submit" variant="secondary">{t('account.profile.mfa.disable')}</Button>
        </form>
      )}
      <Status status={status} />
    </details>
  );
}
