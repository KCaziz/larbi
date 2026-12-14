import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { referenceLink, useReferenceSearch } from '../../lib/referenceSearch.js';

// R45-A: the references found by a search bar (SCF accounts, CNRC and ANAE codes, forms, publics, countries), each
// leading to its page; « Voir tout » when a list has more than the few shown.
export default function ReferenceResults({ query, base, onPick }) {
  const { t } = useTranslation();
  const groups = useReferenceSearch(query);
  if (groups.length === 0) return null;
  return (
    <div className="global-search-group">
      <h3>{t('search.groups.references')}</h3>
      {groups.map(({ group, items, total }) => (
        <div key={group} className="global-search-subgroup">
          <p className="global-search-where">{t(`search.references.${group}`)}</p>
          {items.map((item) => (
            <Link key={`${group}-${item.code}`} to={referenceLink(base, group, item.code, query)} className="global-search-item" onClick={onPick}>
              <span className="activities-code">{item.code}</span> {item.label}
            </Link>
          ))}
          {total > items.length && (group === 'anae' || group === 'cnrc' || group === 'scf') && (
            <Link to={group === 'scf' ? `${base}/scf` : `${base}/activites?source=${group}&q=${encodeURIComponent(query.trim())}`} className="global-search-item global-search-more" onClick={onPick}>
              {t('search.references.more', { count: total })}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
