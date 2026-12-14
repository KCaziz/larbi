import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpenCheck } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import { languageOf, matches } from './referentielData.js';
import './FiscalSocial.css';

// R45-A (2026-12-14): « le SCF il faut l'intégrer dans le moteur de recherche » — the official nomenclature of the
// Système comptable financier (arrêté du 26/07/2008, JO 19/2009), from the client's document
// FINCLUDIA_PRO_SCF_Officiel_Nomenclature_Etats_Financiers: 336 accounts of classes 1 to 7, the 69 two-digit accounts
// and their published subdivisions. Static, one file per language, loaded on demand; the global search reads it too.
const loaders = {
  fr: () => import('../../data/scf/fr.json'),
  en: () => import('../../data/scf/en.json'),
  ar: () => import('../../data/scf/ar.json'),
};
const CLASSES = ['1', '2', '3', '4', '5', '6', '7'];

export default function ScfPage() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const lang = languageOf(i18n.language);
  const [state, setState] = useState({ lang: null, rows: null, failed: false });
  const [query, setQuery] = useState('');
  const [klass, setKlass] = useState('');
  useDocumentMeta(t('scf.title'), t('scf.intro'));

  useEffect(() => {
    let alive = true;
    loaders[lang]()
      .then((module) => alive && setState({ lang, rows: module.default.accounts, failed: false }))
      .catch(() => alive && setState({ lang, rows: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [lang]);
  const rows = state.lang === lang ? state.rows : null;

  const found = useMemo(() => {
    if (!rows) return [];
    const byCode = /^\d+$/.test(query.trim());
    return rows.filter(([code, label]) => (!klass || code.startsWith(klass)) && (byCode ? code.startsWith(query.trim()) : matches(query, [code, label])));
  }, [rows, query, klass]);

  useEffect(() => {
    if (!rows || !hash) return;
    document.getElementById(`scf-${decodeURIComponent(hash.slice(1))}`)?.scrollIntoView({ block: 'center' });
  }, [rows, hash]);

  return (
    <>
      <PageHeader icon={BookOpenCheck} title={t('scf.title')} subtitle={t('scf.intro')} />
      <Section>
        <FiscalSocialTabs current="scf" />
        <div className="narrow">
          <Notice variant="info">{t('scf.note')}</Notice>
        </div>
        <div className="activities-filters">
          <div className="form-field">
            <label htmlFor="scf-search">{fieldLabel(t('scf.search'))}</label>
            <input id="scf-search" type="search" value={query} placeholder={t('scf.placeholder')} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="scf-class">{fieldLabel(t('scf.class'))}</label>
            <select id="scf-class" value={klass} onChange={(event) => setKlass(event.target.value)}>
              <option value="">{t('scf.allClasses')}</option>
              {CLASSES.map((key) => (
                <option key={key} value={key}>
                  {key} — {t(`scf.classes.${key}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {state.failed && <ErrorState message={t('state.loadError')} onRetry={() => window.location.reload()} />}
        {!state.failed && !rows && <LoadingState />}
        {rows && (
          <>
            <p className="tools-count" aria-live="polite">
              {t('scf.count', { count: found.length })}
            </p>
            {CLASSES.filter((key) => found.some(([code]) => code.startsWith(key))).map((key) => (
              <section key={key} aria-labelledby={`scf-class-${key}`}>
                <h2 id={`scf-class-${key}`} className="referentiel-subtitle">
                  {t('scf.classTitle', { n: key, name: t(`scf.classes.${key}`) })} · {t(key <= '5' ? 'scf.balanceSheet' : 'scf.incomeStatement')}
                </h2>
                <ul className="scf-list">
                  {found
                    .filter(([code]) => code.startsWith(key))
                    .map(([code, label, frame, page]) => (
                      <li key={code} id={`scf-${code}`} className={frame ? 'scf-frame' : 'scf-sub'}>
                        <span className="activities-code">{code}</span> <span>{label}</span>
                        <span className="activities-meta"> · {t('scf.page', { page })}</span>
                      </li>
                    ))}
                </ul>
              </section>
            ))}
          </>
        )}
      </Section>
    </>
  );
}
