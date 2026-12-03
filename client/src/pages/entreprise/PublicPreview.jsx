import { useTranslation } from 'react-i18next';
import { LayoutDashboard, Puzzle } from 'lucide-react';
import { PUBLIC_MODULES } from '../../config/spaces.js';
import { HOME_FIGURES } from './Pilot.jsx';
import { tabLabelKey } from './businessTabs.js';

// R29 (2026-12-03), the client on « Mes espaces »: « même en cliquant sur
// entreprise ou commerce international c'est le même tableau de bord qui
// ressort : fais plus de personnalisation ». A window not started yet shows
// what IT is — its parts and the figures its dashboard will follow — above the
// form that starts it, instead of the same empty screen everywhere.
export default function PublicPreview({ publicKey }) {
  const { t } = useTranslation();
  if (!publicKey || !PUBLIC_MODULES[publicKey]) return null;
  return (
    <section className={`public-preview public-preview-${publicKey}`} aria-label={t(`workspaces.publics.${publicKey}.title`)}>
      <div className="public-preview-columns">
        <div>
          <h3>
            <Puzzle size={16} aria-hidden="true" /> {t('workspaces.preview.modules')}
          </h3>
          <ul className="public-preview-chips">
            {PUBLIC_MODULES[publicKey].map((key) => (
              <li key={key}>{t(tabLabelKey(key, publicKey))}</li>
            ))}
          </ul>
        </div>
        <div>
          <h3>
            <LayoutDashboard size={16} aria-hidden="true" /> {t('workspaces.preview.figures')}
          </h3>
          <ul className="public-preview-chips">
            {(HOME_FIGURES[publicKey] ?? []).map((key) => (
              <li key={key}>{t(`business.pilot.figures.${key}`)}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="fin-hint">{t('workspaces.preview.start')}</p>
    </section>
  );
}
