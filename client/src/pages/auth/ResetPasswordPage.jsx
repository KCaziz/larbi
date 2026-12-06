import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../lib/api.js';
import { useLocalePath } from '../../i18n/useLocalePath.js';
import AuthAside from '../../components/layout/AuthAside.jsx';
import Button from '../../components/ui/Button.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// R36 (2026-12-06): the page the mailed link opens (« /reinitialiser-mot-de-passe?token=… »).
// The person chooses a new password; the link then stops working and every open session is closed.
export default function ResetPasswordPage() {
  const { t } = useTranslation();
  useDocumentMeta(t('seo.pages.reset.title'), t('seo.pages.reset.description'));
  const localePath = useLocalePath();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [status, setStatus] = useState(token ? null : { type: 'error', text: t('auth.reset.invalidLink') });
  const [state, setState] = useState(token ? 'idle' : 'invalid');

  const handleChange = (event) => setForm((prev) => ({ ...prev, [event.target.name]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (form.password.length < 8) return setStatus({ type: 'error', text: t('auth.reset.tooShort') });
    if (form.password.length > 72) return setStatus({ type: 'error', text: t('auth.reset.tooLong') });
    if (form.password !== form.confirm) return setStatus({ type: 'error', text: t('auth.reset.mismatch') });
    setState('sending');
    try {
      await api.post('/auth/reinitialiser', { token, password: form.password });
      setState('done');
      setStatus({ type: 'success', text: t('auth.reset.done') });
    } catch (err) {
      const code = err instanceof ApiError ? err.status : -1;
      const invalid = code === 400 && err.details?.reason === 'invalid_link';
      setState(invalid ? 'invalid' : 'idle');
      setStatus({ type: 'error', text: t(invalid ? 'auth.reset.invalidLink' : code === 429 ? 'auth.forgot.tooMany' : 'auth.forgot.error') });
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-split">
        <AuthAside icon={KeyRound} />

        <div className="auth-main">
          <h1>{t('auth.reset.title')}</h1>
          <p>{t('auth.reset.intro')}</p>

          {state === 'idle' || state === 'sending' ? (
            <form className="form-stack" onSubmit={handleSubmit} noValidate>
              <div className="form-field">
                <label htmlFor="password">{fieldLabel(t('auth.reset.passwordLabel'))}</label>
                <input id="password" name="password" type="password" autoComplete="new-password" value={form.password} onChange={handleChange} />
                <small>{t('auth.reset.hint')}</small>
              </div>
              <div className="form-field">
                <label htmlFor="confirm">{fieldLabel(t('auth.reset.confirmLabel'))}</label>
                <input id="confirm" name="confirm" type="password" autoComplete="new-password" value={form.confirm} onChange={handleChange} />
              </div>
              {status && (
                <p className="form-status" role="status">
                  {status.text}
                </p>
              )}
              <Button type="submit" className="btn-lg" disabled={state === 'sending'}>
                {state === 'sending' ? t('state.sending') : t('auth.reset.submit')}
              </Button>
            </form>
          ) : (
            <>
              <p className="form-status" role="status">
                {status?.text}
              </p>
              <div className="form-links">
                {state === 'done' ? (
                  <Link to={localePath('/connexion')}>{t('auth.reset.toLogin')}</Link>
                ) : (
                  <Link to={localePath('/mot-de-passe-oublie')}>{t('auth.reset.askAgain')}</Link>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
