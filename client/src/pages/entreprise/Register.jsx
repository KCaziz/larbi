import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Download } from 'lucide-react';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatAmount, formatDate } from '../../lib/format.js';
import { CeilingAlert } from './AeActivity.jsx';
import Button from '../../components/ui/Button.jsx';
import Notice from '../../components/ui/Notice.jsx';
import LoadingState from '../../components/ui/LoadingState.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';
import { newIdempotencyKey } from '../../lib/organisation.js';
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
  // AE correctifs §3: the open invoices picked to be settled by one payment, per table (sales, purchases).
  const [picked, setPicked] = useState({ 'register-sales': [], 'register-purchases': [] });
  const res = useApi(`/fin/entreprise/registre?year=${year}`);
  const writable = can('payments.write');
  const toggle = (table, id) => setPicked((p) => ({ ...p, [table]: p[table].includes(id) ? p[table].filter((x) => x !== id) : [...p[table], id] }));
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
              {(l.nature === 'avoir' || l.nature === 'remboursement') && <span className="inv-muted"> · {k('refund')}</span>}
              {l.nature === 'remboursement' &&
                (l.rembourse ? (
                  <span className="inv-muted" data-refunded={l.avoirId}>
                    {' '}
                    · {k('refundPaid', { date: l.rembourse.date, amount: money(l.rembourse.montant), method: l.rembourse.mode ? t(`business.pilot.methods.${l.rembourse.mode}`, { defaultValue: l.rembourse.mode }) : '—' })}
                  </span>
                ) : (
                  can('documents.write') && <RefundForm line={l} currency={business.currency} run={run} onDone={res.reload} />
                ))}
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

  // 2026-12-20 (the client: « recenser les factures échues, payées, non payées, et les fournisseurs payés, non payés »).
  const invoices = (id, title, rows, sum) => (
    <table className="ledger-table" id={id}>
      <caption>
        {k(title)} — {k('invoicesSummary', { count: sum.nombre, paid: sum.payees, partial: sum.partielles, unpaid: sum.impayees, overdue: sum.echues, due: money(sum.reste) })}
      </caption>
      <thead>
        <tr>
          <th scope="col">{k('date')}</th>
          <th scope="col">{k('piece')}</th>
          <th scope="col">{k('party')}</th>
          <th scope="col">{k('dueDate')}</th>
          <th scope="col">{k('unpaidTotal')}</th>
          <th scope="col">{k('paidAmount')}</th>
          <th scope="col">{k('unpaidDue')}</th>
          <th scope="col">{k('duePercent')}</th>
          <th scope="col">{k('unpaidState')}</th>
          {writable && <th scope="col">{k('settle')}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr>
            <td colSpan={writable ? 10 : 9} className="business-empty">
              {k('none')}
            </td>
          </tr>
        )}
        {rows.map((l) => (
          <tr key={l.documentId} data-invoice-state={l.etat}>
            <td>{l.date}</td>
            <td>{l.piece ?? '—'}</td>
            <td>{l.tiers ?? l.libelle}</td>
            <td>{l.echeance ?? '—'}</td>
            <td>{money(l.total)}</td>
            <td>{money(l.regle)}</td>
            <td>{money(l.reste)}</td>
            <td>{`${(l.pourcentageDu ?? 0).toLocaleString(i18n.language)} %`}</td>
            <td>{k(`invoiceStates.${l.etat}`)}</td>
            {writable && (
              <td>
                {l.reste > 0 && (
                  <input type="checkbox" aria-label={k('settlePick', { piece: l.piece ?? l.libelle })} data-settle-pick={l.documentId} checked={picked[id].includes(l.documentId)} onChange={() => toggle(id, l.documentId)} />
                )}
                {l.etat === 'a_rembourser' && l.avoirId && <RefundForm line={{ avoirId: l.avoirId, montant: l.reste, date: l.avoirDate }} currency={business.currency} run={run} onDone={res.reload} />}
              </td>
            )}
          </tr>
        ))}
      </tbody>
      {writable && picked[id].length > 0 && (
        <tfoot>
          <tr>
            <td colSpan={10}>
              <GroupedPayment
                rows={rows.filter((l) => picked[id].includes(l.documentId))}
                currency={business.currency}
                run={run}
                onDone={() => {
                  setPicked((p) => ({ ...p, [id]: [] }));
                  res.reload();
                }}
              />
            </td>
          </tr>
        </tfoot>
      )}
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
                  r.tva && ['recettesHT', 'receiptsExcl', money(r.horsTaxe.recettes)],
                  r.tva && ['depensesHT', 'expensesExcl', money(r.horsTaxe.depenses)],
                  r.tva && ['soldeHT', 'balanceExcl', money(r.horsTaxe.solde)],
                  r.tva && ['tvaCollectee', 'vatCollected', money(r.tva.collectee)],
                  r.tva && ['tvaDeductible', 'vatDeductible', money(r.tva.deductible)],
                  r.tva && ['tvaNette', 'vatNet', money(r.tva.nette)],
                  r.seuil && ['seuil', 'ceiling', pct(r.seuil.part), { ceiling: money(r.seuil.plafond) }],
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
            {/* 2026-12-20 (the client): the taxable turnover, apart from the register — the invoices collected, excluding tax,
                less the refunds and credit notes; the expenses are not deducted. */}
            {r.ifu && (
              <table className="ledger-table ledger-official" id="register-taxable">
                <caption>{k('taxableTitle')}</caption>
                <tbody>
                  {[
                    ['encaisse', 'taxableCollected', money(r.ifu.base.encaisse)],
                    ['remboursements', 'taxableRefunds', money(0 - r.ifu.base.remboursements || 0)],
                    ['net', 'taxableNet', money(r.ifu.base.net)],
                    ['ifu', 'ifu', r.ifu.montant === null ? k('ifuNature') : money(r.ifu.montant)],
                  ].map(([key, label, value]) => (
                    <tr key={key} data-figure={key}>
                      <th scope="row">{k(label)}</th>
                      <td>{value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {r.ifu && r.ifu.montant !== null && (
              <p className="inv-muted" id="register-ifu-rule">
                {k('ifuBase', { encaisse: money(r.ifu.base.encaisse), remboursements: money(r.ifu.base.remboursements), net: money(r.ifu.base.net) })}{' '}
                {r.ifu.ventilation
                  ? k(r.ifu.avantMinimum < r.ifu.minimum ? 'ifuMixedMinimum' : 'ifuMixed', { parts: r.ifu.ventilation.map((p) => `${money(p.base)} × ${pct(p.taux)} = ${money(p.montant)}`).join(' + '), computed: money(r.ifu.avantMinimum), minimum: money(r.ifu.minimum) })
                  : k(r.ifu.avantMinimum < r.ifu.minimum ? 'ifuMinimum' : 'ifuRate', { rate: r.ifu.taux === null ? '—' : pct(r.ifu.taux), base: money(r.ifu.base.net), computed: money(r.ifu.avantMinimum), minimum: money(r.ifu.minimum) })}
              </p>
            )}
            <CeilingAlert seuil={r.seuil} money={money} id="register-ceiling-alert" />
            <Notice variant="info">{k('indicative')}</Notice>
            {r.nonEncaissees?.nombre > 0 && (
              <>
                <Notice variant="action-needed">{k('unpaidNotice', { count: r.nonEncaissees.nombre, unpaid: r.nonEncaissees.impayees, partial: r.nonEncaissees.partielles, due: money(r.nonEncaissees.reste) })}</Notice>
                <table className="ledger-table" id="register-unpaid">
                  <caption>{k('unpaidTitle')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{k('date')}</th>
                      <th scope="col">{k('piece')}</th>
                      <th scope="col">{k('party')}</th>
                      <th scope="col">{k('unpaidState')}</th>
                      <th scope="col">{k('unpaidTotal')}</th>
                      <th scope="col">{k('unpaidCollected')}</th>
                      <th scope="col">{k('unpaidDue')}</th>
                      <th scope="col">{k('duePercent')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.nonEncaissees.lignes.map((l) => (
                      <tr key={l.documentId} data-unpaid={l.etat}>
                        <td>{l.date}</td>
                        <td>{l.piece ?? '—'}</td>
                        <td>{l.tiers ?? '—'}</td>
                        <td>{k(`unpaidStates.${l.etat}`)}</td>
                        <td>{money(l.total)}</td>
                        <td>{money(l.encaisse)}</td>
                        <td>{money(l.reste)}</td>
                        <td>{l.pourcentageDu === null ? '—' : `${l.pourcentageDu.toLocaleString(i18n.language)} %`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {r.factures && invoices('register-sales', 'salesInvoices', r.factures.ventes, r.factures.resume.ventes)}
            {r.factures && invoices('register-purchases', 'purchaseInvoices', r.factures.achats, r.factures.resume.achats)}
            {lines('register-receipts', r.recettes)}
            {lines('register-expenses', r.depenses)}
          </>
        )}
      </section>
      {r?.cloture && <YearClosing year={year} closing={r} currency={business.currency} run={run} onDone={res.reload} writable={writable} />}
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

// AE correctifs §7 and T11 (2026-12-20): the auto-entrepreneur closes its year itself, once it is over and after
// checking what is still open; nothing can then be recorded in it (a correction is a new event in an open period); it
// is reopened with a reason. No accountant, no visa.
function YearClosing({ year, closing, currency, run, onDone, writable }) {
  const { t, i18n } = useTranslation();
  const k = (key, values) => t(`business.register.closing.${key}`, values);
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState('');
  const c = closing.cloture;
  const g = closing.gestion;
  const money = (v) => formatAmount(i18n.language, v ?? 0, currency);
  const over = new Date(Date.UTC(year, 11, 31, 23, 59, 59)) < new Date();
  const checks = [
    ['opening', g.tresorerie.soldeDepartSaisi],
    ['receivables', g.creances.reste === 0, money(g.creances.reste)],
    ['payables', g.dettes.reste === 0, money(g.dettes.reste)],
    ['refunds', g.aRembourser.clients === 0 && g.aRembourser.fournisseurs === 0, money(g.aRembourser.clients + g.aRembourser.fournisseurs)],
  ];
  return (
    <section aria-labelledby="year-closing-title" id="year-closing" data-closed={c.fermee ? 'yes' : 'no'}>
      <h3 id="year-closing-title">{k('title', { year })}</h3>
      {c.fermee ? (
        <Notice variant="info">
          <span id="year-closing-state">{k('closed', { date: formatDate(i18n.language, c.fermeeLe) })}</span>
        </Notice>
      ) : (
        <p className="fin-hint" id="year-closing-state">
          {over ? k('open') : k('notOver')}
        </p>
      )}
      {c.derniereReouverture && <p className="inv-muted">{k('lastReopen', { date: formatDate(i18n.language, c.derniereReouverture.le), reason: c.derniereReouverture.motif })}</p>}
      {!c.fermee && over && (
        <ul className="check-list" id="year-closing-checks">
          {checks.map(([key, ok, amount]) => (
            <li key={key} data-closing-check={key} data-ok={ok ? 'yes' : 'no'}>
              {ok ? '✓' : '⚠'} {k(`checks.${key}${ok ? 'Ok' : ''}`, { amount })}
            </li>
          ))}
        </ul>
      )}
      {writable && !c.fermee && over && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run(() => api.post(`/fin/entreprise/registre/${year}/cloturer`, { confirm: true }, { idempotencyKey: newIdempotencyKey() }), 'business.register.closing.done')) onDone();
          }}
        >
          <label className="identity-choice">
            <input type="checkbox" id="year-closing-confirm" checked={confirm} onChange={(event) => setConfirm(event.target.checked)} /> {k('confirm', { year })}
          </label>
          <Button type="submit" variant="secondary" disabled={!confirm}>
            {k('close', { year })}
          </Button>
        </form>
      )}
      {writable && c.fermee && (
        <form
          className="business-form"
          onSubmit={async (event) => {
            event.preventDefault();
            if (await run(() => api.post(`/fin/entreprise/registre/${year}/rouvrir`, { reason: reason.trim() }, { idempotencyKey: newIdempotencyKey() }), 'business.register.closing.reopenDone')) {
              setReason('');
              onDone();
            }
          }}
        >
          <label>
            {fieldLabel(k('reason'))}
            <input value={reason} minLength={3} maxLength={300} onChange={(event) => setReason(event.target.value)} required />
          </label>
          <Button type="submit" variant="ghost">
            {k('reopen')}
          </Button>
        </form>
      )}
    </section>
  );
}

// AE correctifs §3 (2026-12-20): « un règlement peut couvrir plusieurs factures » — one payment for the invoices picked,
// each settled for what it still owes, with the bank reference (refused a second time).
function GroupedPayment({ rows, currency, run, onDone }) {
  const { t, i18n } = useTranslation();
  const [date, setDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [method, setMethod] = useState('virement');
  const [reference, setReference] = useState('');
  const [key, setKey] = useState(newIdempotencyKey);
  const total = rows.reduce((sum, l) => sum + l.reste, 0);
  const latest = rows.map((l) => l.date).sort().at(-1);
  return (
    <form
      className="business-form business-payment"
      id="grouped-payment"
      onSubmit={async (event) => {
        event.preventDefault();
        const body = { value: total, currency, receivedAt: new Date(`${date}T12:00:00Z`).toISOString(), method, ...(reference.trim() ? { reference: reference.trim() } : {}), allocations: rows.map((l) => ({ documentId: l.documentId, value: l.reste })) };
        if (await run(() => api.post('/fin/entreprise/reglements-groupes', body, { idempotencyKey: key }), 'business.paymentCreated')) {
          setKey(newIdempotencyKey());
          onDone();
        }
      }}
    >
      <p className="inv-muted">{t('business.register.settleIntro', { count: rows.length, amount: formatAmount(i18n.language, total, currency) })}</p>
      <label>
        {fieldLabel(t('business.paymentDate'))}
        <input type="date" value={date} min={latest} onChange={(event) => setDate(event.target.value)} required />
      </label>
      <label>
        {fieldLabel(t('business.register.method'))}
        <select value={method} onChange={(event) => setMethod(event.target.value)}>
          {['virement', 'especes', 'cheque', 'ccp', 'carte', 'effet', 'autre'].map((m) => (
            <option key={m} value={m}>
              {t(`business.pilot.methods.${m}`)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {fieldLabel(t('business.paymentReference'))}
        <input value={reference} maxLength={60} onChange={(event) => setReference(event.target.value)} placeholder={t('business.paymentReferenceHint')} />
      </label>
      <Button type="submit" variant="secondary">
        {t('business.register.settleSave', { amount: formatAmount(i18n.language, total, currency) })}
      </Button>
    </form>
  );
}

// 2026-12-20 (the client): the money actually given back to a customer after a credit note — recorded on the credit note,
// it is a cash outflow, and the register keeps one line for it (no double).
function RefundForm({ line, currency, run, onDone }) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10));
  const [method, setMethod] = useState('virement');
  const [key, setKey] = useState(newIdempotencyKey);
  if (!open)
    return (
      <Button type="button" variant="ghost" onClick={() => setOpen(true)} data-refund-open={line.avoirId}>
        {t('business.register.refundRecord')}
      </Button>
    );
  return (
    <form
      className="business-form business-payment"
      data-refund-form={line.avoirId}
      onSubmit={async (event) => {
        event.preventDefault();
        const body = { value: -line.montant, currency, receivedAt: new Date(`${date}T12:00:00Z`).toISOString(), method };
        if (await run(() => api.post(`/fin/entreprise/documents/${line.avoirId}/reglements`, body, { idempotencyKey: key }), 'business.register.refundSaved')) {
          setKey(newIdempotencyKey());
          setOpen(false);
          onDone();
        }
      }}
    >
      <label>
        {fieldLabel(t('business.paymentDate'))}
        <input type="date" value={date} min={line.date} onChange={(event) => setDate(event.target.value)} required />
      </label>
      <label>
        {fieldLabel(t('business.register.method'))}
        <select value={method} onChange={(event) => setMethod(event.target.value)}>
          {['virement', 'especes', 'cheque', 'ccp', 'carte', 'autre'].map((m) => (
            <option key={m} value={m}>
              {t(`business.pilot.methods.${m}`)}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" variant="secondary">
        {t('business.register.refundSave', { amount: formatAmount(i18n.language, -line.montant, currency) })}
      </Button>
    </form>
  );
}
