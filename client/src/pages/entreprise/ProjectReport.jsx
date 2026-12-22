import { useTranslation } from 'react-i18next';
import { FileText } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';

// test.txt V2-X (2026-12-23) — the report of the project, for its public and its mode. It lists what it holds and what it
// leaves out and why, and whether its figures agree. No accounting statement is imposed; nothing here belongs to a third party.

export default function ProjectReport({ project, base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectReport.${key}`, options);
  const view = useApi(`${base}/rapport`);
  const d = view.data;
  if (!d) return null;
  const money = (n) => (n === null || n === undefined ? k('notComputed') : formatAmount(i18n.language, n, project.currency));
  const b = d.contenu.budget;
  return (
    <div className="dia-shares" id="project-report" data-report-ok={d.reconciliation.ok ? 'yes' : 'no'}>
      <h3 className="pilot-subtitle">
        <FileText size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{d.mode ? k('intro', { mode: k(`mode.${d.mode}`) }) : k('introNoMode')}</p>
      <p>{k('sections')} : {d.sections.map((s) => k(`section.${s}`)).join(', ')}</p>
      <ul>
        {d.exclus.map((e) => (
          <li key={e.section} className="inv-muted">{k(`section.${e.section}`)} — {k(`reason.${e.reason}`)}</li>
        ))}
      </ul>
      <ul>
        <li>{k('reference')} : {money(b.reference)}</li>
        <li>{k('realised')} : {money(b.realise)}</li>
        <li>{k('committed')} : {money(b.engage)}</li>
        <li>{k('paid')} : {money(b.paye)}</li>
      </ul>
      <p role="status" className={d.reconciliation.ok ? 'inv-muted' : 'business-document-warning'}>
        {d.reconciliation.ok ? k('agree') : k('disagree')}
      </p>
      <ul>
        {d.reconciliation.checks.map((c) => (
          <li key={c.key} data-check={c.key} data-state={c.state}>
            {k(`check.${c.key}`)} : {k(`state.${c.state}`)}{c.gap ? ` (${money(c.gap)})` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
