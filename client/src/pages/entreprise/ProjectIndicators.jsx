import { useTranslation } from 'react-i18next';
import { Gauge } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';

// QUESTIONS_AU_CLIENT points 10 to 13 on a project (validated 2026-12-22): progression and velocity from the project's tasks
// (their weight is their points), stage, label and prospects from the organisation.

const pct = (x) => (x === null ? null : `${Math.round(x * 1000) / 10} %`);

export default function ProjectIndicators({ base }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.startupIndicators.${key}`, options);
  const view = useApi(`${base}/indicateurs`);
  const d = view.data;
  if (!d) return null;
  const none = k('notComputed');
  return (
    <div className="dia-shares" id="project-indicators">
      <h3 className="pilot-subtitle">
        <Gauge size={16} aria-hidden="true" /> {k('projectTitle')}
      </h3>
      <ul className="prod-kpis">
        <li>
          <span>{k('pilot')}</span>
          <strong>{pct(d.progression.taux) ?? none}</strong>
          <small>{k('projectPilotDetail', { acceptes: d.progression.acceptes, total: d.progression.total })}</small>
        </li>
        <li>
          <span>{k('velocity')}</span>
          <strong>{d.velocite.points ?? none}</strong>
          <small>{d.velocite.points === null ? k('velocityYoung') : k('projectVelocityDetail', { n: d.velocite.sprints.length })}</small>
        </li>
        <li>
          <span>{k('stage')}</span>
          <strong>{d.stadeLabel.stade ? t(`identity.profile.options.stage.${d.stadeLabel.stade}`) : none}</strong>
        </li>
        <li>
          <span>{k('prospects')}</span>
          <strong>{pct(d.prospectsConvertis.taux) ?? none}</strong>
        </li>
      </ul>
    </div>
  );
}
