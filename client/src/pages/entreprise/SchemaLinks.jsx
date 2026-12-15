import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { SCHEMA_CHAPTERS_OF_TAB } from '../outils/schemaChapters.js';

// R45-D (2026-12-15, complément 2): « le document schéma comptable, c'est des informations à intégrer dans les
// différents compartiments » — under each compartment, the chapters of accounting schemes of its operations.
export function SchemaLinks({ tab }) {
  const { t } = useTranslation();
  const chapters = SCHEMA_CHAPTERS_OF_TAB[tab];
  if (!chapters) return null;
  return (
    <aside className="schema-links" aria-labelledby={`schema-links-${tab}`}>
      <h2 id={`schema-links-${tab}`} className="pilot-subtitle">
        <Workflow size={16} aria-hidden="true" /> {t('schemas.linksTitle')}
      </h2>
      <p className="inv-muted">{t('schemas.linksIntro')}</p>
      <ul>
        {chapters.map((c) => (
          <li key={c}>
            <Link to={`/outils/schemas-comptables?chapitre=${c}`}>{t(`schemas.chapters.${c}`)}</Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
