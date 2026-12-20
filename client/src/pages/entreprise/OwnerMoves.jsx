import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Trash2, Wallet } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount } from '../../lib/format.js';
import { toMinorUnits } from '../../lib/money.js';
import { newIdempotencyKey } from '../../lib/organisation.js';
import Button from '../../components/ui/Button.jsx';
import AmountField from '../../components/fincludia/AmountField.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// 2026-12-20 (the client: « faire la distinction entre le compte personnel — transférer de l'argent de ses propres
// entrées — et la gestion professionnelle de son chiffre d'affaires » ; « dépenses et variation de trésorerie n'est pas
// juste »). The owner's own money: the opening cash, money put in, money taken out. It moves the real cash of the
// activity, never its receipts nor its turnover (GET/POST /fin/entreprise/mouvements-titulaire).

// AE correctifs §3 « Autres flux » (2026-12-20): every movement outside the activity, by nature — never through a sale.
const MOVE_KINDS = ['solde_initial', 'apport', 'retrait', 'emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation', 'vers_caisse', 'vers_banque'];
const MOVE_OUT = ['retrait', 'remb_emprunt', 'interets', 'impot', 'cotisation'];
const TRANSFERS = ['vers_caisse', 'vers_banque'];
const signed = (m) => (MOVE_OUT.includes(m.kind) ? -m.value : m.value);

const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** The real cash of the activity: opening + owner in − owner out + collected − paid. */
export function CashPosition({ cash, currency, compact = false }) {
  const { t, i18n } = useTranslation();
  if (!cash) return null;
  const money = (v) => formatAmount(i18n.language, v, currency);
  const k = (key) => t(`business.ownerMoves.cash.${key}`);
  // 2026-12-20 (the client: « faire la distinction entre le capital personnel et les rentrées de l'activité ; plus
  // besoin du solde du compte, sauf s'il y a un solde dans le compte auto-entrepreneur »): two parts. The activity:
  // the opening balance of the professional account only when one was entered, its receipts and payments. The
  // personal capital: what the owner put in and took out. The total cash comes last.
  const activity = (cash.soldeDepartSaisi ? cash.depart : 0) + (cash.encaissements || 0) - (cash.decaissements || 0);
  const capital = (cash.apports || 0) - (cash.retraits || 0);
  const n = cash.parNature ?? {};
  const financing = (n.emprunt || 0) - (n.remb_emprunt || 0) - (n.interets || 0) - (n.impot || 0) - (n.cotisation || 0);
  const hasFinancing = ['emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation'].some((key) => n[key]);
  const row = (key, value, strong = false) => (
    <tr key={key} data-cash={key}>
      <th scope="row">{strong ? <strong>{k(key)}</strong> : k(key)}</th>
      <td>{strong ? <strong>{money(value)}</strong> : money(value)}</td>
    </tr>
  );
  return (
    <table className="ledger-table" id={compact ? 'home-real-cash' : 'owner-cash'}>
      <caption>
        {t('business.ownerMoves.cash.title', {
          date: String(cash.date).slice(0, 10),
        })}
      </caption>
      <tbody>
        <tr className="ledger-section">
          <th scope="rowgroup" colSpan={2}>
            {k('activityPart')}
          </th>
        </tr>
        {cash.soldeDepartSaisi && row('depart', cash.depart)}
        {row('encaissements', cash.encaissements)}
        {row('decaissements', 0 - cash.decaissements || 0)}
        {row('activite', activity, true)}
        <tr className="ledger-section">
          <th scope="rowgroup" colSpan={2}>
            {k('capitalPart')}
          </th>
        </tr>
        {row('apports', cash.apports)}
        {row('retraits', 0 - cash.retraits || 0)}
        {row('capital', capital, true)}
        {hasFinancing && (
          <tr className="ledger-section">
            <th scope="rowgroup" colSpan={2}>
              {k('financingPart')}
            </th>
          </tr>
        )}
        {hasFinancing && ['emprunt', 'remb_emprunt', 'interets', 'impot', 'cotisation'].filter((key) => n[key]).map((key) => row(key, MOVE_OUT.includes(key) ? -n[key] : n[key]))}
        {hasFinancing && row('financing', financing, true)}
        {row('fin', cash.fin, true)}
        {cash.comptes && row('banque', cash.comptes.banque)}
        {cash.comptes && row('caisse', cash.comptes.caisse)}
      </tbody>
    </table>
  );
}

