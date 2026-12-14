import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { matchScreens, moveInPanel } from '../../lib/screenSearch.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import ReferenceResults from './ReferenceResults.jsx';
import { useReferenceSearch } from '../../lib/referenceSearch.js';
import './GlobalSearch.css';

// Screen search of the windows other than the budget application (2026-12-08):
// the professional and international spaces, the Académie and the
// administration. It searches the screens of the window's own menu
// (`screens`, built by its layout), with the forgiving matcher of
// lib/screenSearch.js. Keyboard: Ctrl+K (or ⌘K) to search, ↑/↓ to choose,
// Enter to open, Escape to close.
export default function ScreenSearch({ screens, references = false }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef(null);
  const panel = useRef(null);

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

  const matches = matchScreens(query, screens);
  // R45-A: the professional windows also find the references (SCF, CNRC, ANAE, forms, publics, countries).
  const found = useReferenceSearch(references ? query : '');
  const close = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <div
      className="global-search"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          close();
          input.current?.blur();
        } else moveInPanel(event, panel.current, input.current);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <div className="global-search-box">
        <Search size={16} aria-hidden="true" />
        <label className="sr-only" htmlFor="screen-search-input">
          {fieldLabel(t('search.screensLabel'))}
        </label>
        <input
          ref={input}
          id="screen-search-input"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            // Enter in the field opens the best match.
            if (event.key === 'Enter' && matches[0]) {
              event.preventDefault();
              panel.current?.querySelector('a[href]')?.click();
            }
          }}
          placeholder={t('search.screensPlaceholder')}
          title={t('search.shortcut')}
        />
        {query && (
          <button type="button" className="global-search-clear" onClick={close} aria-label={t('search.clear')}>
            <X size={14} aria-hidden="true" />
          </button>
        )}
      </div>

      {open && query.trim().length >= 2 && (
        <div className="global-search-panel" ref={panel}>
          {matches.length === 0 && found.length === 0 && (
            <div className="global-search-empty">
              <p>{t('search.noResults', { query })}</p>
              <p className="fin-hint">{t('search.screensNoResultsHint')}</p>
            </div>
          )}
          {matches.length > 0 && (
            <div className="global-search-group">
              <h3>{t('search.groups.actions')}</h3>
              {matches.map((screen) => (
                <Link key={screen.to} to={screen.to} className="global-search-item" onClick={close}>
                  {screen.label}
                  {screen.section && <span className="global-search-where">{screen.section}</span>}
                </Link>
              ))}
            </div>
          )}
          {references && <ReferenceResults query={query} base="/outils" onPick={close} />}
        </div>
      )}
    </div>
  );
}
