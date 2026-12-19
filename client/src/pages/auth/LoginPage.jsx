import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../auth/useAuth.js';
import { ApiError, errorKey } from '../../lib/api.js';
import { homeAfterSignIn } from '../../config/spaces.js';
import AuthAside from '../../components/layout/AuthAside.jsx';
import Button from '../../components/ui/Button.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

const initialForm = { email: '', password: '', code: '' };

export default function LoginPage() {
  const { t } = useTranslation();
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.login.title'), t('seo.pages.login.description'));
  const { status, login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  // complement 3: two-factor sign-in — the code is asked once the password is right.
  const [needsCode, setNeedsCode] = useState(false);

  // Where the user was headed before being sent here by the route guard.
  // R22: otherwise the account's own space, or the choice when it has several.
  const destination = location.state?.from ?? homeAfterSignIn(user);

  if (status === 'authenticated' && !submitting) {
    return <Navigate to={destination} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.email || !form.password) {
      setError(t('auth.login.errorRequired'));
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const signedIn = await login({ email: form.email, password: form.password, ...(needsCode && form.code ? { code: form.code.trim() } : {}) });
      navigate(location.state?.from ?? homeAfterSignIn(signedIn), { replace: true });
    } catch (err) {
      const reason = err instanceof ApiError ? err.details?.reason : null;
      if (reason === 'mfaRequired') {
        setNeedsCode(true);
        setError(needsCode ? t('auth.login.mfaMissing') : null);
      } else if (reason === 'mfaInvalid') setError(t('auth.login.mfaInvalid'));
      else setError(t(errorKey(err, { 401: 'auth.login.invalidCredentials' })));
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-split">
        <AuthAside icon={KeyRound} />

        <div className="auth-main">
          <h1>{t('auth.login.title')}</h1>
          <p>{t('auth.login.intro')}</p>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="email">{fieldLabel(t('auth.login.emailLabel'))}</label>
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
              <label htmlFor="password">{fieldLabel(t('auth.login.passwordLabel'))}</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={handleChange}
              />
            </div>

            {needsCode && (
              <div className="form-field">
                <label htmlFor="code">{fieldLabel(t('auth.login.mfaLabel'))}</label>
                <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={form.code} onChange={handleChange} autoFocus />
                <p className="fin-hint">{t('auth.login.mfaHelp')}</p>
              </div>
            )}

            {error && (
              <p className="form-status form-status-error" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" className="btn-lg" disabled={submitting}>
              {submitting ? t('state.sending') : t('auth.login.submit')}
            </Button>

            <div className="form-links">
              <Link to="/mot-de-passe-oublie">{t('auth.login.forgot')}</Link>
              <Link to="/inscription">{t('auth.login.createAccount')}</Link>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
