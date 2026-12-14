import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { SEARCH_SCREENS } from '../../config/searchScreens.js';
import { matchScreens, moveInPanel } from '../../lib/screenSearch.js';
import ReferenceResults from './ReferenceResults.jsx';
import { useReferenceSearch } from '../../lib/referenceSearch.js';
import './GlobalSearch.css';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// Global search (P6-20), screen C22, onglet « 12_Recherche ». One bar:
// screens (local, instant), then this account's own data and goals (the
// server, strictly cloistered by owner), then "Apprendre" (public content,
// its own existing search). No generative interpretation anywhere — every
// match is a literal substring, on the query or one of its configured
// synonyms.
export default function GlobalSearch() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  const input = useRef(null);
  const panel = useRef(null);
  // Ctrl+K (⌘K): straight to the search, from anywhere in the application.
  useEffect(() => {
    const onKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  function onChange(value) {
    setQuery(value);
    setOpen(true);
    clearTimeout(timer.current);
    if (value.trim().length < 2) {
      setResults(null);
      return;
    }
    timer.current = setTimeout(() => runSearch(value), 250);
  }

  async function runSearch(value) {
    setLoading(true);
    try {
      const [fin, apprendre] = await Promise.all([
        api.get(`/fin/recherche?q=${encodeURIComponent(value)}`),
        api.get(`/apprendre?query=${encodeURIComponent(value)}`).catch(() => null),
      ]);
      setResults({ ...fin, apprendre: apprendre ?? { terms: [], guides: [] } });
    } catch {
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  const normalisedQuery = query.trim().toLowerCase();
  // 2026-12-08: the forgiving matcher (accents, several words, a word begun,
  // one typo), best first; the French name also finds the screen in English
  // or Arabic.
  const fr = i18n.getFixedT('fr');
  const screenMatches = matchScreens(
    query,
    SEARCH_SCREENS.map((screen) => ({ to: screen.to, label: t(screen.labelKey), keywords: screen.keywords, alt: i18n.language === 'fr' ? [] : [fr(screen.labelKey)] })),
    6,
  );

  const references = useReferenceSearch(query);
  const hasAnyResult =
    screenMatches.length > 0 ||
    references.length > 0 ||
    (results &&
      (results.mesDonnees?.transactions?.length > 0 ||
        results.mesDonnees?.budgets?.length > 0 ||
        results.mesDonnees?.debts?.length > 0 ||
        results.objectifs?.length > 0 ||
        results.formations?.length > 0 ||
        results.apprendre?.terms?.length > 0 ||
        results.apprendre?.guides?.length > 0));

  function close() {
    setOpen(false);
    setQuery('');
    setResults(null);
  }

  return (
    <div
      className="global-search"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          close();
          input.current?.blur();
        } else moveInPanel(event, panel.current, input.current);
      }}
    >
      <div className="global-search-box">
        <Search size={16} aria-hidden="true" />
        <label className="sr-only" htmlFor="global-search-input">
          {fieldLabel(t('search.label'))}
        </label>
        <input
          ref={input}
          id="global-search-input"
          type="search"
          value={query}
          onChange={(event) => onChange(event.target.value)}
          onFocus={() => setOpen(true)}
          placeholder={t('search.placeholder')}
          title={t('search.shortcut')}
          autoComplete="off"
        />
        {query && (
          <button type="button" className="global-search-clear" onClick={close} aria-label={t('search.clear')}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && normalisedQuery.length >= 2 && (
        <div className="global-search-panel" ref={panel}>
          {loading && <p className="global-search-loading">{t('search.loading')}</p>}

          {!loading && !hasAnyResult && (
            <div className="global-search-empty">
              <p>{t('search.noResults', { query })}</p>
              <p className="fin-hint">{t('search.noResultsHint')}</p>
            </div>
          )}

          {screenMatches.length > 0 && (
            <SearchGroup title={t('search.groups.actions')}>
              {screenMatches.map((screen) => (
                <Link key={screen.to} to={screen.to} className="global-search-item" onClick={close}>
                  {screen.label}
                </Link>
              ))}
            </SearchGroup>
          )}

          {results?.mesDonnees && (results.mesDonnees.transactions.length > 0 || results.mesDonnees.budgets.length > 0 || results.mesDonnees.debts.length > 0 || results.mesDonnees.accounts?.length > 0) && (
            <SearchGroup title={t('search.groups.mesDonnees')}>
              {results.mesDonnees.transactions.map((row) => (
                <Link key={`tx-${row.id}`} to={`/app/mouvements/${row.id}`} className="global-search-item" onClick={close}>
                  {row.note || t('search.noLabel')} — {formatAmount(i18n.language, row.value, row.currency)} ({formatDate(i18n.language, row.occurredAt)})
                </Link>
              ))}
              {(results.mesDonnees.accounts ?? []).map((row) => (
                <Link key={`ac-${row.id}`} to={`/app/comptes/${row.id}`} className="global-search-item" onClick={close}>
                  {row.label}
                </Link>
              ))}
              {results.mesDonnees.budgets.map((row) => (
                <Link key={`bg-${row.id}`} to={`/app/budgets/${row.id}`} className="global-search-item" onClick={close}>
                  {row.label}
                </Link>
              ))}
              {results.mesDonnees.debts.map((row) => (
                <Link key={`dt-${row.id}`} to="/app/dettes" className="global-search-item" onClick={close}>
                  {row.label}
                </Link>
              ))}
            </SearchGroup>
          )}

          {results?.objectifs?.length > 0 && (
            <SearchGroup title={t('search.groups.objectifs')}>
              {results.objectifs.map((row) => (
                <Link key={row.id} to={`/app/objectifs/${row.id}`} className="global-search-item" onClick={close}>
                  {row.label}
                </Link>
              ))}
            </SearchGroup>
          )}

          {results?.formations?.length > 0 && (
            <SearchGroup title={t('search.groups.formations')}>
              {results.formations.map((row) => (
                <Link key={`fo-${row.id}`} to={`/app/formation/${row.slug}`} className="global-search-item" onClick={close}>
                  {row.title}
                </Link>
              ))}
            </SearchGroup>
          )}

          {results?.apprendre && (results.apprendre.terms?.length > 0 || results.apprendre.guides?.length > 0) && (
            <SearchGroup title={t('search.groups.apprendre')}>
              {(results.apprendre.terms ?? []).map((term) => (
                <Link key={`term-${term.slug}`} to={`/app/apprendre/termes/${term.slug}`} className="global-search-item" onClick={close}>
                  {term.title}
                </Link>
              ))}
              {(results.apprendre.guides ?? []).map((guide) => (
                <Link key={`guide-${guide.slug}`} to={`/app/apprendre/guides/${guide.slug}`} className="global-search-item" onClick={close}>
                  {guide.title}
                </Link>
              ))}
            </SearchGroup>
          )}

          {/* R45-A: the SCF, CNRC, ANAE (micro-importation included) codes, forms, publics and countries. */}
          <ReferenceResults query={query} base="/app/outils" onPick={close} />

          <SearchGroup title={t('search.groups.explorer')}>
            <p className="fin-hint">{t('search.explorerHint')}</p>
          </SearchGroup>
        </div>
      )}
    </div>
  );
}

function SearchGroup({ title, children }) {
  return (
    <div className="global-search-group">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
