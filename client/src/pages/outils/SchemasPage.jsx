import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { formatNumber } from '../../lib/format.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import DocumentReader from './DocumentReader.jsx';
import { matches } from './referentielData.js';
import { SCHEMA_CHAPTERS, SCHEMAS_OF_PUBLIC, loadSchemas } from './schemaChapters.js';
import './FiscalSocial.css';

// R45-D (2026-12-15, complément 2): « le document schéma comptable … les schémas comptables dépendent de chaque
// opération » — the 185 entries E001 to E185 of the client's manual (« Comptabilité algérienne : du SCF aux écritures
// et aux états financiers »), each balanced, with its justification; and the text of the manual around them. Each
// compartment links to its chapter (?chapitre=02); the ledger's new entry form starts from a scheme. Written in
// French; since I.6 (2026-12-16) also translated into English and Arabic (schemas.en.json / schemas.ar.json).

function SchemaSide({ lines, lang }) {
  return (
    <ul className="schema-lines">
      {lines.map((l, i) => (
        <li key={i}>
          <span className="activities-code">{l.account}</span> {l.label}
          {l.amount !== null && <span className="schema-amount">{formatNumber(lang, l.amount)}</span>}
        </li>
      ))}
    </ul>
  );
}

export function SchemaCard({ schema }) {
  const { t, i18n } = useTranslation();
  return (
    <article className="schema-card" id={`schema-${schema.id}`}>
      <h3>
        <span className="activities-code">{schema.id}</span> {schema.title}
      </h3>
      <div className="schema-sides">
        <div>
          <p className="schema-side-title">{t('schemas.debit')}</p>
          <SchemaSide lines={schema.debit} lang={i18n.language} />
        </div>
        <div>
          <p className="schema-side-title">{t('schemas.credit')}</p>
          <SchemaSide lines={schema.credit} lang={i18n.language} />
        </div>
      </div>
      {schema.note && <p className="inv-muted">{schema.note}</p>}
    </article>
  );
}

export default function SchemasPage() {
  const { t, i18n } = useTranslation();
  const { hash } = useLocation();
  const [params, setParams] = useSearchParams();
  const chapter = params.get('chapitre') ?? '';
  // test.txt A4: opened from a public keeping a cash accounting, only its schemes (« Voir les 185 » lifts it).
  const publicKey = params.get('public') ?? '';
  const subset = SCHEMAS_OF_PUBLIC[publicKey] ?? null;
  const keep = (next) => setParams({ ...(next.chapitre ? { chapitre: next.chapitre } : {}), ...(next.public ? { public: next.public } : {}) }, { replace: true });
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState('schemas');
  const [state, setState] = useState({ data: null, failed: false });
  useDocumentMeta(t('schemas.title'), t('schemas.intro'));
  useEffect(() => {
    let alive = true;
    loadSchemas(i18n.language)
      .then((data) => alive && setState({ data, failed: false }))
      .catch(() => alive && setState({ data: null, failed: true }));
    return () => {
      alive = false;
    };
  }, [i18n.language]);
  const data = state.data;
  const found = useMemo(() => {
    if (!data) return [];
    return data.schemas.filter((s) => (!subset || subset.includes(s.id)) && (!chapter || s.chapter === chapter) && matches(query, [s.id, s.title, s.note, ...[...s.debit, ...s.credit].map((l) => `${l.account} ${l.label}`)]));
  }, [data, chapter, query, subset]);
  useEffect(() => {
    if (!data || !hash) return;
    document.getElementById(`schema-${decodeURIComponent(hash.slice(1))}`)?.scrollIntoView({ block: 'start' });
  }, [data, hash]);

  return (
    <>
      <PageHeader icon={Workflow} title={t('schemas.title')} subtitle={t('schemas.intro')} />
      <Section>
        <FiscalSocialTabs current="schemas-comptables" />
        <div className="narrow">
          <Notice variant="info">{t('schemas.note')}</Notice>
          {!i18n.language.startsWith('fr') && <Notice variant="info">{t('docReader.translated')}</Notice>}
        </div>
        <div className="fiscal-tabs schema-modes" role="tablist" aria-label={t('schemas.modes')}>
          {['schemas', 'manual'].map((key) => (
            <button key={key} type="button" role="tab" aria-selected={mode === key} aria-current={mode === key ? 'page' : undefined} className="fiscal-tab" onClick={() => setMode(key)}>
              {t(`schemas.mode.${key}`)}
            </button>
          ))}
        </div>
        {state.failed && <ErrorState message={t('state.loadError')} onRetry={() => window.location.reload()} />}
        {!state.failed && !data && <LoadingState />}
        {data && mode === 'schemas' && (
          <>
            <div className="activities-filters">
              <div className="form-field">
                <label htmlFor="schemas-search">{fieldLabel(t('schemas.search'))}</label>
                <input id="schemas-search" type="search" value={query} placeholder={t('schemas.placeholder')} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <div className="form-field">
                <label htmlFor="schemas-chapter">{fieldLabel(t('schemas.chapter'))}</label>
                <select id="schemas-chapter" value={chapter} onChange={(e) => keep({ chapitre: e.target.value, public: subset ? publicKey : '' })}>
                  <option value="">{t('schemas.allChapters')}</option>
                  {SCHEMA_CHAPTERS.map((c) => (
                    <option key={c} value={c}>
                      {t(`schemas.chapters.${c}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {subset && (
              <Notice variant="info">
                {t('schemas.publicSubset', { public: t(`business.org.publics.${publicKey}`), count: subset.length, total: data.schemas.length })}{' '}
                <Link to={{ search: chapter ? `?chapitre=${chapter}` : '' }} replace>
                  {t('schemas.showAll', { total: data.schemas.length })}
                </Link>
              </Notice>
            )}
            <p className="tools-count" aria-live="polite">
              {t('schemas.count', { count: found.length })}
            </p>
            <div lang="fr" dir="ltr" className="schema-list">
              {found.map((s) => (
                <SchemaCard key={s.id} schema={s} />
              ))}
            </div>
          </>
        )}
        {data && mode === 'manual' && (
          <div lang="fr" dir="ltr">
            {data.intro.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <DocumentReader idPrefix="manual" sections={data.sections} skip={(block) => block.schemas} />
          </div>
        )}
      </Section>
    </>
  );
}
