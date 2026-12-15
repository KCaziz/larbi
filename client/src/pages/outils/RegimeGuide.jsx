import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PUBLIC_REGIMES, fiscalText } from './regimeGuide.js';

// R45-E: the tax regime and the social contributions of the référentiel, as two entries of a <dl> (the facts of a
// public, of the company file). `fiscal` and `social` are codes (regimeGuide.js).

export function RegimeFacts({ fiscal, social }) {
  const { t } = useTranslation();
  const base = useLocation().pathname.startsWith('/app') ? '/app/outils' : '/outils';
  return (
    <>
      <div className="referentiel-wide regime-guide">
        <dt>{t('regimeGuide.fiscalLabel')}</dt>
        <dd>
          <ul className="regime-guide-list">
            {fiscal.map((code) => (
              <li key={code}>{fiscalText(t, code)}</li>
            ))}
          </ul>
        </dd>
      </div>
      <div className="referentiel-wide regime-guide">
        <dt>{t('regimeGuide.socialLabel')}</dt>
        <dd>
          {social.length === 0 ? (
            t('regimeGuide.noSocial')
          ) : (
            <ul className="regime-guide-list">
              {social.map((code) => (
                <li key={code}>{t(`regimeGuide.social.${code}`)}</li>
              ))}
            </ul>
          )}
          <p className="activities-meta">
            {t('regimeGuide.source')} <Link to={`${base}/ifu`}>{t('regimeGuide.simulators')}</Link>
          </p>
        </dd>
      </div>
    </>
  );
}

/** The regime and contributions of a public of the référentiel (P01–P17); nothing for an unknown one. */
export function PublicRegimeFacts({ publicId }) {
  const regimes = PUBLIC_REGIMES[publicId];
  return regimes ? <RegimeFacts fiscal={regimes.fiscal} social={regimes.social} /> : null;
}
