import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Briefcase, Globe2, GraduationCap, Signal, Sparkles, User } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import './Academy.css';

// Académie FINCLUDIA (2026-12-07): one parcours per public, for a rise in skills — the person's own first,
// then every other public, grouped (particuliers, entreprises, international). A parcours not yet published
// is said « en préparation », never hidden.
const GROUPS = [
  { key: 'particulier', icon: User },
  { key: 'entreprise', icon: Briefcase },
  { key: 'international', icon: Globe2 },
];

export default function AcademyHomePage() {
  const { t } = useTranslation();
  const data = useApi('/fin/academie');
  useDocumentMeta(t('academyHome.title'));
  if (data.status === 'loading' && !data.data) return <LoadingState />;
  if (!data.data) return <ErrorState message={t('state.loadError')} onRetry={data.reload} />;
  const v = data.data;
  const mine = v.parcours.filter((p) => p.pourVous);

  return (
    <>
      <PageHeader icon={GraduationCap} title={t('academyHome.title')} subtitle={t('academyHome.subtitle')} maxWidth={1100} />
      <div className="academy-page">
        {mine.length > 0 && (
          <section aria-labelledby="academy-mine" className="academy-section">
            <h2 id="academy-mine">
              <span className="academy-section-icon">
                <Sparkles size={16} aria-hidden="true" />
              </span>
              {t('academyHome.mineTitle')}
            </h2>
            <div className="academy-grid">
              {mine.map((track) => (
                <TrackCard key={track.code} track={track} highlight />
              ))}
            </div>
          </section>
        )}
        {GROUPS.map(({ key, icon: Icon }) => {
          const tracks = v.parcours.filter((p) => p.groupe === key && !p.pourVous);
          if (tracks.length === 0) return null;
          return (
            <section key={key} aria-labelledby={`academy-${key}`} className="academy-section" data-group={key}>
              <h2 id={`academy-${key}`}>
                <span className="academy-section-icon">
                  <Icon size={16} aria-hidden="true" />
                </span>
                {t(`academyHome.groups.${key}`)}
                <span className="academy-section-count">{tracks.length}</span>
              </h2>
              <div className="academy-grid">
                {tracks.map((track) => (
                  <TrackCard key={track.code} track={track} group={key} />
                ))}
              </div>
            </section>
          );
        })}
        {v.pourTous.length > 0 && (
          <section aria-labelledby="academy-all" className="academy-section">
            <h2 id="academy-all">
              <span className="academy-section-icon">
                <GraduationCap size={16} aria-hidden="true" />
              </span>
              {t('academyHome.forEveryone')}
            </h2>
            <ul className="academy-list">
              {v.pourTous.map((f) => (
                <li key={f.slug}>
                  <Link to={`/academie/formation/${f.slug}`}>{f.title}</Link>
                  {f.etat && <span className="academy-tag">{t(`academyHome.states.${f.etat}`)}</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="academy-more">
          <Link to="/academie/budget-lab">
            {t('academyHome.budgetLabLink')} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </p>
        <p className="academy-more">
          <Link to="/academie/formation">
            {t('academyHome.allCatalogue', { count: v.totalFormations })} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </p>
      </div>
    </>
  );
}

// The thematic formations are titled « FINCLUDIA Academy — Banque & inclusion »: in a parcours, the theme alone.
const courseTitle = (title) => title.replace(/^FINCLUDIA Academy\s*[—–-]\s*/, '');

function TrackCard({ track, highlight = false, group = null }) {
  const { t } = useTranslation();
  const base = `academyHome.tracks.${track.code}`;
  return (
    <article className={`academy-card${highlight ? ' is-mine' : ''}`} data-group={group ?? undefined}>
      <div className="academy-card-main">
        <header>
          <h3>{t(`${base}.name`)}</h3>
          {highlight && <span className="academy-tag is-mine">{t('academyHome.forYou')}</span>}
        </header>
        <p>{t(`${base}.contents`)}</p>
        <div className="academy-chips">
          <p className="academy-cert">
            <Award size={14} aria-hidden="true" /> {t(`${base}.certificate`)}
          </p>
          {track.niveau && (
            <p className="academy-level">
              <Signal size={14} aria-hidden="true" /> {t('academyHome.level', { level: track.niveau })}
            </p>
          )}
        </div>
      </div>
      {(track.etapes?.length > 0 || track.formations.length > 0) && (
        <div className="academy-card-courses">
          {track.etapes?.length > 0 && (
            <ol className="academy-list academy-steps" aria-label={t('academyHome.stepsLabel')}>
              {track.etapes.map((f) => (
                <li key={f.slug}>
                  <Link to={`/academie/formation/${f.slug}`}>{courseTitle(f.title)}</Link>
                  {f.etat && <span className="academy-tag">{t(`academyHome.states.${f.etat}`)}</span>}
                </li>
              ))}
            </ol>
          )}
          {track.formations.length > 0 && (
            <ul className="academy-list">
              {track.formations.map((f) => (
                <li key={f.slug}>
                  <Link to={`/academie/formation/${f.slug}`}>{f.title}</Link>
                  {f.etat && <span className="academy-tag">{t(`academyHome.states.${f.etat}`)}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="academy-card-action">
        {track.parcours ? (
          <Link className="academy-cta" to={`/academie/formation/${track.parcours.slug}`}>
            {t(track.parcours.etat === 'termine' ? 'academyHome.review' : track.parcours.etat ? 'academyHome.continue' : 'academyHome.start')}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <p className="academy-preparing">{t('academyHome.preparing')}</p>
        )}
      </div>
    </article>
  );
}
