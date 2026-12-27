import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BellRing, Download } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { downloadCsv } from '../../lib/downloadCsv.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';

/**
 * R63 (2026-12-27, MI-20, MI-21, MI-23, MI-25): per client and supplier, what is net of credit notes, settled, still
 * due and the share left, with the advance not yet applied; the internal due-date reminders; the simplified entries
 * that prepare the numbered register.
 */
export default function ThirdPartyLedger({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const { data, reload } = useApi('/fin/entreprise/tiers/soldes');
  const [done, setDone] = useState(null);
  const money = (v) => formatAmount(i18n.language, v, business.currency);
  const rows = (data?.tiers ?? []).filter((c) => c.net > 0 || c.avance > 0);
  return (
    <section className="business-section" aria-labelledby="third-party-ledger">
      <h2 id="third-party-ledger">{t('business.ledger3.title')}</h2>
      <p className="inv-muted">{t('business.ledger3.intro')}</p>
      {rows.length === 0 ? (
        <p className="business-empty">{t('business.ledger3.empty')}</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">{t('business.ledger3.name')}</th>
                <th scope="col">{t('business.ledger3.net')}</th>
                <th scope="col">{t('business.ledger3.settled')}</th>
                <th scope="col">{t('business.ledger3.due')}</th>
                <th scope="col">{t('business.ledger3.share')}</th>
                <th scope="col">{t('business.ledger3.late')}</th>
                <th scope="col">{t('business.ledger3.advance')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    {c.nom} <span className="inv-muted">· {t(`business.inv.contactKinds.${c.sens}`)}</span>
                  </th>
                  <td>{money(c.net)}</td>
                  <td>{money(c.affecte)}</td>
                  <td>{money(c.resteDu)}</td>
                  <td>{c.partRestante === null ? '—' : `${Math.round(c.partRestante * 100)} %`}</td>
                  <td>{money(c.enRetard)}</td>
                  <td>{money(c.avance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="business-actions">
        {can('documents.write') && (
          <Button
            type="button"
            variant="ghost"
            onClick={async () => {
              const answer = await run(() => api.post('/fin/entreprise/relances/echeances', {}, { idempotencyKey: newIdempotencyKey() }), 'business.ledger3.remindersDone');
              if (answer) {
                setDone(answer);
                reload();
              }
            }}
          >
            <BellRing size={16} aria-hidden="true" /> {t('business.ledger3.reminders')}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={() => downloadCsv('/fin/entreprise/ecritures-simplifiees.csv', 'ecritures-simplifiees.csv')}>
          <Download size={16} aria-hidden="true" /> {t('business.ledger3.entries')}
        </Button>
      </div>
      {done && <p className="inv-muted">{t('business.ledger3.remindersSummary', { made: done.faits.length, held: done.suspendus.length })}</p>}
    </section>
  );
}
