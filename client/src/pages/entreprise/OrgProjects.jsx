import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ExternalLink, FolderKanban } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { openProjectsOf } from '../../lib/organisation.js';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import Notice from '../../components/ui/Notice.jsx';
import { ProjectDossier } from '../projets/ProjectDossier.jsx';
import { NewProject } from '../projets/ProjectsSpacePage.jsx';
import { ProjectModelLinks } from './ProjectModelLinks.jsx';

// test.txt B1 (2026-12-16, the client: « il n'y a que le référentiel, les intégrations n'ont pas été faites »): the
// Projects tab of an organisation is the project file itself — its projects, the file of the one chosen (model of
// the public, tools chosen and ordered, SWOT, SMART, BMC, chronogram, checklist, indicators) — no longer a door to
// the project space. The milestones, costs, dashboard and risks stay in the project space, one click away.
const MORE = [
  ['dashboard', 'tableau-de-bord'],
  ['milestones', 'jalons'],
  ['costs', 'couts'],
  ['risks', 'risques'],
];

export function OrgProjects({ business, can, run: report }) {
  const { t } = useTranslation();
  const space = useApi('/fin/entreprise/projets');
  const [chosen, setChosen] = useState(null);
  const run = async (action, okKey) => {
    const done = await report(action, okKey);
    if (done) space.reload();
    return done;
  };
  if (space.status === 'loading' && !space.data) return <LoadingState />;
  if (!space.data) return <Notice variant="info">{t('projectsSpace.noAccess')}</Notice>;
  const frame = space.data.cadre ?? { types: [], fonctions: [] };
  const org = space.data.organisation;
  const has = (fn) => frame.fonctions.includes(fn);
  const projects = space.data.projets ?? [];
  const project = projects.find((p) => p.id === chosen) ?? projects[0] ?? null;
  const toSpace = () => openProjectsOf(business.id);

  return (
    <section aria-labelledby="org-projects-title" className="org-projects">
      <h2 id="org-projects-title">
        <FolderKanban size={18} aria-hidden="true" /> {t('orgProjects.title')}
      </h2>
      <p className="business-blocked-intro">{t('orgProjects.intro')}</p>
      {!project ? (
        <>
          <ProjectModelLinks publicKey={business.publicKey} />
          {can('project.manage') ? (
            <>
              <h3 className="pilot-subtitle">{t('orgProjects.first')}</h3>
              <NewProject frame={frame} org={org} has={has} run={run} />
            </>
          ) : (
            <p className="business-empty">{t('projectsSpace.noProject')}</p>
          )}
        </>
      ) : (
        <>
          <div className="inv-actions">
            {projects.length > 1 && (
              <label className="pilot-inline">
                {fieldLabel(t('projectsSpace.project'))}
                <select id="org-project-pick" value={project.id} onChange={(e) => setChosen(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} · ${p.name}` : p.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span className="org-projects-more">
              {MORE.map(([key, slug]) => (
                <Link key={key} to={`/projets/${slug}?projet=${project.id}`} onClick={toSpace}>
                  {t(`projectsSpace.nav.${key}`)}
                </Link>
              ))}
              <Link to="/projets/nouveau" onClick={toSpace}>
                {t('projectsSpace.nav.create')}
              </Link>
              <Link to="/projets" onClick={toSpace}>
                <ExternalLink size={14} aria-hidden="true" /> {t('orgProjects.openSpace')}
              </Link>
            </span>
          </div>
          <h3 className="pilot-subtitle">{t('orgProjects.dossierOf', { name: project.name })}</h3>
          <ProjectDossier key={project.id} project={project} frame={frame} run={run} publicKey={business.publicKey} />
        </>
      )}
    </section>
  );
}
