import { useState } from 'react';
import { MailQuestion } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../lib/api.js';
import { useLocalePath } from '../../i18n/useLocalePath.js';
import AuthAside from '../../components/layout/AuthAside.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import '../Pages.css';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

export default function ForgotPasswordPage() {
  const { t, i18n } = useTranslation();
  const localePath = useLocalePath();
  // Same title and description as the server sends (P12-06).
  useDocumentMeta(t('seo.pages.forgot.title'), t('seo.pages.forgot.description'));
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null);
  const [sending, setSending] = useState(false);

  // R36: the link is really sent now. The answer is the same whether the address has an account or
  // not; when the server cannot send mails, the page says so instead of pretending.
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!email.trim()) {
      setStatus({ type: 'error', text: t('auth.forgot.errorRequired') });
      return;
    }
    setSending(true);
    try {
      await api.post('/auth/mot-de-passe-oublie', { email: email.trim(), locale: ['fr', 'en', 'ar'].includes(i18n.language) ? i18n.language : 'fr' });
      setStatus({ type: 'success', text: t('auth.forgot.sent') });
    } catch (err) {
      const code = err instanceof ApiError ? err.status : -1;
      const key = { 400: 'auth.forgot.invalid', 429: 'auth.forgot.tooMany', 503: 'auth.forgot.notWired' }[code] ?? 'auth.forgot.error';
      setStatus({ type: 'error', text: t(key) });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-split">
        <AuthAside icon={MailQuestion} />

        <div className="auth-main">
          <h1>{t('auth.forgot.title')}</h1>
          <p>{t('auth.forgot.intro')}</p>

          <form className="form-stack" onSubmit={handleSubmit} noValidate>
            <div className="form-field">
              <label htmlFor="email">{fieldLabel(t('auth.forgot.emailLabel'))}</label>
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            {status && (
              <p className="form-status" role="status">
                {status.text}
              </p>
            )}

            <Button type="submit" className="btn-lg" disabled={sending}>
              {sending ? t('state.sending') : t('auth.forgot.submit')}
            </Button>

            <div className="form-links">
              <Link to={localePath('/connexion')}>{t('auth.forgot.backToLogin')}</Link>
            </div>
          </form>

          <Notice variant="info">{t('auth.forgot.notice')}</Notice>
        </div>
      </div>
    </section>
  );
}
