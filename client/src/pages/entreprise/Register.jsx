import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Download } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { SmallEntityStatements } from './SmallEntityStatements.jsx';

// 2026-12-19 (« pour les auto-entrepreneurs la comptabilisation se fait mal »): the C01 level of the référentiel —
// the register of receipts and expenses, from the settlements of the invoices already recorded
// (GET /fin/entreprise/registre). The auto-entrepreneur keeps this register, not the SCF: the PE01–PE04 statements
// (C02) are shown only when that level was declared, or on request.

const pct = (v) => `${(v * 100).toLocaleString(undefined, { maximumFractionDigits: 1 })} %`;

export function CashBooks({ business, can, run }) {
  const { t, i18n } = useTranslation();
  const thisYear = new Date().getUTCFullYear();
  const [year, setYear] = useState(thisYear);
  const [showStates, setShowStates] = useState(false);
  const res = useApi(`/fin/entreprise/registre?year=${year}`);
  const r = res.data;
  const k = (key, values) => t(`business.register.${key}`, values);
  const money = (v) => (v === null || v === undefined ? '—' : formatAmount(i18n.language, v, business.currency));
  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);
  // The auto-entrepreneur: register only (C01), unless the C02 level was declared.
  const registerOnly = business.publicKey === 'PUB-02' && r?.niveau !== 'C02';

  async function exportCsv() {
    const blob = await api.getFile(`/fin/entreprise/registre?year=${year}&format=csv`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fincludia-registre-${year}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const lines = (id, rows) => (
    <table className="ledger-table" id={id}>
      <caption>{k(id === 'register-receipts' ? 'receipts' : 'expenses')}</caption>
      <thead>
        <tr>
          <th scope="col">{k('date')}</th>
          <th scope="col">{k('piece')}</th>
          <th scope="col">{k('label')}</th>
          <th scope="col">{k('party')}</th>
          <th scope="col">{k('method')}</th>
          <th scope="col">{k('amount')}</th>
          <th scope="col">{k('cumul')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={7} className="business-empty">
              {k('none')}
            </td>
          </tr>
        )}
        {rows.map((l, i) => (
          <tr key={`${l.date}-${l.piece}-${i}`} data-register-line={l.nature}>
            <td>{l.date}</td>
            <td>{l.piece ?? '—'}</td>
            <td>
              {l.libelle}
              {l.nature === 'avoir' && <span className="inv-muted"> · {k('refund')}</span>}
            </td>
            <td>{l.tiers ?? '—'}</td>
            <td>{l.mode ? t(`business.pilot.methods.${l.mode}`, { defaultValue: l.mode }) : '—'}</td>
            <td>{money(l.montant)}</td>
            <td>{money(l.cumul)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <section aria-labelledby="register-title" id="register">
        <h2 id="register-title">
          <BookOpen size={18} aria-hidden="true" /> {k('title')}
        </h2>
        <p className="business-blocked-intro">{k('intro')}</p>
        <div className="inv-actions">
          <label className="pilot-inline">
            {fieldLabel(k('year'))}
            <select id="register-year" value={year} onChange={(ev) => setYear(Number(ev.target.value))}>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
          {r && (
            <Button type="button" variant="ghost" onClick={exportCsv}>
              <Download size={16} aria-hidden="true" />
              {k('csv')}
            </Button>
          )}
        </div>
        {res.status === 'loading' && !r && <LoadingState />}
        {r && (
          <>
            <table className="ledger-table ledger-official" id="register-summary">
              <caption>{k('summary')}</caption>
              <tbody>
                {[
                  ['ca', 'turnover', money(r.chiffreAffaires.facture)],
                  ['encaisse', 'collected', money(r.totaux.recettes)],
                  ['depenses', 'spent', money(r.totaux.depenses)],
                  ['solde', 'balance', money(r.totaux.solde)],
                  r.seuil && ['seuil', 'ceiling', pct(r.seuil.part), { ceiling: money(r.seuil.plafond) }],
                  r.ifu && ['ifu', 'ifu', r.ifu.montant === null ? k('ifuNature') : money(r.ifu.montant)],
                  r.casnos && ['casnos', 'casnos', money(r.casnos.forfait)],
                ]
                  .filter(Boolean)
                  .map(([key, label, value, values]) => (
                    <tr key={key} data-figure={key}>
                      <th scope="row">{k(label, values)}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {r.ifu && r.ifu.montant !== null && (
              <p className="inv-muted" id="register-ifu-rule">
                {k(r.ifu.avantMinimum < r.ifu.minimum ? 'ifuMinimum' : 'ifuRate', { rate: pct(r.ifu.taux), base: money(r.chiffreAffaires.facture), computed: money(r.ifu.avantMinimum), minimum: money(r.ifu.minimum) })}
              </p>
            )}
            {r.seuil?.depasse && (
              <Notice variant="error">
                {k('over')}
              </Notice>
            )}
            <Notice variant="info">{k('indicative')}</Notice>
            {lines('register-receipts', r.recettes)}
            {lines('register-expenses', r.depenses)}
          </>
        )}
      </section>
      {r && registerOnly && !showStates && (
        <p className="inv-actions" id="register-c02">
          <span className="inv-muted">{k('c02Note')}</span>
          <Button type="button" variant="ghost" onClick={() => setShowStates(true)}>
            {k('c02Show')}
          </Button>
        </p>
      )}
      {r && (!registerOnly || showStates) && <SmallEntityStatements business={business} can={can} run={run} />}
    </>
  );
}
