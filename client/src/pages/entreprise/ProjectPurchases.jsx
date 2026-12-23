import { useTranslation } from 'react-i18next';
import { ShoppingCart } from 'lucide-react';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';

// GP06-F002/F003, GP08-F003, GP09-F003 (2026-12-23): the real purchases of the project — each order linked to it, with what
// was received and what the supplier invoiced. A gap is said, never corrected here.

export default function ProjectPurchases({ base, currency }) {
  const { t } = useTranslation();
  const k = (key, options) => t(`business.projectPurchases.${key}`, options);
  const view = useApi(`${base}/achats`);
  const d = view.data;
  if (!d || d.commandes.length === 0) return null;
  const money = (v) => (v === null || v === undefined ? '—' : formatAmount(v, currency));
  return (
    <div className="dia-shares" id="project-purchases">
      <h3 className="pilot-subtitle">
        <ShoppingCart size={16} aria-hidden="true" /> {k('title')}
      </h3>
      <p className="inv-muted">{k('summary', { orders: d.synthese.commandes, matched: d.synthese.rapprochees, receptionGaps: d.synthese.ecartsReception, invoiceGaps: d.synthese.ecartsFacture, noInvoice: d.synthese.sansFacture })}</p>
      <ul className="dossier-rows">
        {d.commandes.map((o) => (
          <li key={o.id} data-order={o.numero} className={o.ecartReception || (o.ecartFacture ?? 0) !== 0 ? 'is-alert' : ''}>
            <span>{o.numero} · {o.fournisseur}</span>
            {'total' in o && <small>{k('line', { ordered: money(o.total), received: money(o.valeurRecue), invoiced: money(o.facture) })}</small>}
            {o.ecartReception && <small>{k('receptionGap')}</small>}
            {o.ecartFacture !== null && o.ecartFacture !== undefined && o.ecartFacture !== 0 && <small>{k('invoiceGap', { gap: money(o.ecartFacture) })}</small>}
          </li>
        ))}
      </ul>
    </div>
  );
}
