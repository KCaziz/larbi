import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { BookSearch } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import './FiscalSocial.css';

// Recherche d'activités (2026-12-12) dans les deux listes officielles jointes
// par le client : les 1 564 activités ouvertes au statut d'auto-entrepreneur
// (ANAE) et les 2 132 codes du registre du commerce (CNRC), avec leur statut
// (libre, réglementée, bloquée) et l'autorité de tutelle d'une activité
// réglementée. Les listes sont des fichiers statiques chargés à la demande :
// aucune requête au serveur, rien n'est enregistré.
const SOURCES = ['anae', 'cnrc'];
const LIMIT = 50;
const loaders = {
  anae: () => import('../../data/activities/anae.json'),
  cnrc: () => import('../../data/activities/cnrc.json'),
};

const normalise = (text) =>
  String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    // Arabic: hamza forms and tatweel, so « أنشطة » finds « انشطة ».
    .replace(/[أإآ]/g, 'ا')
    .replace(/ـ/g, '');

/** The rows of a list matching every word typed, in code order. */
function searchActivities(rows, query, filter) {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  return rows.filter((row) => {
    if (filter && !row.code.startsWith(filter)) return false;
    return words.every((word) => row.haystack.includes(word));
  });
}

export default function ActivitiesPage() {
  const { t, i18n } = useTranslation();
  // R45-A: the global search opens a code here (?source=cnrc&q=420101).
  const [params] = useSearchParams();
  const [source, setSource] = useState(SOURCES.includes(params.get('source')) ? params.get('source') : 'anae');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [filter, setFilter] = useState('');
  const [data, setData] = useState({});
  const [failed, setFailed] = useState(false);
  useDocumentMeta(t('activities.title'), t('activities.intro'));

  useEffect(() => {
    if (data[source]) return undefined;
    let alive = true;
    loaders[source]()
      .then((module) => {
        if (!alive) return;
        const list = module.default;
        const rows =
          source === 'anae'
            ? list.rows.map(([code, fr, ar]) => ({ code, fr, ar, haystack: normalise(`${code} ${fr} ${ar}`) }))
            : list.rows.map(([code, fr, status, tutelle]) => ({ code, fr, status, tutelle: tutelle >= 0 ? list.tutelles[tutelle] : null, haystack: normalise(`${code} ${fr}`) }));
        setData((previous) => ({ ...previous, [source]: rows }));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [source, data]);

  const rows = data[source];
  const found = useMemo(() => (rows ? searchActivities(rows, query, filter) : []), [rows, query, filter]);
  // ANAE codes start with their domain (2 digits), CNRC codes with their sector (1 digit).
  const groups = source === 'anae' ? ['01', '02', '03', '04', '05', '06', '07', '08'] : ['1', '2', '3', '4', '5', '6', '7'];
  // The official labels exist in French and, for the ANAE list, in Arabic.
  const label = (row) => (i18n.language === 'ar' && row.ar ? row.ar : row.fr);
  const groupOf = (row) => (source === 'anae' ? row.code.slice(0, 2) : row.code.slice(0, 1));

  return (
    <>
      <PageHeader icon={BookSearch} title={t('activities.title')} subtitle={t('activities.intro')} />
      <Section>
        <FiscalSocialTabs current="activites" />
        <div className="narrow">
          <Notice variant="info">{t(`activities.note.${source}`)}</Notice>
        </div>

        <div className="activities-filters">
          <div className="form-field">
            <label htmlFor="activities-source">{fieldLabel(t('activities.source'))}</label>
            <select
              id="activities-source"
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setFilter('');
              }}
            >
              {SOURCES.map((key) => (
                <option key={key} value={key}>
                  {t(`activities.sources.${key}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="activities-group">{fieldLabel(t(`activities.group.${source}`))}</label>
            <select id="activities-group" value={filter} onChange={(event) => setFilter(event.target.value)}>
              <option value="">{t('activities.all')}</option>
              {groups.map((key) => (
                <option key={key} value={key}>
                  {t(`activities.groups.${source}.${key}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="activities-search">{fieldLabel(t('activities.search'))}</label>
            <input id="activities-search" type="search" value={query} placeholder={t('activities.placeholder')} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>

        {failed && <ErrorState message={t('state.loadError')} onRetry={() => window.location.reload()} />}
        {!failed && !rows && <LoadingState />}
        {rows && (
          <>
            <p className="tools-count" aria-live="polite">
              {t('activities.count', { count: found.length })}
              {found.length > LIMIT && ` ${t('activities.refine', { count: LIMIT })}`}
            </p>
            <ul className="activities-list">
              {found.slice(0, LIMIT).map((row) => (
                <li key={row.code} className="activities-item">
                  <div className="activities-item-head">
                    <span className="activities-code">{row.code}</span>
                    <strong lang={i18n.language === 'ar' && row.ar ? 'ar' : 'fr'}>{label(row)}</strong>
                    {source === 'anae' ? (
                      <span className="activities-badge activities-badge-ae">{t('activities.aeEligible')}</span>
                    ) : (
                      <span className={`activities-badge activities-badge-${row.status}`}>{t(`activities.status.${row.status}`)}</span>
                    )}
                  </div>
                  <p className="activities-meta">
                    {t(`activities.groups.${source}.${groupOf(row)}`)}
                    {row.tutelle && (
                      <>
                        {' · '}
                        {t('activities.tutelle')} <span lang="fr">{row.tutelle}</span>
                      </>
                    )}
                  </p>
                  {source === 'cnrc' && <p className="activities-meta">{t(`activities.statusHelp.${row.status}`)}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>
    </>
  );
}
