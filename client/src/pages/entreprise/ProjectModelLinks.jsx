import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FolderKanban } from 'lucide-react';
import { MODEL_OF_PUBLIC, loadProjectModels } from '../projets/projectModels.js';

// 2026-12-15 (the client: « le référentiel de gestion de projet doit avoir des intégrations pour chaque public
// cible, tout comme les schémas comptables »): in the organisation's space, the project model of its public — what
// it is for, its mode and its first steps — with the way to the model and to a new project file.
export function ProjectModelLinks({ publicKey, href = null }) {
  const { t, i18n } = useTranslation();
  const id = MODEL_OF_PUBLIC[publicKey] ?? null;
  const [model, setModel] = useState(null);
  useEffect(() => {
    if (!id) return undefined;
    let alive = true;
    loadProjectModels(i18n.language)
      .then((data) => alive && setModel(data.models.find((m) => m.id === id) ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id, i18n.language]);
  if (!id || !model) return null;
  return (
    <aside className="schema-links project-model-links" aria-labelledby="project-model-links">
      <h2 id="project-model-links" className="pilot-subtitle">
        <FolderKanban size={16} aria-hidden="true" /> {t('projectModelLinks.title')}
      </h2>
      <p>
        <strong>{model.title}</strong> — {model.summary}
      </p>
      {model.mode && (
        <p className="inv-muted">
          {t('projectModelLinks.mode')} : {model.mode}
        </p>
      )}
      {model.steps?.length > 0 && (
        <ol>
          {model.steps.slice(0, 4).map(([step]) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
      {/* R60-67 (24/12): the spaces are closed to one another — no way out to the project space; only, from the
          home, the space's own Projects tab. */}
      {href && (
        <p className="project-model-actions">
          <Link to={href}>{t('projectModelLinks.create')}</Link>
        </p>
      )}
    </aside>
  );
}
