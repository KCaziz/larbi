import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { IdCard } from 'lucide-react';
import { useAuth } from '../../auth/useAuth.js';
import { ApiError, api, errorKey } from '../../lib/api.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { homeAfterSignIn } from '../../config/spaces.js';
import AuthAside from '../../components/layout/AuthAside.jsx';
import Button from '../../components/ui/Button.jsx';
import ProIdentityFields from '../../components/account/ProIdentityFields.jsx';
import { identityBody, identityFromUser, missingIdentityFields } from '../../components/account/proIdentity.js';
import '../Pages.css';

// 2026-12-12 (the client): an account created before the identity was asked
// gives it here, once, before entering its space — first and last name for
// everyone, the professional identity for a professional space.
export default function IdentityPage() {
  const { t } = useTranslation();
  useDocumentMeta(t('identity.page.title'), t('identity.page.intro'));
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [names, setNames] = useState(() => ({ firstName: user?.firstName ?? '', lastName: user?.lastName ?? '' }));
  const [identity, setIdentity] = useState(() => identityFromUser(user?.identity));
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  if (!user) return null;
  if (!done && (user.identityMissing ?? []).length === 0) return <Navigate to={homeAfterSignIn(user)} replace />;
  const pro = user.proIdentityRequired === true;

  const submit = async (event) => {
    event.preventDefault();
    if (!names.firstName.trim() || !names.lastName.trim() || (pro && missingIdentityFields(identity, user.profileKind ?? null).length > 0)) {
      setError(t('identity.errorIncomplete'));
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await api.put('/auth/me/identite', { firstName: names.firstName.trim(), lastName: names.lastName.trim(), ...(pro ? { identity: identityBody(identity) } : {}) });
      setDone(true);
      const fresh = await refresh();
      navigate(homeAfterSignIn(fresh), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError && err.status === 422 ? t('identity.errorIncomplete') : t(errorKey(err)));
      setSubmitting(false);
    }
  };

  return (
    <section className="auth-page">
      <div className="auth-split">
        <AuthAside icon={IdCard} />
        <div className="auth-main">
          <h1>{t('identity.page.title')}</h1>
          <p>{t(pro ? 'identity.page.introPro' : 'identity.page.intro')}</p>
          <form className="form-stack" onSubmit={submit} noValidate>
            <div className="form-row-2">
              <div className="form-field">
                <label htmlFor="identity-firstName">{fieldLabel(t('auth.register.firstNameLabel'))}</label>
                <input id="identity-firstName" type="text" maxLength={60} autoComplete="given-name" value={names.firstName} onChange={(e) => setNames({ ...names, firstName: e.target.value })} />
              </div>
              <div className="form-field">
                <label htmlFor="identity-lastName">{fieldLabel(t('auth.register.lastNameLabel'))}</label>
                <input id="identity-lastName" type="text" maxLength={60} autoComplete="family-name" value={names.lastName} onChange={(e) => setNames({ ...names, lastName: e.target.value })} />
              </div>
            </div>
            {pro && <ProIdentityFields value={identity} onChange={setIdentity} cabinet={(user.spaces ?? []).includes('cabinet')} kind={user.profileKind ?? null} />}
            {error && (
              <p className="form-status form-status-error" role="alert">
                {error}
              </p>
            )}
            <Button type="submit" className="btn-lg" disabled={submitting}>
              {submitting ? t('state.sending') : t('identity.page.submit')}
            </Button>
          </form>
        </div>
      </div>
    </section>
  );
}
