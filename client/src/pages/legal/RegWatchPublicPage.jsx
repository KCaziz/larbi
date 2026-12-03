import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ExternalLink, Search, ShieldAlert } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatDate } from '../../lib/format.js';
import { useDocumentMeta } from '../../lib/useDocumentMeta.js';
import PageHeader from '../../components/layout/PageHeader.jsx';
import Section from '../../components/ui/Section.jsx';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import ErrorState from '../../components/ui/ErrorState.jsx';
import '../entreprise/Watch.css';

// R25 (2026-12-02): the public page of the regulatory watch — the rules
// published after a human validation, in force or coming, each with its
// official source. Which ones concern an organisation is said in its space.
export default function RegWatchPublicPage() {
  const { t, i18n } = useTranslation();
  useDocumentMeta(t('regWatch.publicTitle'), t('regWatch.publicIntro'));
  const watch = useApi('/veille');
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState('');
  const rules = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return (watch.data?.rules ?? []).filter((rule) => (!theme || rule.theme === theme) && (!q || [rule.title, rule.summary, rule.reference].some((v) => v?.toLocaleLowerCase().includes(q))));
  }, [watch.data, query, theme]);
  const date = (value) => (value ? formatDate(i18n.language, value) : '—');

  return (
    <>
      <PageHeader icon={ShieldAlert} title={t('regWatch.publicTitle')} subtitle={t('regWatch.publicIntro')} />
      <Section>
        <div className="watch">
          {watch.status === 'loading' && !watch.data ? (
            <LoadingState />
          ) : watch.status === 'error' ? (
            <ErrorState message={t('state.loadError')} onRetry={watch.reload} />
          ) : (
            <>
              <div className="watch-filters">
                <label className="watch-search">
                  <Search size={16} aria-hidden="true" />
                  <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('regWatch.search')} aria-label={t('regWatch.search')} />
                </label>
                <select value={theme} onChange={(e) => setTheme(e.target.value)} aria-label={t('regWatch.theme')}>
                  <option value="">{t('regWatch.allThemes')}</option>
                  {watch.data.themes.map((key) => (
                    <option key={key} value={key}>
                      {t(`regWatch.themes.${key}`)}
                    </option>
                  ))}
                </select>
              </div>
              {rules.length === 0 ? (
                <div className="watch-empty">
                  <ShieldAlert size={28} aria-hidden="true" />
                  <p>{t('regWatch.publicEmpty')}</p>
                </div>
              ) : (
                <ul className="watch-list">
                  {rules.map((rule) => (
                    <li key={rule.id} className={`watch-card theme-${rule.theme}`}>
                      <div className="watch-card-top">
                        <span className="watch-theme">{t(`regWatch.themes.${rule.theme}`)}</span>
                        <span className={`watch-state state-${rule.state}`}>{rule.state === 'upcoming' ? t('regWatch.when.upcoming', { date: date(rule.effectiveFrom) }) : t('regWatch.when.inForce', { date: date(rule.effectiveFrom) })}</span>
                      </div>
                      <h3>{rule.title}</h3>
                      <p className="watch-ref">
                        {rule.reference}
                        {rule.article ? ` · ${rule.article}` : ''}
                        {rule.authority ? ` · ${rule.authority}` : ''}
                      </p>
                      <p className="watch-summary">{rule.summary}</p>
                      {rule.sourceUrl && (
                        <div className="watch-actions">
                          <a className="btn btn-secondary" href={rule.sourceUrl} target="_blank" rel="noopener noreferrer">
                            <ExternalLink size={15} aria-hidden="true" /> {t('regWatch.source')}
                          </a>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="watch-empty">
                <p>{t('regWatch.publicCta')}</p>
                <Button to="/inscription?espace=professionnel" arrow>
                  {t('regWatch.publicCtaButton')}
                </Button>
              </div>
              <p className="watch-disclaimer">{t('regWatch.disclaimer')}</p>
            </>
          )}
        </div>
      </Section>
    </>
  );
}
