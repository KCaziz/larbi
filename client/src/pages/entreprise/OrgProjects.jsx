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
import ProjectLifecycle from './ProjectLifecycle.jsx';
import ProjectCharter from './ProjectCharter.jsx';
import ProjectWork from './ProjectWork.jsx';
import ProjectPlanning from './ProjectPlanning.jsx';
import ProjectGp01 from './ProjectGp01.jsx';
import ProjectTrade from './ProjectTrade.jsx';
import ProjectModelSheet from './ProjectModelSheet.jsx';
import ProjectHypotheses from './ProjectHypotheses.jsx';
import ProjectBudget from './ProjectBudget.jsx';
import ProjectAlerts from './ProjectAlerts.jsx';
import ProjectReviews from './ProjectReviews.jsx';
import { ModuleGate, ModulesNote } from './ProjectModules.jsx';
import ProjectCapacity from './ProjectCapacity.jsx';
import ProjectReport from './ProjectReport.jsx';
import ProjectCash from './ProjectCash.jsx';
import ProjectHse from './ProjectHse.jsx';
import ProjectIndicators from './ProjectIndicators.jsx';
import ProjectKpis from './ProjectKpis.jsx';
import ProjectFollowOn from './ProjectFollowOn.jsx';
import ProjectPurchases from './ProjectPurchases.jsx';
import ProjectMandates from './ProjectMandates.jsx';
import ProjectPortfolio from './ProjectPortfolio.jsx';
import ProjectsTaskBoard from './ProjectsTaskBoard.jsx';
import ProjectModelMigration from './ProjectModelMigration.jsx';
import ProjectGantt from './ProjectGantt.jsx';
import ProjectChanges from './ProjectChanges.jsx';
import ProjectAnalytics from './ProjectAnalytics.jsx';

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
  // SOC-F008: the project chosen is kept for the session: coming back opens the same one.
  const storeKey = `fincludia.projet.${business.id}`;
  const [chosen, setChosenState] = useState(() => sessionStorage.getItem(storeKey));
  const setChosen = (id) => {
    sessionStorage.setItem(storeKey, id);
    setChosenState(id);
  };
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
          <ModulesNote project={project} />
          <ProjectLifecycle key={`cycle-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectCharter key={`fiche-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectWork key={`travail-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectIndicators key={`indicateurs-${project.id}-${project.version}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectKpis key={`kpi-${project.id}-${project.version}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectPlanning key={`planning-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectGp01 key={`gp01-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} currency={project.currency} />
          <ProjectTrade key={`echanges-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} currency={project.currency} />
          <ProjectModelSheet key={`modele-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} currency={project.currency} />
          <ProjectDossier key={project.id} project={project} frame={frame} run={run} publicKey={business.publicKey} />
          <ProjectHypotheses key={`hypotheses-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectBudget key={`budget-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectAlerts key={`alerts-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectCash key={`cash-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectHse key={`hse-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectFollowOn key={`suite-${project.id}-${project.version}`} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectPurchases key={`achats-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} currency={project.currency} />
          <ProjectReviews key={`reviews-${project.id}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectGantt key={`gantt-${project.id}-${project.version}`} base={`/fin/entreprise/projets/${project.id}`} />
          <ProjectChanges key={`changes-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ModuleGate project={project} module="analytique"><ProjectAnalytics key={`analytics-${project.id}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} /></ModuleGate>
          <ModuleGate project={project} module="capacite"><ProjectCapacity key={`capacity-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} /></ModuleGate>
          <ProjectModelMigration key={`migration-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} run={run} />
          <ProjectReport key={`report-${project.id}-${project.version}`} project={project} base={`/fin/entreprise/projets/${project.id}`} />
          <ModuleGate project={project} module="mandats"><ProjectMandates key={`mandates-${project.id}`} base={`/fin/entreprise/projets/${project.id}`} run={run} canManage={project.acces === 'manage'} /></ModuleGate>
          <ModuleGate project={project} module="portefeuille"><ProjectPortfolio currency={business.currency} /></ModuleGate>
          <ModuleGate project={project} module="tachesProjets"><ProjectsTaskBoard /></ModuleGate>
        </>
      )}
    </section>
  );
}
