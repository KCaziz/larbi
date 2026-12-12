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
import './FiscalSocial.css';

// R44-07 (2026-12-12): the « Référentiel Algérie 2026 » of the client, read-only — the legal forms (tab Formes),
// the publics with their checklists (tabs Publics and Checklists) and the international circuits (tab
// International). The checklists are kept per organisation on its company file (ReferentielChecklist.jsx).
const ICONS = { formes: Building2, publics: Users, international: Globe2 };
const FIELDS = {
  formes: ['nature', 'partners', 'capital', 'liability', 'management', 'tax', 'social', 'creation'],
  publics: ['definition', 'forms', 'tax', 'social', 'creation', 'accounting', 'dashboard'],
  international: ['public', 'rule', 'file'],
};
const LIST = { formes: 'forms', publics: 'publics', international: 'international' };
const TITLE = { formes: 'name', publics: 'name', international: 'circuit' };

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
                    {screen === 'formes' && <span className="activities-badge">{row.nature}</span>}
                  </div>
                  <dl className="referentiel-facts">
                    {FIELDS[screen]
                      .filter((field) => !(screen === 'formes' && field === 'nature'))
                      .map((field) => (
                        <div key={field}>
                          <dt>{t(`referentiel.fields.${screen}.${field}`)}</dt>
                          <dd>
                            {field === 'forms' && row.formIds.length > 0
                              ? row.formIds.map((id, index) => (
                                  <span key={id}>
                                    {index > 0 && ', '}
                                    <Link to={{ pathname: `${base}/formes`, hash: id }} title={formName(id)}>
                                      {id}
                                    </Link>
                                  </span>
                                ))
                              : row[field]}
                            {/* « Projet, puis J05/J06 ou autre »: the words around the codes are kept. */}
                            {field === 'forms' && row.formIds.length > 0 && row.forms.replace(/J\d\d|[\s/–,-]/g, '') && <span className="activities-meta"> ({row.forms})</span>}
                          </dd>
                        </div>
                      ))}
                  </dl>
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
          </>
        )}
      </Section>
    </>
  );
}
