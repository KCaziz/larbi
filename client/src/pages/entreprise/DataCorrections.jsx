import { useTranslation } from 'react-i18next';
import { ClipboardCheck } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';

// ECR-0005 (2026-12-23) — « Centre de correction des données »: what should be corrected, gathered on one screen. The server computes it
// on the spot; each group says where to correct it and opens that part of the space.

export function DataCorrectionsPanel({ onOpen }) {
  const { t } = useTranslation();
  const state = useApi('/fin/entreprise/corrections');
  const data = state.data;
  if (!data) return state.status === 'loading' ? <LoadingState /> : null;
  return (
    <section aria-labelledby="corrections-title">
      <h2 id="corrections-title">
        <ClipboardCheck size={18} aria-hidden="true" /> {t('business.corrections.title')}
      </h2>
      <p className="business-blocked-intro">{t('business.corrections.intro')}</p>
      {data.ok ? (
        <p className="inv-muted" role="status">{t('business.corrections.none')}</p>
      ) : (
        <>
          <p role="status">{t('business.corrections.total', { count: data.total })}</p>
          {data.groups.map((group) => (
            <div key={group.area} className="tools-answer">
              <h3>{t(`business.corrections.areas.${group.area}`, { count: group.count })}</h3>
              <ul className="trade-pieces">
                {group.items.map((item, index) => (
                  <li key={`${item.kind}-${item.id ?? index}`}>
                    <span>
                      {t(`business.corrections.kinds.${item.kind}`)}
                      {item.ref ? ` — ${item.ref}` : ''}
                      {item.project ? <span className="inv-muted"> · {item.project}</span> : null}
                    </span>
                  </li>
                ))}
              </ul>
              {group.count > group.items.length && <p className="inv-muted">{t('business.corrections.more', { count: group.count - group.items.length })}</p>}
              <Button type="button" variant="secondary" onClick={() => onOpen?.(group.tab)}>
                {t('business.corrections.open', { part: t(`business.pilot.tabs.${group.tab}`) })}
              </Button>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
