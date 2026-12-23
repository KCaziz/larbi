import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';

// QUESTIONS_AU_CLIENT point 6 (validated 2026-12-22) — the project's 13-week cash plan: it starts from the contribution, places
// the other sources and the unpaid expenses at their date, and flags each week below the minimum set in the centre of alerts.

export default function ProjectCash({ project, base }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.projectCash.${key}`, options);
  const view = useApi(`${base}/tresorerie`);
  const d = view.data;
  if (!d) return null;
  const money = (n) => formatAmount(i18n.language, n, d.devise);
  const low = new Set(d.alertes.map((a) => a.week));
  return (
    <div className="dia-shares" id="project-cash">
      <h3 className="pilot-subtitle">
        <Wallet size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('intro')}</p>
      <ul>
        <li>{k('apport')} : {money(d.apport)}</li>
        <li>{k('alreadyIn')} : {money(d.dejaEncaisse)}</li>
        <li>{k('alreadyPaid')} : {money(d.dejaPaye)}</li>
        <li>
          <strong>{k('start')} : {money(d.depart)}</strong>
        </li>
      </ul>
      <table className="pilot-table">
        <thead>
          <tr>
            <th>{k('week')}</th>
            <th>{k('receipts')}</th>
            <th>{k('payments')}</th>
            <th>{k('cash')}</th>
            <th>{k('milestones')}</th>
          </tr>
        </thead>
        <tbody>
          {d.semaines.map((w) => (
            <tr key={w.week} className={low.has(w.week) ? 'is-alert' : ''}>
              <td>{k('weekOf', { n: w.week, date: w.from })}</td>
              <td>{money(w.receipts)}</td>
              <td>{money(w.payments)}</td>
              <td>{money(w.cash)}</td>
              <td>{w.jalons.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {d.minimum === null ? <p className="inv-muted">{k('noMinimum')}</p> : d.alertes.length > 0 && <p className="is-alert">{k('belowMinimum', { n: d.alertes.length, min: money(d.minimum) })}</p>}
      {d.sansDate.receipts > 0 && <p className="inv-muted">{k('undated', { amount: money(d.sansDate.receipts) })}</p>}
      {(d.auDela.receipts > 0 || d.auDela.payments > 0) && <p className="inv-muted">{k('later', { receipts: money(d.auDela.receipts), payments: money(d.auDela.payments) })}</p>}
      {d.autreDevise.length > 0 && <p className="inv-muted">{k('otherCurrency', { n: d.autreDevise.length })}</p>}
    </div>
  );
}
