import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Lock, Mail, Plus } from 'lucide-react';
import { useAuth } from '../../auth/useAuth.js';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { SPACES, rememberSpace, spaceByKey, userSpaces } from '../../config/spaces.js';
import Button from '../../components/ui/Button.jsx';
import brandMark from '../../assets/brand/fincludia-mark.png';
import './SpaceChoice.css';

// R22 (2026-11-29): the three spaces of FINCLUDIA, closed to one another
// (test.txt). An account that has opened several chooses here where to go
// after signing in; a premium account opens another one here — empty, with
// its own data, nothing copied from the others. The invitations received into
// an organisation are answered here too: accepting one opens its space.
export default function SpaceChoicePage() {
  const { t } = useTranslation();
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  useDocumentMeta(t('workspaces.choice.title'), t('workspaces.choice.intro'));
  const opened = userSpaces(user);
  const premium = user?.accessLevel === 'premium';
  const organisations = useApi('/fin/entreprise/organisations');
  const invitations = organisations.data?.invitations ?? [];
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const go = (key) => {
    rememberSpace(key);
    navigate(spaceByKey(key).home);
  };

  const open = async (key) => {
    setBusy(key);
    setError(null);
    try {
      await api.post('/auth/espaces', { space: key });
      await refresh();
      go(key);
    } catch (err) {
      setError(t(errorKey(err)));
      setBusy(null);
    }
  };

  const answer = async (invitation, accept) => {
    setBusy(invitation.id);
    setError(null);
    try {
      const res = await api.post(`/fin/entreprise/invitations/${invitation.id}/${accept ? 'accepter' : 'refuser'}`);
      if (accept) {
        await refresh();
        go(res.invitation.space);
        return;
      }
      organisations.reload();
    } catch (err) {
      setError(t(errorKey(err)));
    } finally {
      setBusy(null);
    }
  };

  const closed = SPACES.filter((space) => !opened.includes(space.key));

  return (
    <main className="space-choice">
      <div className="space-choice-inner">
        <Link to="/" className="space-choice-brand">
          <img src={brandMark} alt="" aria-hidden="true" width="34" height="34" />
          <strong>{t('common.brand')}</strong>
        </Link>
        <h1>{t('workspaces.choice.title')}</h1>
        <p className="space-choice-intro">{t('workspaces.choice.intro')}</p>

        <ul className="space-choice-grid">
          {SPACES.filter((space) => opened.includes(space.key)).map((space) => (
            <li key={space.key}>
              <button type="button" className={`space-card space-card-${space.key}`} onClick={() => go(space.key)}>
                <span className="space-card-icon" aria-hidden="true">
                  <space.icon size={26} />
                </span>
                <span className="space-card-name">{t(`workspaces.${space.key}.name`)}</span>
                <span className="space-card-text">{t(`workspaces.${space.key}.description`)}</span>
                <span className="space-card-go">
                  {t('workspaces.choice.enter')} <ArrowRight size={16} aria-hidden="true" className="icon-dir" />
                </span>
              </button>
            </li>
          ))}
        </ul>

        {invitations.length > 0 && (
          <section className="space-choice-section" aria-labelledby="space-invitations">
            <h2 id="space-invitations">
              <Mail size={18} aria-hidden="true" /> {t('workspaces.choice.invitationsTitle')}
            </h2>
            <ul className="space-invitations">
              {invitations.map((invitation) => (
                <li key={invitation.id}>
                  <span>{t('workspaces.choice.invitation', { name: invitation.organisation.tradeName || invitation.organisation.name })}</span>
                  <span className="space-invitation-actions">
                    <Button variant="primary" disabled={busy === invitation.id} onClick={() => answer(invitation, true)}>
                      <Check size={16} aria-hidden="true" /> {t('workspaces.choice.accept')}
                    </Button>
                    <Button variant="ghost" disabled={busy === invitation.id} onClick={() => answer(invitation, false)}>
                      {t('workspaces.choice.decline')}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {closed.length > 0 && (
          <section className="space-choice-section" aria-labelledby="space-more">
            <h2 id="space-more">
              <Plus size={18} aria-hidden="true" /> {t('workspaces.choice.moreTitle')}
            </h2>
            <p>{t(premium ? 'workspaces.choice.moreIntro' : 'workspaces.choice.premiumOnly')}</p>
            <ul className="space-choice-grid space-choice-grid-closed">
              {closed.map((space) => (
                <li key={space.key} className="space-card space-card-closed">
                  <span className="space-card-icon" aria-hidden="true">
                    <space.icon size={22} />
                  </span>
                  <span className="space-card-name">{t(`workspaces.${space.key}.name`)}</span>
                  <span className="space-card-text">{t(`workspaces.${space.key}.description`)}</span>
                  {premium ? (
                    <Button variant="secondary" disabled={busy === space.key} onClick={() => open(space.key)}>
                      <Plus size={16} aria-hidden="true" /> {t('workspaces.choice.open')}
                    </Button>
                  ) : (
                    <span className="space-card-lock">
                      <Lock size={14} aria-hidden="true" /> {t('workspaces.choice.premiumBadge')}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {!premium && (
              <Button to="/app/parametres/premium" variant="secondary" arrow>
                {t('workspaces.choice.goPremium')}
              </Button>
            )}
          </section>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
