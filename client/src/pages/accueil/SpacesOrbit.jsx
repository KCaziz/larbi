import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck, Briefcase, Globe2, Plane, UsersRound, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import Button from '../../components/ui/Button.jsx';
import { PUBLIC_OF_ACCOUNT_TYPE } from '../../config/spaces.js';
import brandMark from '../../assets/brand/fincludia-mark.png';
import './SpacesOrbit.css';

// R25 (2026-12-01): the five spaces of FINCLUDIA around the brand, as a ring
// the visitor turns — one space at a time, its detail beside the ring (below
// it on a phone). It turns by itself until the visitor picks a space, and
// never when the system asks for reduced motion.
// 2026-12-26 (the client looked for the accountants' space and did not find it): the sixth space, the accounting
// firm, opened at registration by the « Comptable / expert-comptable » account type.
const SPACES = [
  { key: 'individual', icon: Wallet, tone: 'budget', to: '/connexion', from: '/app/parametres/fincludia' },
  { key: 'shared', icon: UsersRound, tone: 'shared', to: '/connexion', from: '/partage' },
  { key: 'business', icon: Briefcase, tone: 'business', to: '/inscription?espace=professionnel', publics: ['PUB-01', 'PUB-02', 'PUB-03', 'PUB-04', 'PUB-05', 'PUB-06', 'PUB-07'] },
  { key: 'international', icon: Globe2, tone: 'trade', to: '/inscription?type=import-export', publics: ['PUB-08', 'PUB-09'] },
  { key: 'diaspora', icon: Plane, tone: 'diaspora', to: '/inscription?type=diaspora', publics: ['PUB-10'] },
  { key: 'cabinet', icon: BookOpenCheck, tone: 'cabinet', to: '/inscription?type=comptable' },
];
const TURN_MS = 4500;
// R25-01: each professional public signs up to its own solution (its account type).
const TYPE_OF_PUBLIC = Object.fromEntries(Object.entries(PUBLIC_OF_ACCOUNT_TYPE).map(([type, code]) => [code, type]));

export default function SpacesOrbit() {
  const { t } = useTranslation();
  const [active, setActive] = useState(0);
  const [touched, setTouched] = useState(false);
  const [paused, setPaused] = useState(false);
  const tabs = useRef([]);

  useEffect(() => {
    if (touched || paused) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const id = window.setInterval(() => setActive((index) => (index + 1) % SPACES.length), TURN_MS);
    return () => window.clearInterval(id);
  }, [touched, paused]);

  const pick = (index, focus = false) => {
    setTouched(true);
    setActive(index);
    if (focus) tabs.current[index]?.focus();
  };
  const onKey = (event) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (event.key === 'Home') pick(0, true);
    else if (event.key === 'End') pick(SPACES.length - 1, true);
    else if (step) pick((active + step + SPACES.length) % SPACES.length, true);
    else return;
    event.preventDefault();
  };

  const space = SPACES[active];
  const personal = t('account.fin.publics', { returnObjects: true });
  const chips =
    space.key === 'individual'
      ? (Array.isArray(personal) ? personal.map((p) => ({ label: p.label.split(' — ')[0] })) : [])
      : (space.publics ?? []).map((code) => ({ label: t(`business.org.publics.${code}`), to: TYPE_OF_PUBLIC[code] ? `/inscription?type=${TYPE_OF_PUBLIC[code]}` : null }));

  return (
    <section className="spaces-band" aria-labelledby="spaces-title" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="spaces-glow" aria-hidden="true" />
      <div className="spaces-inner">
        <div className="spaces-head">
          <h2 id="spaces-title">{t('home.accounts.title')}</h2>
          <p>{t('home.accounts.body')}</p>
        </div>

        <div className="spaces-stage">
          <div className="orbit" style={{ '--count': SPACES.length }}>
            <span className="orbit-ring" aria-hidden="true" />
            <span className="orbit-ring orbit-ring-inner" aria-hidden="true" />
            <span className="orbit-comet" aria-hidden="true" />
            <svg className="orbit-spokes" viewBox="0 0 100 100" aria-hidden="true">
              {SPACES.map((entry, index) => {
                const angle = ((-90 + (index * 360) / SPACES.length) * Math.PI) / 180;
                return <line key={entry.key} x1="50" y1="50" x2={50 + 38 * Math.cos(angle)} y2={50 + 38 * Math.sin(angle)} className={index === active ? `is-active tone-${entry.tone}` : ''} />;
              })}
            </svg>

            <div className="orbit-core">
              <img src={brandMark} alt="" width="44" height="44" />
              <strong>FINCLUDIA</strong>
              <span>{t('home.accounts.core')}</span>
            </div>

            <div role="tablist" aria-label={t('home.accounts.title')} aria-orientation="horizontal" onKeyDown={onKey}>
              {SPACES.map((entry, index) => (
                <button
                  key={entry.key}
                  ref={(node) => {
                    tabs.current[index] = node;
                  }}
                  type="button"
                  role="tab"
                  id={`space-tab-${entry.key}`}
                  aria-selected={index === active}
                  aria-controls="space-panel"
                  tabIndex={index === active ? 0 : -1}
                  className={`orbit-node tone-${entry.tone}${index === active ? ' is-active' : ''}`}
                  style={{ '--a': `${-90 + (index * 360) / SPACES.length}deg` }}
                  onClick={() => pick(index)}
                >
                  <span className="orbit-bubble">
                    <entry.icon size={24} strokeWidth={1.7} aria-hidden="true" />
                  </span>
                  <span className="orbit-label">{t(`home.accounts.${entry.key}.title`)}</span>
                </button>
              ))}
            </div>
          </div>

          <div id="space-panel" role="tabpanel" aria-labelledby={`space-tab-${space.key}`} className={`spaces-panel tone-${space.tone}`} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
            <div key={space.key} className="spaces-panel-body">
              <p className="spaces-count">
                <span>{String(active + 1).padStart(2, '0')}</span> / {String(SPACES.length).padStart(2, '0')}
              </p>
              <span className="spaces-panel-icon" aria-hidden="true">
                <space.icon size={28} strokeWidth={1.6} />
              </span>
              <h3>{t(`home.accounts.${space.key}.title`)}</h3>
              <p>{t(`home.accounts.${space.key}.body`)}</p>
              {chips.length > 0 && (
                <ul className="spaces-chips">
                  {chips.map((chip) => (
                    <li key={chip.label}>{chip.to ? <Link to={chip.to}>{chip.label}</Link> : chip.label}</li>
                  ))}
                </ul>
              )}
              <Button to={space.to} state={space.from ? { from: space.from } : undefined} variant="primary" arrow>
                {t(`home.accounts.${space.key}.cta`)}
              </Button>
            </div>
            <div className="spaces-dots" aria-hidden="true">
              {SPACES.map((entry, index) => (
                <span key={entry.key} className={index === active ? (touched || paused ? 'is-active' : 'is-active is-running') : ''} style={{ '--turn': `${TURN_MS}ms` }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
