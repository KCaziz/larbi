import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import DocumentReader, { DocTable } from '../outils/DocumentReader.jsx';
import { loadProjectModels } from './projectModels.js';
import '../outils/FiscalSocial.css';
import './Projects.css';

// R45-C (2026-12-15, complément 2): « il faut intégrer le dossier » — the client's « Référentiel unique de gestion de
// projet » (version 2.0, December 2026) in the project space: the twelve business models GP01 to GP12, each with its
// steps, controls, indicators and risks, its SWOT, its SMART objectives and its chronogram; then the method (common
// base, SWOT, SMART, BMC, execution, financial integration, adaptation, worked cases, specifications, forms).
// Written in French; since I.6 (2026-12-16) also translated into English and Arabic (gp.en.json / gp.ar.json).

function ModelCard({ model, open = false }) {
  const plan = model.plan ?? {};
  const unit = plan.unit === 'M' ? 'M' : 'S';
  return (
    <details className="gp-card" id={model.id} open={open || undefined}>
      <summary>
        <span className="activities-code">{model.id}</span> {model.title}
      </summary>
      <p>{model.summary}</p>
      {model.mode && <p><strong>Mode :</strong> {model.mode}</p>}
      {model.variants && <p><strong>Variantes :</strong> {model.variants}</p>}
      <DocTable rows={[['Étape', 'Actions principales', 'Preuve / livrable'], ...model.steps]} />
      <h4>Checklist de contrôle</h4>
      <ul>{model.checklist.map((c) => <li key={c}>{c}</li>)}</ul>
      {model.indicators && <p><strong>Indicateurs :</strong> {model.indicators.join(' ; ')}</p>}
      {model.risks && <p><strong>Risques prioritaires :</strong> {model.risks.join(', ')}</p>}
      {plan.title && <h4>{plan.title}</h4>}
      {plan.horizon && <p>{plan.horizon}</p>}
      {plan.swot && (
        <DocTable
          rows={[
            ['S • Forces', 'W • Faiblesses', 'O • Opportunités', 'T • Menaces'],
            ...Array.from({ length: Math.max(...Object.values(plan.swot).map((l) => l.length)) }, (_, i) => ['S', 'W', 'O', 'T'].map((k) => plan.swot[k][i] ?? '')),
          ]}
        />
      )}
      {plan.tows && <p className="inv-muted">{plan.tows}</p>}
      {plan.objectives && (
        <ul>{plan.objectives.map((o) => <li key={o.id}><strong>{o.id}</strong> — {o.text}</li>)}</ul>
      )}
      {plan.activities && (
        <DocTable
          rows={[
            ['Activité', ...Array.from({ length: 6 }, (_, i) => `${unit}${i + 1}`), 'Prérequis', 'Responsable : preuve'],
            ...plan.activities.map((a) => [`${a.id} ${a.label}`, ...a.windows.map((w) => (w ? '●' : '')), a.prereq, a.owner]),
          ]}
        />
      )}
      {plan.adaptation && <p>{plan.adaptation}</p>}
      {model.link && <p className="inv-muted">{model.link}</p>}
    </details>
  );
}

export function ProjectGuide() {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState(null);
  // 2026-12-15: a model opened from its public (« #GP01 »), unfolded and shown.
  const { hash } = useLocation();
  useEffect(() => {
    let alive = true;
    loadProjectModels(i18n.language)
      .then((d) => alive && setData(d))
      .catch(() => alive && setData({ models: [], sections: [] }));
    return () => {
      alive = false;
    };
  }, [i18n.language]);
  useEffect(() => {
    if (data && hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [data, hash]);
  if (!data) return <LoadingState />;
  return (
    <section aria-labelledby="project-guide" className="project-guide">
      <p className="business-blocked-intro">{t('projectsSpace.guide.intro')}</p>
      {!i18n.language.startsWith('fr') && <Notice variant="info">{t('docReader.translated')}</Notice>}
      <div lang="fr" dir="ltr">
        <h3 id="project-guide" className="pilot-subtitle">{t('projectsSpace.guide.models')}</h3>
        <div className="gp-list">
          {data.models.map((m) => (
            <ModelCard key={m.id} model={m} open={hash === `#${m.id}`} />
          ))}
        </div>
        <h3 className="pilot-subtitle">{t('projectsSpace.guide.method')}</h3>
        <DocumentReader idPrefix="gp" sections={data.sections} />
      </div>
    </section>
  );
}
