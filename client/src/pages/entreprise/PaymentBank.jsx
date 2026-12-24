import { useTranslation } from 'react-i18next';
import { Check, Undo2 } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';

// IND-0623 « Encaissements réels » — a receipt of a sale is confirmed when a line of the bank statement of the same
// amount stands behind it. We only PROPOSE the pairs (same amount, a few days apart); each one is confirmed by a person.
// Nothing is entered in the books by this.

export default function PaymentBank({ business, account, write, run }) {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`business.ledger.payBank.${key}`, options);
  const view = useApi(`/fin/entreprise/compta/banque/encaissements?account=${account}`);
  const data = view.data;
  const money = (v) => formatAmount(i18n.language, v, business.currency);
  const act = async (action, okKey) => {
    const done = await run(action, okKey);
    if (done) view.reload();
    return done;
  };
  if (view.status === 'loading' && !data) return <LoadingState />;
  if (!data) return null;
  const lineOf = new Map(data.lignes.map((l) => [l.id, l]));
  const receiptOf = new Map(data.reglementsLibres.map((p) => [p.id, p]));
  return (
    <section aria-label={k('title')}>
      <h3 className="pilot-subtitle">{k('title')}</h3>
      <p className="inv-muted inv-note">{k('intro', { days: data.fenetreJours })}</p>
      <p className="inv-muted inv-note">{k('summary', { confirmed: data.resume.confirmes, open: data.resume.reglementsNonConfirmes })}</p>
      {data.propositions.length === 0 ? (
        <p className="business-empty">{data.resume.lignesReleve === 0 ? k('noStatement') : k('noProposal')}</p>
      ) : (
        <table className="ledger-table">
          <thead>
            <tr>
              <th scope="col">{k('statementLine')}</th>
              <th scope="col">{k('receipt')}</th>
              <th scope="col">{k('gap')}</th>
              {write && <th scope="col">{k('action')}</th>}
            </tr>
          </thead>
          <tbody>
            {data.propositions.map((p) => {
              const line = lineOf.get(p.ligne);
              const receipt = receiptOf.get(p.reglement);
              if (!line || !receipt) return null;
              return (
                <tr key={p.ligne}>
                  <td>
                    {formatDate(i18n.language, line.date)} · {line.libelle} · {money(line.montant)}
                  </td>
                  <td>
                    {formatDate(i18n.language, receipt.date)} · {receipt.document?.numero ?? '-'} · {money(receipt.montant)}
                  </td>
                  <td>{k('days', { count: p.ecartJours })}</td>
                  {write && (
                    <td>
                      <Button type="button" variant="ghost" onClick={() => act(() => api.put(`/fin/entreprise/compta/banque/lignes/${p.ligne}/encaissement`, { paymentId: p.reglement }), 'business.ledger.payBank.confirmed')}>
                        <Check size={16} aria-hidden="true" />
                        {k('confirm')}
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {data.confirmes.length > 0 && (
        <>
          <h4 className="pilot-subtitle">{k('confirmedTitle')}</h4>
          <ul className="inv-list">
            {data.confirmes.map((c) => (
              <li key={c.ligne}>
                {formatDate(i18n.language, c.date)} · {c.libelle} · {money(c.montant)}
                {write && (
                  <Button type="button" variant="ghost" onClick={() => act(() => api.put(`/fin/entreprise/compta/banque/lignes/${c.ligne}/encaissement`, { paymentId: null }), 'business.ledger.payBank.released')}>
                    <Undo2 size={16} aria-hidden="true" />
                    {k('release')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
