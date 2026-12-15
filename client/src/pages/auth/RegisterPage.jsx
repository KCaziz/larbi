import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/useAuth.js';
import { ApiError, errorKey } from '../../lib/api.js';
import { accountTypeLabel, useAccountTypes } from '../../lib/accountTypes.js';
import AuthAside from '../../components/layout/AuthAside.jsx';
import { PUBLIC_OF_ACCOUNT_TYPE, SPACES, homeAfterSignIn } from '../../config/spaces.js';
import Button from '../../components/ui/Button.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import ProIdentityFields from '../../components/account/ProIdentityFields.jsx';
import { PRO_IDENTITY_SPACES, emptyIdentity, identityBody, missingIdentityFields } from '../../components/account/proIdentity.js';
import { profileKindOf } from '../../components/account/activityProfile.js';

const initialForm = { firstName: '', lastName: '', email: '', password: '', accountType: '' };

export default function RegisterPage() {
  const { t } = useTranslation();
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.register.title'), t('seo.pages.register.description'));
  const { status, register, login } = useAuth();
  const navigate = useNavigate();
  const accountTypes = useAccountTypes();
  const [params] = useSearchParams();
  const [form, setForm] = useState(initialForm);
  const [identity, setIdentity] = useState(emptyIdentity);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated' && !submitting) {
    return <Navigate to="/compte" replace />;
  }

  // Until the user picks one, default to the first type the API returned.
  // R22: the first one shown — the list is grouped by space, personal first.
  // R24: `?espace=professionnel` (a card of the home page) starts on that space's first type.
  const wanted = SPACES.find((space) => space.key === params.get('espace'));
  // R25-01: `?type=diaspora` (a solution's own link) starts on that solution.
  const asked = accountTypes.types.find((type) => type.value === params.get('type'));
  const firstShown =
    asked ??
    (wanted && accountTypes.types.find((type) => (type.space ?? 'particulier') === wanted.key)) ??
    SPACES.map((space) => accountTypes.types.find((type) => (type.space ?? 'particulier') === space.key)).find(Boolean);
  const accountType = form.accountType || firstShown?.value || '';
  // 2026-12-12: a professional space asks the professional identity at registration.
  const typeSpace = accountTypes.types.find((type) => type.value === accountType)?.space ?? 'particulier';
  const proIdentity = PRO_IDENTITY_SPACES.includes(typeSpace);
  // R45-B: the questions of the activity profile follow the public of the account type.
  const profileKind = profileKindOf(accountType, typeSpace);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.firstName.trim() || !form.lastName.trim() || !form.email || !form.password || !accountType) {
      setError(t('auth.register.errorRequired'));
      return;
    }
    if (proIdentity && missingIdentityFields(identity, profileKind).length > 0) {
      setError(t('identity.errorIncomplete'));
      return;
    }
    if (form.password.length < 8) {
      setError(t('auth.register.errorPasswordShort'));
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const created = await register({
        firstName: form.firstName,
        lastName: form.lastName,
        ...(proIdentity ? { identity: identityBody(identity) } : {}),
        email: form.email,
        password: form.password,
        accountType,
      });
      // R22: straight into the space the account type opens.
      navigate(homeAfterSignIn(created), { replace: true });
    } catch (err) {
      // The account may exist although the answer was lost (connection cut,
      // server restarting) or a first click already created it: the same
      // e-mail and password then simply sign in, instead of a dead end.
      if (err instanceof ApiError && (err.status === 0 || err.status === 409 || err.status >= 500)) {
        try {
          const signedIn = await login({ email: form.email, password: form.password });
          navigate(homeAfterSignIn(signedIn), { replace: true });
          return;
        } catch {
          // Not the same password, or still unreachable: the original error stands.
        }
      }
      setError(err instanceof ApiError && err.status === 422 ? t('identity.errorIncomplete') : t(errorKey(err, { 409: 'auth.register.emailTaken' })));
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-split">
        <AuthAside icon={UserPlus} />

        <div className="auth-main">
          <h1>{t('auth.register.title')}</h1>
          <p>{t('auth.register.intro')}</p>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="firstName">{fieldLabel(t('auth.register.firstNameLabel'))}</label>
                <input id="firstName" name="firstName" type="text" maxLength={60} autoComplete="given-name" value={form.firstName} onChange={handleChange} />
              </div>
              <div className="form-field">
                <label htmlFor="lastName">{fieldLabel(t('auth.register.lastNameLabel'))}</label>
                <input id="lastName" name="lastName" type="text" maxLength={60} autoComplete="family-name" value={form.lastName} onChange={handleChange} />
              </div>
            </div>
            <div className="form-field">
              <label htmlFor="email">{fieldLabel(t('auth.register.emailLabel'))}</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={handleChange}
              />
            </div>
            <div className="form-field">
              <label htmlFor="password">{fieldLabel(t('auth.register.passwordLabel'))}</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="new-password"
                aria-describedby="password-hint"
                value={form.password}
                onChange={handleChange}
              />
              <small id="password-hint" className="form-hint">
                {t('auth.register.passwordHint')}
              </small>
            </div>
            <div className="form-field">
              <label htmlFor="accountType">{fieldLabel(t('auth.register.accountTypeLabel'))}</label>
              <select
                id="accountType"
                name="accountType"
                value={accountType}
                onChange={handleChange}
                disabled={accountTypes.status !== 'ready'}
              >
                {accountTypes.status === 'loading' && <option>{t('state.loading')}</option>}
                {/* R22: the categories grouped by the space they open — each
                    space is closed to the others. */}
                {SPACES.map((space) => {
                  const ofSpace = accountTypes.types.filter((type) => (type.space ?? 'particulier') === space.key);
                  return (
                    ofSpace.length > 0 && (
                      <optgroup key={space.key} label={t(`workspaces.${space.key}.name`)}>
                        {ofSpace.map((type) => (
                          <option key={type.value} value={type.value}>
                            {accountTypeLabel(type)}
                          </option>
                        ))}
                      </optgroup>
                    )
                  );
                })}
              </select>
              {accountTypes.status === 'error' && (
                <small className="form-hint form-hint-error" role="alert">
                  {t('auth.register.accountTypesError')}
                </small>
              )}
            </div>

            {/* R25-01: each solution has its own space, said before the account exists. */}
            {/* R27: the account type opens one space; the others are Premium. */}
            <p className="form-hint register-space-note">{t('auth.register.spaceNote')}</p>
            {PUBLIC_OF_ACCOUNT_TYPE[accountType] && (
              <div className="register-solution" role="note">
                <strong>{t('auth.register.solutionTitle', { name: t(`workspaces.publics.${PUBLIC_OF_ACCOUNT_TYPE[accountType]}.title`) })}</strong>
                <span>{t(`workspaces.publics.${PUBLIC_OF_ACCOUNT_TYPE[accountType]}.intro`)}</span>
                <small>{t('auth.register.solutionNote')}</small>
              </div>
            )}

            {proIdentity && <ProIdentityFields value={identity} onChange={setIdentity} cabinet={typeSpace === 'cabinet'} kind={profileKind} />}

            {error && (
              <p className="form-status form-status-error" role="alert">
                {error}
              </p>
            )}

            <Button
              type="submit"
              className="btn-lg"
              disabled={submitting || accountTypes.status !== 'ready'}
            >
              {submitting ? t('state.sending') : t('auth.register.submit')}
            </Button>

            <div className="form-links">
              <span>{t('auth.register.alreadyAccount')}</span>
              <Link to="/connexion">{t('auth.register.login')}</Link>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
