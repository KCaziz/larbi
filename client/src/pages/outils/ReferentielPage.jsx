import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2, Globe2, Users } from 'lucide-react';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import PageHeader from '../../components/layout/PageHeader.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import Section from '../../components/ui/Section.jsx';
import { FiscalSocialTabs } from './FiscalSocialPage.jsx';
import { matches, useReferentiel } from './referentielData.js';
import { PublicRegimeFacts } from './RegimeGuide.jsx';
import { useAuth } from '../../auth/useAuth.js';
import { CLOSEST_MODEL, MODEL_OF_REFERENTIEL_PUBLIC, loadProjectModels } from '../projets/projectModels.js';
import './FiscalSocial.css';

// R44-07 (2026-12-12): the client's référentiel, read-only — the legal forms, the publics with their checklists and
// the international circuits. The checklists are kept per organisation on its company file (ReferentielChecklist.jsx).
// R45-0 (2026-12-14): forms J01–J21 and publics P01–P17 of the « Référentiel juridique, fiscal et comptable 2026 » —
// each form with its decision table, its six creation steps and its obligations after creation; the common steps
// (C-BASE); each public with its qualification, creation path, obligations, dashboard and controls; the reading
// keys (F, C, V, G) and the official sources S01–S24.
const ICONS = { formes: Building2, publics: Users, international: Globe2 };
const FIELDS = {
  formes: ['partners', 'liability', 'nature', 'tax', 'after'],
  publics: ['qualification', 'creation', 'obligations', 'dashboard', 'controls'],
  international: ['public', 'rule', 'file'],
};
const KEYS = ['F01', 'F02', 'F03', 'F04', 'C01', 'C02', 'C03', 'V', 'G'];
const LIST = { formes: 'forms', publics: 'publics', international: 'international' };
const TITLE = { formes: 'name', publics: 'name', international: 'circuit' };

