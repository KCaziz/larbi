import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, GraduationCap, Lock, Mail, Plus, Users, Wallet } from 'lucide-react';
import { useAuth } from '../../auth/useAuth.js';
import { api, errorKey } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { BUSINESS_SPACES, INTERNATIONAL_SOLUTIONS, PUBLIC_ICONS, PUBLICS_BY_SPACE, publicsOfSpace, rememberSpace, spaceByKey, userSolutions, userSpaces } from '../../config/spaces.js';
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
  // 27/12: an accounting firm's invitation is seen as soon as the person signs in, with where to answer it
  // (accepting gives a mandate on one of the person's organisations, in its « Équipe » part).
  const firmInvites = useApi('/fin/entreprise/cabinets/invitations').data?.invitations ?? [];
  const businessSpace = BUSINESS_SPACES.find((key) => opened.includes(key)) ?? null;
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const go = (key) => {
    rememberSpace(key);
    navigate(spaceByKey(key).home);
  };

  // R29: a window — gestion budgétaire, gestion commune, or one public.
  const enter = (window) => {
    if (window.space) rememberSpace(window.space);
    navigate(window.to);
  };

  // R27: a space, or (in the international space) one solution.
  // R29: and, opened, straight into the window asked.
  const open = async (key, solution = null, window = null) => {
    setBusy(window?.id ?? solution ?? key);
    setError(null);
    try {
      await api.post('/auth/espaces', solution ? { space: key, solution } : { space: key });
      await refresh();
      if (window) {
        enter(window);
        return;
      }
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

  // R29 (2026-12-03), the client: « là il devrait y avoir plus de choix […]
  // mets tous les parcours ». Every window of FINCLUDIA, one card each: the
  // ones the person works in first, then all the others, each with what it
  // takes to start it (nothing for a public of an opened space, Premium for
  // another space or another international solution).
  const solutions = userSolutions(user);
  const orgs = organisations.data?.organisations ?? [];
  const halves = [
    { id: 'budget', space: 'particulier', to: '/app', icon: Wallet, name: t('appNav.budgetApp'), text: t('workspaces.budget.intro') },
    { id: 'shared', space: 'particulier', to: '/partage', icon: Users, name: t('appNav.sharedApp'), text: t('workspaces.shared.intro') },
  ];
  const publicWindow = (space, key) => ({
    id: key ?? `${space}:aucun`,
    space,
    publicKey: key,
    to: `${spaceByKey(space).home}?public=${key ?? 'aucun'}`,
    icon: (key && PUBLIC_ICONS[key]) || spaceByKey(space).icon,
    name: key ? t(`workspaces.publics.${key}.name`) : t(`workspaces.${space}.name`),
    text: key ? t(`workspaces.publics.${key}.intro`) : t(`workspaces.${space}.description`),
  });
  const mineWindows = [
    ...(opened.includes('particulier') ? halves : []),
    // Académie FINCLUDIA (2026-12-07): every account has it.
    { id: 'academy', space: null, to: '/academie', icon: GraduationCap, name: t('academyHome.switchLabel'), text: t('academyHome.switchIntro') },
    ...['professionnel', 'international'].filter((space) => opened.includes(space)).flatMap((space) => publicsOfSpace(user, space, orgs).map((key) => publicWindow(space, key))),
    // 2026-12-12: the accounting firm's space.
    ...(opened.includes('cabinet') ? [{ id: 'cabinet', space: 'cabinet', to: '/cabinet', icon: spaceByKey('cabinet').icon, name: t('workspaces.cabinet.name'), text: t('workspaces.cabinet.description') }] : []),
  ];
  const mineIds = new Set(mineWindows.map((window) => window.id));
  const others = [
    ...(opened.includes('particulier') ? [] : halves.map((window) => ({ ...window, action: 'premium', spaceKey: 'particulier' }))),
    ...PUBLICS_BY_SPACE.professionnel
      .filter((key) => !mineIds.has(key))
      .map((key) => ({ ...publicWindow('professionnel', key), action: opened.includes('professionnel') ? 'start' : 'premium', spaceKey: 'professionnel' })),
    ...INTERNATIONAL_SOLUTIONS.filter((key) => !mineIds.has(key) && !solutions.includes(key)).map((key) => ({ ...publicWindow('international', key), action: 'premium', spaceKey: 'international', solution: key })),
    // 2026-12-26 (the client: « ajoute-le aux espaces sélectionnables, avec la diaspora, la PME, la PMI ») — the
    // accounting firm's space is one of them: Premium opens it (with the account's own firm), like another space.
    ...(opened.includes('cabinet') ? [] : [{ id: 'cabinet', space: 'cabinet', to: spaceByKey('cabinet').home, icon: spaceByKey('cabinet').icon, name: t('workspaces.cabinet.name'), text: t('workspaces.cabinet.description'), action: 'premium', spaceKey: 'cabinet' }]),
  ];

  const card = (window, children, extra = '') => (
    <>
      <span className="space-card-icon" aria-hidden="true">
        <window.icon size={extra ? 22 : 26} />
      </span>
      <span className="space-card-name">{window.name}</span>
      <span className="space-card-text">{window.text}</span>
      {children}
    </>
  );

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
          {mineWindows.map((window) => (
            <li key={window.id}>
              <button type="button" className={`space-card space-card-${window.space} space-card-window-${window.id}`} onClick={() => enter(window)}>
                {card(
                  window,
                  <span className="space-card-go">
                    {t('workspaces.choice.enter')} <ArrowRight size={16} aria-hidden="true" className="icon-dir" />
                  </span>,
                )}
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

        {firmInvites.length > 0 && (
          <section className="space-choice-section" aria-labelledby="space-firm-invitations">
            <h2 id="space-firm-invitations">
              <Mail size={18} aria-hidden="true" /> {t('workspaces.choice.firmInvitationsTitle')}
            </h2>
            <ul className="space-invitations">
              {firmInvites.map((invitation) => (
                <li key={invitation.id}>
                  <span>{t('workspaces.choice.firmInvitation', { cabinet: invitation.cabinet?.name ?? '', entity: invitation.entite ?? invitation.entityName ?? '' })}</span>
                  <span className="space-invitation-actions">
                    {businessSpace ? (
                      <Button variant="primary" onClick={() => { rememberSpace(businessSpace); navigate(`${spaceByKey(businessSpace).home}/equipe`); }}>
                        {t('workspaces.choice.firmInvitationAnswer')}
                      </Button>
                    ) : (
                      <span className="inv-muted">{t('workspaces.choice.firmInvitationNoBusiness')}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {others.length > 0 && (
          <section className="space-choice-section" aria-labelledby="space-more">
            <h2 id="space-more">
              <Plus size={18} aria-hidden="true" /> {t('workspaces.choice.allTitle')}
            </h2>
            <p>{t(premium ? 'workspaces.choice.allIntroPremium' : 'workspaces.choice.allIntro')}</p>
            <ul className="space-choice-grid space-choice-grid-closed">
              {others.map((window) => (
                <li key={window.id} className="space-card space-card-closed">
                  {card(
                    window,
                    window.action === 'start' ? (
                      <Button variant="secondary" onClick={() => enter(window)}>
                        <Plus size={16} aria-hidden="true" /> {t('workspaces.choice.start')}
                      </Button>
                    ) : premium ? (
                      <Button variant="secondary" disabled={busy === window.id} onClick={() => open(window.spaceKey, window.solution ?? null, window)}>
                        <Plus size={16} aria-hidden="true" /> {t(window.solution ? 'workspaces.choice.openSolution' : 'workspaces.choice.open')}
                      </Button>
                    ) : (
                      <span className="space-card-lock">
                        <Lock size={14} aria-hidden="true" /> {t('workspaces.choice.premiumBadge')}
                      </span>
                    ),
                    'closed',
                  )}
                </li>
              ))}
            </ul>
            {!premium && others.some((window) => window.action === 'premium') && (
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
