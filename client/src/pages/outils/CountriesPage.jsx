import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldAlert } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { formatDate } from '../../lib/format.js';
import { useApi } from '../../lib/useApi.js';
import { COUNTRY_SOURCES, agreementTexts, countryName, euText } from '../../lib/countries.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import { matches } from './referentielData.js';
import './FiscalSocial.css';

// R45-A (2026-12-14): « le fichier de la liste du GAFI est à intégrer au commerce international » — the client's
// register of high-risk countries and of Algeria's trade agreements, read from the server (maintained in the
// administration), with the document's summary, the agreements, the customs checks and the official sources.
const FILTERS = {
  all: () => true,
  call: (row) => row.fatf === 'call_action',
  grey: (row) => row.fatf === 'grey',
  eu: (row) => row.euListed,
  euChange: (row) => row.euChange !== 'none',
  euAgreement: (row) => row.euAgreement,
  gzale: (row) => row.gzale,
  zlecaf: (row) => Boolean(row.zlecafDgd),
  bilateral: (row) => row.bilateral,
};
const TREATIES = ['ue', 'gzale', 'zlecaf', 'tunisie', 'jordanie'];
const CONTROLS = ['origin', 'agreement', 'product', 'proof', 'aml', 'exchange', 'audit'];

export default function CountriesPage() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const register = useApi('/tools/pays');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  useDocumentMeta(t('countries.title'), t('countries.intro'));

  const rows = register.data?.pays;
  const lists = register.data?.listes;
  const day = (text) => formatDate(i18n.language, `${text}T00:00:00.000Z`);
  const named = useMemo(() => (rows ?? []).map((row) => ({ ...row, name: countryName(row, i18n.language), nameFr: countryName(row, 'fr') })), [rows, i18n.language]);
  const found = useMemo(
    () => named.filter((row) => FILTERS[filter](row) && matches(query, [row.iso, row.name, row.nameFr])).sort((a, b) => a.name.localeCompare(b.name, i18n.language)),
    [named, filter, query, i18n.language],
  );

  // A link to one country (#TN) opens the page on it.
  useEffect(() => {
    if (!rows || !hash) return;
    document.getElementById(`pays-${decodeURIComponent(hash.slice(1))}`)?.scrollIntoView({ block: 'start' });
  }, [rows, hash]);

  const count = (test) => named.filter(test).length;
  const outside = (test) => named.filter((row) => row.iso !== 'DZ' && test(row)).length;

  return (
    <>
      <PageHeader icon={ShieldAlert} title={t('countries.title')} subtitle={t('countries.intro')} />
      <Section>
        <FiscalSocialTabs current="pays" />
        <div className="narrow">
          <Notice variant="info">{t('countries.note')}</Notice>
        </div>

        {register.status === 'error' && <ErrorState message={t('state.loadError')} onRetry={register.reload} />}
        {!rows && register.status !== 'error' && <LoadingState />}
        {rows && (
          <>
            <div className="referentiel-cbase">
              <h2 className="referentiel-subtitle">{t('countries.synthesis.title')}</h2>
              <ul className="referentiel-sources">
                <li>{t('countries.synthesis.fatfCall', { count: count(FILTERS.call) })}</li>
                <li>{t('countries.synthesis.fatfGrey', { count: count(FILTERS.grey) })}</li>
                <li>{t('countries.synthesis.eu', { count: count(FILTERS.eu) })}</li>
                <li>{t('countries.synthesis.euChange', { removals: count((row) => row.euChange === 'removal'), additions: count((row) => row.euChange === 'addition') })}</li>
                <li>{t('countries.synthesis.euAgreement', { count: count(FILTERS.euAgreement) })}</li>
                <li>{t('countries.synthesis.gzale', { count: outside(FILTERS.gzale) })}</li>
                <li>{t('countries.synthesis.zlecaf', { signed: count((row) => row.zlecafSigned), ratified: count((row) => row.zlecafRatified) })}</li>
                <li>{t('countries.synthesis.zlecafDgd', { count: outside((row) => row.zlecafDgd === 'cited' || row.zlecafDgd === 'divergence') })}</li>
                <li>{t('countries.synthesis.bilateral', { names: named.filter(FILTERS.bilateral).map((row) => row.name).join(', ') })}</li>
              </ul>
              <p className="activities-meta">
                {t('countries.updated', { fatf: day(lists.fatfDate), eu: day(lists.euDate), euAnnouncement: day(lists.euAnnouncementDate), au: day(lists.auRegisterDate), dgd: day(lists.dgdDate) })}
              </p>
              <h3 className="referentiel-subtitle">{t('countries.algeria.title')}</h3>
              <p>{t('countries.algeria.text')}</p>
            </div>

            <div className="activities-filters">
              <div className="form-field">
                <label htmlFor="countries-search">{fieldLabel(t('countries.search'))}</label>
                <input id="countries-search" type="search" value={query} placeholder={t('countries.placeholder')} onChange={(event) => setQuery(event.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="countries-filter">{fieldLabel(t('countries.filter'))}</label>
                <select id="countries-filter" value={filter} onChange={(event) => setFilter(event.target.value)}>
                  {Object.keys(FILTERS).map((key) => (
                    <option key={key} value={key}>
                      {t(`countries.filters.${key}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="tools-count" aria-live="polite">
              {t('countries.count', { count: found.length })}
            </p>

            <ul className="activities-list">
              {found.map((row) => {
                const agreements = agreementTexts(row, t, i18n.language);
                return (
                  <li key={row.iso} id={`pays-${row.iso}`} className="activities-item referentiel-card">
                    <div className="activities-item-head">
                      <span className="activities-code">{row.iso}</span>
                      <h2 className="referentiel-name">{row.name}</h2>
                      {row.fatf !== 'none' && <span className={`activities-badge country-fatf-${row.fatf}`}>{t(`countries.fatf.${row.fatf}`)}</span>}
                    </div>
                    <dl className="referentiel-facts">
                      <div>
                        <dt>{t('countries.columns.fatf')}</dt>
                        <dd>
                          {t(`countries.fatf.${row.fatf}`)}
                          {row.fatfMeasure && ` (${t(`countries.measure.${row.fatfMeasure}`)})`}
                        </dd>
                      </div>
                      <div>
                        <dt>{t('countries.columns.eu')}</dt>
                        <dd>{euText(row, t)}</dd>
                      </div>
                      <div className="referentiel-wide">
                        <dt>{t('countries.columns.agreements')}</dt>
                        <dd>{agreements.length ? agreements.join(' · ') : t('countries.agreements.none')}</dd>
                      </div>
                      {row.note && (
                        <div className="referentiel-wide">
                          <dt>{t('countries.columns.note')}</dt>
                          <dd>{row.note}</dd>
                        </div>
                      )}
                    </dl>
                    {row.verifiedAt && <p className="activities-meta">{t('countries.verified', { date: day(row.verifiedAt) })}</p>}
                  </li>
                );
              })}
            </ul>
            <p className="activities-meta">{t('countries.notListedHint')}</p>

            <details className="referentiel-checklist referentiel-keys">
              <summary>{t('countries.treaties.title')}</summary>
              <dl className="referentiel-facts">
                {TREATIES.map((key) => (
                  <div key={key} className="referentiel-wide">
                    <dt>
                      {t(`countries.treaties.rows.${key}.partner`)} — {t(`countries.treaties.rows.${key}.nature`)}
                    </dt>
                    <dd>
                      {t('countries.treaties.dates')} : {t(`countries.treaties.rows.${key}.dates`)}. {t('countries.treaties.framework')} : {t(`countries.treaties.rows.${key}.framework`)}
                    </dd>
                  </div>
                ))}
              </dl>
              {['doubleCount', 'aele', 'euOrigin', 'gzaleNote', 'zlecafNote'].map((key) => (
                <p key={key} className="activities-meta">
                  {t(`countries.treaties.${key}`)}
                </p>
              ))}
            </details>

            <details className="referentiel-checklist referentiel-keys">
              <summary>{t('countries.controls.title')}</summary>
              <ol className="referentiel-actions">
                {CONTROLS.map((key) => (
                  <li key={key}>
                    <strong>{t(`countries.controls.rows.${key}.control`)}</strong>
                    <p className="activities-meta">
                      {t('countries.controls.data')} : {t(`countries.controls.rows.${key}.data`)} · {t('countries.controls.decision')} : {t(`countries.controls.rows.${key}.decision`)}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="activities-meta">{t('countries.controls.zlecafLists')}</p>
            </details>

            <details className="referentiel-checklist referentiel-keys">
              <summary>{t('countries.sources.title')}</summary>
              <ul className="referentiel-sources">
                {COUNTRY_SOURCES.map(([id, url]) => (
                  <li key={id}>
                    <span className="activities-code">{id === 'R3b' ? 'R3 bis' : id}</span> {t(`countries.sources.items.${id}`)} ·{' '}
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {new URL(url).hostname.replace(/^www\./, '')}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="activities-meta">{t('countries.sources.limits')}</p>
            </details>
          </>
        )}
      </Section>
    </>
  );
}
