import { useTranslation } from 'react-i18next';
import { GraduationCap } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { CohortFigures } from '../partner/PartnerPortalPage.jsx';

// SRV-0142, SRV-0026 (2026-12-24): the training cohorts an institution opened to this organisation — their aggregates
// only, a small cohort masked; never a person.
export default function EmployerCohorts() {
  const { t } = useTranslation();
  const view = useApi('/fin/entreprise/cohortes');
  const list = view.data?.cohortes ?? [];
  if (list.length === 0) return null;
  return (
    <section aria-labelledby="employer-cohorts" id="employer-cohorts">
      <h2 id="employer-cohorts">
        <GraduationCap size={18} aria-hidden="true" /> {t('business.employerCohorts.title')}
      </h2>
      <p className="inv-muted">{t('business.employerCohorts.hint')}</p>
      <ul className="trade-pieces">
        {list.map((c) => (
          <li key={c.id}>
            <strong>{c.nom}</strong> · {c.institution} · {c.programme} · <CohortFigures c={c} />
          </li>
        ))}
      </ul>
    </section>
  );
}