/** The six (or nine) steps of a creation checklist: what to do and the proof or the body to see. */
function Steps({ steps }) {
  const { t } = useTranslation();
  return (
    <ol className="referentiel-actions">
      {steps.map((step) => (
        <li key={step.n}>
          <span className="activities-code">{step.n}</span> <strong>{step.action}</strong>
          <p className="activities-meta">
            {t('referentiel.steps.proof')} {step.proof}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** The codes the texts use (F01 IFU, C03 SCF complet, V to validate…) and the official sources. */
function ReadingKeys({ sources }) {
  const { t } = useTranslation();
  return (
    <details className="referentiel-checklist referentiel-keys">
      <summary>{t('referentiel.keys.title')}</summary>
      <dl className="referentiel-facts">
        {KEYS.map((key) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{t(`referentiel.keys.items.${key}`)}</dd>
          </div>
        ))}
      </dl>
      <h3 className="referentiel-subtitle">{t('referentiel.keys.sources')}</h3>
      <ul className="referentiel-sources">
        {sources.map((source) => (
          <li key={source.id} id={source.id}>
            <span className="activities-code">{source.id}</span> {source.label}
            {source.urls.map((url) => (
              <span key={url}>
                {' · '}
                <a href={url} target="_blank" rel="noopener noreferrer">
                  {new URL(url).hostname.replace(/^www\./, '')}
                </a>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** One action of a checklist: its area, what to do, when, the proof and who to see. */
export function ChecklistActionText({ action }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="referentiel-area">{t(`referentiel.areas.${action.area}`)}</span> <strong>{action.action}</strong>
      <p className="activities-meta">
        {t('referentiel.checklist.due')} {action.due} · {t('referentiel.checklist.proof')} {action.proof} · {t('referentiel.checklist.contact')} {action.contact}
      </p>
    </>
  );
}


// The titles of the project models, loaded once per language for the page of the publics.
const modelTitles = new Map();
function useModelTitles() {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const [, setLoaded] = useState(0);
  useEffect(() => {
    if (modelTitles.has(lang)) return undefined;
    let alive = true;
    loadProjectModels(lang)
      .then((data) => {
        modelTitles.set(lang, Object.fromEntries(data.models.map((m) => [m.id, m.title])));
        if (alive) setLoaded((n) => n + 1);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang]);
  return modelTitles.get(lang) ?? null;
}

/** 2026-12-15 (« des intégrations pour chaque public cible »): the project model a public starts from. */
function PublicProjectModel({ publicId }) {
  const { t } = useTranslation();
  const { status } = useAuth();
  const titles = useModelTitles();
  const id = MODEL_OF_REFERENTIEL_PUBLIC[publicId];
  if (!id || !titles) return null;
  const label = `${id} ${titles[id] ?? ''}`.trim();
  return (
    <div>
      <dt>{t('referentiel.fields.publics.project')}</dt>
      <dd>
        {status === 'authenticated' ? <Link to={{ pathname: '/projets/referentiel', hash: id }}>{label}</Link> : label}
        {CLOSEST_MODEL.includes(publicId) && <span className="activities-meta"> ({t('referentiel.closestModel')})</span>}
      </dd>
    </div>
  );
}
export default function ReferentielPage({ screen }) {
  const { t } = useTranslation();
  const { hash, pathname } = useLocation();
  const base = pathname.startsWith('/app') ? '/app/outils' : '/outils';
  const [query, setQuery] = useState('');
  const { data, failed } = useReferentiel();
  useDocumentMeta(t(`referentiel.${screen}.title`), t(`referentiel.${screen}.intro`));

  const rows = data?.[LIST[screen]];
  const found = useMemo(() => {
    if (!rows) return [];
    return rows.filter((row) => {
      const texts = [row.id, ...Object.values(row).filter((value) => typeof value === 'string')];
      if (screen === 'formes') for (const step of row.steps) texts.push(step.action, step.proof);
      if (screen === 'publics') for (const action of data.checklists[row.id] ?? []) texts.push(action.action);
      return matches(query, texts);
    });
  }, [rows, query, screen, data]);

  // A link to one form or public (#J05, #P13) opens the page on it.
  useEffect(() => {
    if (!rows || !hash) return;
    document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [rows, hash]);

  const formName = (id) => data?.forms.find((form) => form.id === id)?.name ?? id;

  return (
    <>
      <PageHeader icon={ICONS[screen]} title={t(`referentiel.${screen}.title`)} subtitle={t(`referentiel.${screen}.intro`)} />
      <Section>
        <FiscalSocialTabs current={screen} />
        <div className="narrow">
          <Notice variant="info">
            {t(`referentiel.${screen}.note`)} {t('referentiel.disclaimer')}
          </Notice>
        </div>

        <div className="activities-filters">
          <div className="form-field">
            <label htmlFor="referentiel-search">{fieldLabel(t('referentiel.search'))}</label>
            <input id="referentiel-search" type="search" value={query} placeholder={t(`referentiel.${screen}.placeholder`)} onChange={(event) => setQuery(event.target.value)} />
          </div>
        </div>

        {screen === 'formes' && data && (
          <details className="referentiel-checklist referentiel-cbase" id="C-BASE">
            <summary>{t('referentiel.cbase.title', { count: data.cbase.steps.length })}</summary>
            <p className="activities-meta">{t('referentiel.cbase.intro')}</p>
            <Steps steps={data.cbase.steps} />
            <p className="activities-meta">{data.cbase.note}</p>
          </details>
        )}
        {screen !== 'international' && data && <ReadingKeys sources={data.sources} />}

        {failed && <ErrorState message={t('state.loadError')} onRetry={() => window.location.reload()} />}
        {!failed && !rows && <LoadingState />}
        {rows && (
          <>
            <p className="tools-count" aria-live="polite">
              {t('referentiel.count', { count: found.length })}
            </p>
            <ul className="activities-list">
              {found.map((row) => (
                <li key={row.id} id={row.id} className="activities-item referentiel-card">
                  <div className="activities-item-head">
                    <span className="activities-code">{row.id}</span>
                    <h2 className="referentiel-name">{row[TITLE[screen]]}</h2>
                  </div>
                  {row.desc && <p className="referentiel-desc">{row.desc}</p>}
                  <dl className="referentiel-facts">
                    {FIELDS[screen]
                      .filter((field) => row[field])
                      .map((field) => (
                        <div key={field} className={field === 'after' ? 'referentiel-wide' : undefined}>
                          <dt>{t(`referentiel.fields.${screen}.${field}`)}</dt>
                          <dd>{row[field]}</dd>
                        </div>
                      ))}
                    {screen === 'publics' && row.formIds.length > 0 && (
                      <div>
                        <dt>{t('referentiel.fields.publics.forms')}</dt>
                        <dd>
                          {row.formIds.map((id, index) => (
                            <span key={id}>
                              {index > 0 && ', '}
                              <Link to={{ pathname: `${base}/formes`, hash: id }} title={formName(id)}>
                                {id} {formName(id)}
                              </Link>
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                    {/* R45-E: the tax regime and the social contributions of the public. */}
                    {screen === 'publics' && <PublicRegimeFacts publicId={row.id} />}
                    {/* 2026-12-15: the project model of the public (référentiel de gestion de projet, GP01–GP12). */}
                    {screen === 'publics' && <PublicProjectModel publicId={row.id} />}
                  </dl>
                  {screen === 'formes' && (
                    <details className="referentiel-checklist">
                      <summary>{t('referentiel.steps.summary', { count: row.steps.length })}</summary>
                      <Steps steps={row.steps} />
                      <p className="activities-meta">
                        {t('referentiel.steps.cbase')} <a href="#C-BASE">C-BASE</a>
                      </p>
                    </details>
                  )}
                  {screen === 'publics' && data.checklists[row.id] && (
                    <details className="referentiel-checklist">
                      <summary>{t('referentiel.checklist.summary', { count: data.checklists[row.id].length })}</summary>
                      <ol className="referentiel-actions">
                        {data.checklists[row.id].map((action) => (
                          <li key={action.id}>
                            <span className="activities-code">{action.id}</span> <ChecklistActionText action={action} />
                          </li>
                        ))}
                      </ol>
                      <p className="activities-meta">{t('referentiel.checklist.trackHint')}</p>
                    </details>
                  )}
                </li>
              ))}
            </ul>
            {screen === 'formes' && data.notes.map((note) => (
              <p key={note} className="activities-meta">
                {note}
              </p>
            ))}
          </>
        )}
      </Section>
    </>
  );
}
