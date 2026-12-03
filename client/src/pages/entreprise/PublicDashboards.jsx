import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LayoutDashboard } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import FigureCard from '../../components/fincludia/FigureCard.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';

// R30 (2026-12-03), the client: « chaque dashboard est spécifique, pas de
// dashboard standard ». The dashboards of the organisation's public, named as
// the référentiel names them (10_TABLEAUX), one tab each: the profession
// libérale has its « Accueil cabinet », « Recouvrement »…, the PMI its
// « Direction industrielle », « Production et capacité »…, the diaspora its
// « Portefeuille de projets »… Every figure comes from the server; one the
// space does not follow yet says so, never a zero.
export default function PublicDashboards() {
  const { t } = useTranslation();
  const boards = useApi('/fin/entreprise/tableaux');
  const [active, setActive] = useState(null);
  if (boards.status === 'loading' && !boards.data) return <LoadingState />;
  const list = boards.data?.tableaux ?? [];
  if (list.length === 0) return null;
  const current = list.find((board) => board.id === active) ?? list[0];

  return (
    <section className="public-dashboards" aria-labelledby="public-dashboards-title">
      <h2 id="public-dashboards-title">
        <LayoutDashboard size={18} aria-hidden="true" /> {t('business.tdb.heading')}
      </h2>
      <div className="public-dashboards-tabs" role="tablist" aria-label={t('business.tdb.heading')}>
        {list.map((board) => (
          <button
            key={board.id}
            type="button"
            role="tab"
            id={`tdb-tab-${board.id}`}
            aria-selected={board.id === current.id}
            aria-controls={`tdb-panel-${board.id}`}
            className={board.id === current.id ? 'public-dashboards-tab active' : 'public-dashboards-tab'}
            onClick={() => setActive(board.id)}
          >
            {t(`business.tdb.titles.${board.id}`)}
          </button>
        ))}
      </div>
      <div className="fin-figure-grid" role="tabpanel" id={`tdb-panel-${current.id}`} aria-labelledby={`tdb-tab-${current.id}`}>
        {current.indicateurs.map((indicator) =>
          indicator.reponse.formule_id ? (
            <FigureCard key={indicator.cle} label={t(`business.tdb.ind.${indicator.cle}`)} answer={indicator.reponse} />
          ) : (
            <article key={indicator.cle} className="fin-figure fin-figure-pending">
              <h3 className="fin-figure-label">{t(`business.tdb.ind.${indicator.cle}`)}</h3>
              <p className="fin-figure-value fin-figure-unknown">{t('fincludia.notComputed')}</p>
              <p className="fin-howto">{t(indicator.reponse.nonSuivi ? 'business.tdb.notFollowed' : 'business.tdb.noData')}</p>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