export function OwnerMoves({ business, can, run, year }) {
  const { t, i18n } = useTranslation();
  const res = useApi(year ? `/fin/entreprise/mouvements-titulaire?year=${year}` : '/fin/entreprise/mouvements-titulaire');
  const [form, setForm] = useState({
    kind: 'apport',
    value: '',
    movedAt: today(),
    method: 'bank',
    note: '',
  });
  const [key, setKey] = useState(newIdempotencyKey);
  const currency = business.currency;
  const money = (v) => formatAmount(i18n.language, v, currency);
  const k = (name, values) => t(`business.ownerMoves.${name}`, values);
  const moves = res.data?.mouvements ?? [];
  const writable = can('payments.write');

  async function submit(event) {
    event.preventDefault();
    const value = toMinorUnits(form.value, currency);
    if (!value) return;
    const body = {
      kind: form.kind,
      value,
      currency,
      movedAt: form.movedAt,
      method: TRANSFERS.includes(form.kind) ? 'bank' : form.method,
      ...(form.note.trim() ? { note: form.note.trim() } : {}),
    };
    if (
      await run(
        () =>
          api.post('/fin/entreprise/mouvements-titulaire', body, {
            idempotencyKey: key,
          }),
        'business.ownerMoves.saved',
      )
    ) {
      setKey(newIdempotencyKey());
      setForm((p) => ({ ...p, value: '', note: '' }));
      res.reload();
    }
  }

  async function remove(id) {
    if (await run(() => api.delete(`/fin/entreprise/mouvements-titulaire/${id}`), 'business.ownerMoves.deleted')) res.reload();
  }

  return (
    <section aria-labelledby="owner-moves-title" id="owner-moves">
      <h2 id="owner-moves-title">
        <Wallet size={18} aria-hidden="true" /> {k('title')}
      </h2>
      <p className="business-blocked-intro">{k('intro')}</p>
      <CashPosition cash={res.data?.tresorerie} currency={currency} />
      <table className="ledger-table" id="owner-moves-list">
        <caption>{k('list')}</caption>
        <thead>
          <tr>
            <th scope="col">{k('date')}</th>
            <th scope="col">{k('kind')}</th>
            <th scope="col">{k('method')}</th>
            <th scope="col">{k('note')}</th>
            <th scope="col">{k('amount')}</th>
            {writable && <th scope="col">{k('actions')}</th>}
          </tr>
        </thead>
        <tbody>
          {moves.length === 0 && (
            <tr>
              <td colSpan={writable ? 6 : 5} className="business-empty">
                {k('none')}
              </td>
            </tr>
          )}
          {moves.map((m) => (
            <tr key={m.id} data-owner-move={m.kind}>
              <td>{String(m.movedAt).slice(0, 10)}</td>
              <td>{k(`kinds.${m.kind}`)}</td>
              <td>{m.method ? k(`methods.${m.method}`) : '—'}</td>
              <td>{m.note ?? '—'}</td>
              <td>{money(signed(m))}</td>
              {writable && (
                <td>
                  <Button type="button" variant="ghost" onClick={() => remove(m.id)} aria-label={k('delete')}>
                    <Trash2 size={14} aria-hidden="true" />
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {writable && (
        <form className="business-form" onSubmit={submit} id="owner-move-form">
          <div className="business-form-row">
            <label>
              {fieldLabel(k('kind'))}
              <select value={form.kind} onChange={(event) => setForm((p) => ({ ...p, kind: event.target.value }))}>
                {MOVE_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {k(`kinds.${kind}`)}
                  </option>
                ))}
              </select>
            </label>
            <AmountField id="owner-move-value" label={k('amount')} currency={currency} value={form.value} onChange={(value) => setForm((p) => ({ ...p, value }))} required />
            <label>
              {fieldLabel(k('date'))}
              <input type="date" value={form.movedAt} onChange={(event) => setForm((p) => ({ ...p, movedAt: event.target.value }))} required />
            </label>
            {!TRANSFERS.includes(form.kind) && (
              <label>
                {fieldLabel(k('method'))}
                <select value={form.method} onChange={(event) => setForm((p) => ({ ...p, method: event.target.value }))}>
                  {['bank', 'ccp', 'cash', 'cheque', 'other'].map((m) => (
                    <option key={m} value={m}>
                      {k(`methods.${m}`)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {fieldLabel(k('noteOptional'))}
              <input value={form.note} maxLength={200} onChange={(event) => setForm((p) => ({ ...p, note: event.target.value }))} />
            </label>
          </div>
          <p className="fin-hint">{k(`hints.${form.kind}`)}</p>
          <Button type="submit" variant="secondary">
            {k('save')}
          </Button>
        </form>
      )}
    </section>
  );
}

/** The real cash on the home of the organisation. */
export function HomeCash({ business }) {
  const res = useApi('/fin/entreprise/mouvements-titulaire');
  return <CashPosition cash={res.data?.tresorerie} currency={business.currency} compact />;
}
