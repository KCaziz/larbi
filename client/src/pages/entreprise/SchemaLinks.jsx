import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Workflow } from 'lucide-react';
import { SCHEMA_CHAPTERS_OF_TAB, SCHEMAS_OF_PUBLIC, chaptersOfSubset } from '../outils/schemaChapters.js';
import { useReferenceBase } from '../../lib/useToolsBase.js';

// R45-D (2026-12-15, complément 2): « le document schéma comptable, c'est des informations à intégrer dans les
// différents compartiments » — under each compartment, the chapters of accounting schemes of its operations.
// 2026-12-16 (test.txt A4): a public keeping a cash accounting is led to its own schemes only (?public=PUB-02).
export function SchemaLinks({ tab, publicKey = null }) {
  const { t } = useTranslation();
  const base = useReferenceBase();
  const subset = SCHEMAS_OF_PUBLIC[publicKey] ?? null;
  const all = SCHEMA_CHAPTERS_OF_TAB[tab];
  const chapters = all && subset ? chaptersOfSubset(subset, all) : all;
  if (!chapters?.length) return null;
  const only = subset ? `&public=${publicKey}` : '';
  return (
    <aside className="schema-links" aria-labelledby={`schema-links-${tab}`}>
      <h2 id={`schema-links-${tab}`} className="pilot-subtitle">
        <Workflow size={16} aria-hidden="true" /> {t('schemas.linksTitle')}
      </h2>
      <p className="inv-muted">{t('schemas.linksIntro')}</p>
      <ul>
        {chapters.map((c) => (
          <li key={c}>
            <Link to={`${base}/schemas-comptables?chapitre=${c}${only}`}>{t(`schemas.chapters.${c}`)}</Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
