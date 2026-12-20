import { useTranslation } from 'react-i18next';
import { History } from 'lucide-react';
import { formatDate } from '../../lib/format.js';

// AE correctifs T12 (2026-12-20): the statuses the organisation evolved through — same organisation, a new status from
// a date, with the decision that made it. The history before each date stays readable as it was.
export function StatusHistory({ statuts }) {
  const { t, i18n } = useTranslation();
  const k = (key, values) => t(`business.statusHistory.${key}`, values);
  const status = (key) => (key ? t(`business.trn.statuses.${key}`, { defaultValue: key }) : '—');
  return (
    <section aria-labelledby="status-history-title" id="status-history">
      <h2 id="status-history-title">
        <History size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <table className="ledger-table">
        <thead>
          <tr>
            <th scope="col">{k('date')}</th>
            <th scope="col">{k('from')}</th>
            <th scope="col">{k('to')}</th>
            <th scope="col">{k('reason')}</th>
          </tr>
        </thead>
        <tbody>
          {statuts.map((s) => (
            <tr key={`${s.effectiveAt}-${s.toStatus}`} data-status-change={s.toStatus}>
              <td>{formatDate(i18n.language, s.effectiveAt)}</td>
              <td>{status(s.fromStatus)}</td>
              <td>{status(s.toStatus)}</td>
              <td>{s.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="fin-hint">{k('note')}</p>
    </section>
  );
}
