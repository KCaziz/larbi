import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Workflow } from 'lucide-react';
import { useReferenceBase } from '../../lib/useToolsBase.js';

// 2026-12-20 (the client: « pour les schémas comptables, il faut plutôt mettre ce qui va avec l'auto-entrepreneur dans
// l'accueil » ; « la comptabilisation, c'est le registre des recettes et des dépenses »): the auto-entrepreneur keeps no
// double-entry books, so its schemes are how each operation reaches its register, its taxable turnover and its cash.
const ROWS = ['sale', 'collect', 'creditUnpaid', 'refund', 'purchasePaid', 'purchaseUnpaid', 'taxes', 'personal'];

export function AeSchemes() {
  const { t } = useTranslation();
  const base = useReferenceBase();
  const k = (key) => t(`business.aeSchemes.${key}`);
  return (
    <section aria-labelledby="ae-schemes-title" id="ae-schemes">
      <h2 id="ae-schemes-title">
        <Workflow size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="inv-muted">{k('intro')}</p>
      <table className="ledger-table">
        <thead>
          <tr>
            <th scope="col">{k('operation')}</th>
            <th scope="col">{k('register')}</th>
            <th scope="col">{k('turnover')}</th>
            <th scope="col">{k('cash')}</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map((row) => (
            <tr key={row} data-ae-scheme={row}>
              <th scope="row">{k(`rows.${row}.operation`)}</th>
              <td>{k(`rows.${row}.register`)}</td>
              <td>{k(`rows.${row}.turnover`)}</td>
              <td>{k(`rows.${row}.cash`)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="inv-muted">
        <Link to={`${base}/schemas-comptables?public=PUB-02`}>{k('manual')}</Link>
      </p>
    </section>
  );
}
