import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { formatDate } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// plan.txt lot L2 (2026-12-24): the money and the commitments of the international-trade file. An order is never a
// debit; only a flow confirmed by its bank advice counts, once. A credit, a collection or a guarantee is issued when the
// bank's reference and its proof are recorded; a reserve is lifted by the bank, never by the company alone.
const day = (v) => (v ? String(v).slice(0, 10) : '');
const newKey = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `k-${Date.now()}-${Math.random()}`);
const BILL_MODES = ['deferred', 'acceptance', 'da'];

function Proof({ docs, value, onChange, k }) {
  return (
    <label>{fieldLabel(k('proof'))}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{k('proofNone')}</option>
        {docs.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
      </select>
    </label>
  );
}

/** A decision received from outside: its reference, its proof, then one of the buttons. */
function Decide({ k, docs, actions, extra = null }) {
  const [ref, setRef] = useState('');
  const [doc, setDoc] = useState('');
  return (
    <span className="inv-line">
      <label>{fieldLabel(k('money.externalRef'))}<input value={ref} maxLength={60} onChange={(e) => setRef(e.target.value)} /></label>
      <Proof docs={docs} value={doc} onChange={setDoc} k={k} />
      {extra}
      {actions.map(([label, send]) => (
        <Button key={label} type="button" variant="ghost" disabled={!ref.trim() || !doc} onClick={() => send({ externalRef: ref.trim(), docId: doc })}>{label}</Button>
      ))}
    </span>
  );
}

function Balances({ money, k, language }) {
  const s = money.soldes;
  const m = (v) => formatMoney(language, v, s.devise);
  return (
    <div data-trade-balances={s.reste ?? 'none'}>
      <h5>{k('money.balances')}</h5>
      {s.du == null ? <p className="inv-muted">{k('money.noContract')}</p> : (
        <p>
          {k('money.due', { amount: m(s.du) })} · {k(`money.settled.${s.sens}`, { amount: m(s.regle) })} · {k('money.remaining', { amount: m(s.reste) })}
          {s.retours > 0 && ` · ${k('money.returns', { amount: m(s.retours) })}`}
          {s.retenues > 0 && ` · ${k('money.withheldTotal', { amount: m(s.retenues) })}`}
          {s.retenuesAJustifier > 0 && <strong> · {k('money.toJustify', { amount: m(s.retenuesAJustifier) })}</strong>}
          {s.surpaiement > 0 && <strong> · {k('money.overpaid', { amount: m(s.surpaiement) })}</strong>}
        </p>
      )}
      {s.frais.length > 0 && <p>{k('money.fees')} : {s.frais.map((f) => formatMoney(language, f.montant, f.devise)).join(' · ')}</p>}
      <p className="inv-muted">{k('money.balancesHint')}</p>
    </div>
  );
}

function Orders({ file, base, k, run, write, docs, language }) {
  const money = file.argent;
  const currency = money.soldes.devise;
  const accounts = (file.contrepartie?.comptes ?? []).filter((c) => c.statut === 'verified');
  const [form, setForm] = useState({ accountId: '', amount: '', purpose: '', fees: 'SHA' });
  const [sign, setSign] = useState('');
  const [reason, setReason] = useState('');
  return (
    <div data-trade-orders={money.ordres.length}>
      <h5>{k('money.orders')}</h5>
      {money.ordres.length === 0 && <p className="inv-muted">{k('money.noOrder')}</p>}
      <ul>
        {money.ordres.map((o) => (
          <li key={o.id} data-trade-order={o.statut}>
            {formatMoney(language, o.montant, o.devise)} · {o.motif} · {o.frais} · {k(`money.orderStatuses.${o.statut}`)}
            {o.signeLe && ` · ${k('money.signedOn', { date: formatDate(language, o.signeLe) })}`}
            {write && o.statut === 'draft' && (
              <span className="inv-line">
                <Proof docs={docs} value={sign} onChange={setSign} k={k} />
                <Button type="button" variant="ghost" disabled={!sign} onClick={() => run(() => api.post(`${base}/ordres/${o.id}/signature`, { docId: sign }))}>{k('money.sign')}</Button>
              </span>
            )}
            {write && o.statut === 'signed' && <Button type="button" variant="ghost" onClick={() => run(() => api.post(`${base}/ordres/${o.id}/envoi`, {}))}>{k('money.send')}</Button>}
            {write && ['draft', 'signed', 'sent'].includes(o.statut) && (
              <span className="inv-line">
                <label>{fieldLabel(k('reason'))}<input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></label>
                <Button type="button" variant="ghost" disabled={!reason.trim()} onClick={() => run(() => api.post(`${base}/ordres/${o.id}/annulation`, { reason: reason.trim() }), () => setReason(''))}>{k('money.cancel')}</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {write && (accounts.length === 0 ? <p className="inv-muted">{k('money.noVerifiedAccount')}</p> : (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/ordres`, { accountId: form.accountId, amount: toMinorUnits(form.amount, currency), currency, purpose: form.purpose.trim(), fees: form.fees }), () => setForm({ accountId: '', amount: '', purpose: '', fees: 'SHA' })); }}>
          <label>{fieldLabel(k('money.account'))}
            <select required value={form.accountId} onChange={(e) => setForm((p) => ({ ...p, accountId: e.target.value }))}>
              <option value="">{k('choose')}</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.banque} · {a.compte}</option>)}
            </select>
          </label>
          <label>{fieldLabel(k('base.amount', { currency }))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.purpose'))}<input required value={form.purpose} maxLength={200} onChange={(e) => setForm((p) => ({ ...p, purpose: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.feesRule'))}
            <select value={form.fees} onChange={(e) => setForm((p) => ({ ...p, fees: e.target.value }))}>{['OUR', 'SHA', 'BEN'].map((f) => <option key={f} value={f}>{k(`money.feeRules.${f}`)}</option>)}</select>
          </label>
          <Button type="submit" variant="ghost">{k('money.addOrder')}</Button>
        </form>
      ))}
      <p className="inv-muted">{k('money.ordersHint')}</p>
    </div>
  );
}

function Flows({ file, base, k, run, write, docs, language }) {
  const money = file.argent;
  const importing = file.operation.sens !== 'export';
  const main = importing ? 'debit' : 'credit';
  const directions = importing ? ['debit', 'fee', 'return'] : ['credit', 'fee'];
  const empty = { direction: main, amount: '', currency: money.soldes.devise, valueDate: '', bankRef: '', orderId: '', originalFlowId: '', docId: '' };
  const [form, setForm] = useState(empty);
  const [alloc, setAlloc] = useState({ flowId: '', target: 'charge:fee', amount: '' });
  const invoices = money.factures ?? [];
  const sent = money.ordres.filter((o) => o.statut === 'sent');
  const debits = money.flux.filter((f) => f.sens === 'debit');
  const submit = (e) => {
    e.preventDefault();
    const body = { direction: form.direction, amount: toMinorUnits(form.amount, form.currency), currency: form.currency, valueDate: day(form.valueDate), bankRef: form.bankRef.trim(), docId: form.docId };
    if (form.direction === 'debit' && form.orderId) body.orderId = form.orderId;
    if (form.direction === 'return') body.originalFlowId = form.originalFlowId;
    return run(() => api.post(`${base}/flux`, body), () => setForm(empty));
  };
  return (
    <div data-trade-flows={money.flux.length}>
      <h5>{k('money.flows')}</h5>
      {money.flux.length === 0 && <p className="inv-muted">{k('money.noFlow')}</p>}
      <ul>
        {money.flux.map((f) => (
          <li key={f.id} data-trade-flow={f.sens}>
            {k(`money.directions.${f.sens}`)} · {formatMoney(language, f.montant, f.devise)} · {formatDate(language, f.valeur)} · {f.referenceBanque}
            {f.equivalentDa != null && ` · ${k('money.equivalent', { amount: formatMoney(language, f.equivalentDa, 'DZD'), source: f.coursSource })}`}
            {f.alloue > 0 && ` · ${k('money.allocated', { amount: formatMoney(language, f.alloue, f.devise) })}`}
          </li>
        ))}
      </ul>
      {write && (
        <form className="inv-line" onSubmit={submit}>
          <label>{fieldLabel(k('money.direction'))}
            <select value={form.direction} onChange={(e) => setForm((p) => ({ ...p, direction: e.target.value, currency: e.target.value === 'fee' ? 'DZD' : money.soldes.devise }))}>{directions.map((d) => <option key={d} value={d}>{k(`money.directions.${d}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('base.amount', { currency: form.currency }))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          {form.direction === 'fee' && <label>{fieldLabel(k('money.currency'))}<input required value={form.currency} maxLength={3} onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value.toUpperCase() }))} /></label>}
          <label>{fieldLabel(k('money.valueDate'))}<DateInput required value={form.valueDate} onChange={(e) => setForm((p) => ({ ...p, valueDate: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.bankRef'))}<input required value={form.bankRef} maxLength={60} onChange={(e) => setForm((p) => ({ ...p, bankRef: e.target.value }))} /></label>
          {form.direction === 'debit' && sent.length > 0 && (
            <label>{fieldLabel(k('money.order'))}
              <select value={form.orderId} onChange={(e) => setForm((p) => ({ ...p, orderId: e.target.value }))}><option value="">{k('money.noOrderLinked')}</option>{sent.map((o) => <option key={o.id} value={o.id}>{formatMoney(language, o.montant, o.devise)} · {o.motif}</option>)}</select>
            </label>
          )}
          {form.direction === 'return' && (
            <label>{fieldLabel(k('money.original'))}
              <select required value={form.originalFlowId} onChange={(e) => setForm((p) => ({ ...p, originalFlowId: e.target.value }))}><option value="">{k('choose')}</option>{debits.map((f) => <option key={f.id} value={f.id}>{f.referenceBanque} · {formatMoney(language, f.montant, f.devise)}</option>)}</select>
            </label>
          )}
          <Proof docs={docs} value={form.docId} onChange={(v) => setForm((p) => ({ ...p, docId: v }))} k={k} />
          <Button type="submit" variant="ghost" disabled={!form.docId}>{k('money.addFlow')}</Button>
        </form>
      )}
      {write && money.flux.length > 0 && (
        <form className="inv-line" onSubmit={(e) => {
          e.preventDefault();
          const flow = money.flux.find((f) => f.id === alloc.flowId);
          const [kind, value] = alloc.target.split(':');
          const body = { ...(kind === 'doc' ? { documentId: value } : { chargeKind: value }), amount: toMinorUnits(alloc.amount, flow?.devise ?? 'DZD'), idempotencyKey: newKey() };
          return run(() => api.post(`${base}/flux/${alloc.flowId}/allocations`, body), () => setAlloc({ flowId: '', target: 'charge:fee', amount: '' }));
        }}>
          <label>{fieldLabel(k('money.flow'))}
            <select required value={alloc.flowId} onChange={(e) => setAlloc((p) => ({ ...p, flowId: e.target.value }))}><option value="">{k('choose')}</option>{money.flux.map((f) => <option key={f.id} value={f.id}>{f.referenceBanque}</option>)}</select>
          </label>
          <label>{fieldLabel(k('money.target'))}
            <select value={alloc.target} onChange={(e) => setAlloc((p) => ({ ...p, target: e.target.value }))}>
              {invoices.length > 0 && <optgroup label={k('money.invoices')}>{invoices.map((d) => <option key={d.id} value={`doc:${d.id}`}>{d.numero ?? d.libelle} · {formatMoney(language, d.montant, d.devise)}</option>)}</optgroup>}
              <optgroup label={k('money.charge')}>{['fee', 'commission', 'tax', 'deposit'].map((c) => <option key={c} value={`charge:${c}`}>{k(`money.charges.${c}`)}</option>)}</optgroup>
            </select>
          </label>
          <label>{fieldLabel(k('money.allocatedAmount'))}<input required inputMode="decimal" value={alloc.amount} onChange={(e) => setAlloc((p) => ({ ...p, amount: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{k('money.allocate')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('money.flowsHint')}</p>
    </div>
  );
}

/** TLS-F003 / F009: a withholding on a validated tax note; it settles its part of the invoice once its receipt is recorded. */
function Withholdings({ file, base, k, run, write, docs, language }) {
  const money = file.argent;
  const currency = money.soldes.devise;
  const invoices = (money.factures ?? []).filter((d) => d.devise === currency);
  const empty = { documentId: '', tax: 'income', baseAmount: '', amount: '', ratePct: '', noteRef: '', noteDocId: '' };
  const [form, setForm] = useState(empty);
  const [pay, setPay] = useState({ paidDa: '', paidAt: '', receiptRef: '', receiptDocId: '' });
  const m = (v) => formatMoney(language, v, currency);
  const submit = (e) => {
    e.preventDefault();
    const body = { tax: form.tax, currency, baseAmount: toMinorUnits(form.baseAmount, currency), amount: toMinorUnits(form.amount, currency), noteRef: form.noteRef.trim(), noteDocId: form.noteDocId };
    if (form.documentId) body.documentId = form.documentId;
    if (form.ratePct !== '') body.ratePct = Number(String(form.ratePct).replace(',', '.')) / 100;
    return run(() => api.post(`${base}/retenues`, body), () => setForm(empty));
  };
  return (
    <div data-trade-withholdings={money.retenues.length}>
      <h5>{k('money.withholdings')}</h5>
      {money.retenues.length === 0 && <p className="inv-muted">{k('money.noWithholding')}</p>}
      <ul>
        {money.retenues.map((w) => (
          <li key={w.id} data-trade-withholding={w.statut}>
            {k(`money.taxes.${w.impot}`)} · {k('money.withheld', { amount: m(w.montant), base: m(w.base) })} · {w.note} · {k(`money.withholdingStatuses.${w.statut}`)}
            {w.quittance && ` · ${k('money.receipt', { ref: w.quittance, amount: formatMoney(language, w.payeDa, 'DZD'), date: formatDate(language, w.payeLe) })}`}
            {write && w.statut === 'computed' && (
              <span className="inv-line">
                <label>{fieldLabel(k('money.paidDa'))}<input inputMode="decimal" value={pay.paidDa} onChange={(e) => setPay((p) => ({ ...p, paidDa: e.target.value }))} /></label>
                <label>{fieldLabel(k('money.paidAt'))}<DateInput value={pay.paidAt} onChange={(e) => setPay((p) => ({ ...p, paidAt: e.target.value }))} /></label>
                <label>{fieldLabel(k('money.receiptRef'))}<input value={pay.receiptRef} maxLength={60} onChange={(e) => setPay((p) => ({ ...p, receiptRef: e.target.value }))} /></label>
                <Proof docs={docs} value={pay.receiptDocId} onChange={(v) => setPay((p) => ({ ...p, receiptDocId: v }))} k={k} />
                <Button type="button" variant="ghost" disabled={!pay.paidDa || !pay.paidAt || !pay.receiptRef.trim() || !pay.receiptDocId}
                  onClick={() => run(() => api.post(`${base}/retenues/${w.id}/justification`, { paidDa: toMinorUnits(pay.paidDa, 'DZD'), paidAt: day(pay.paidAt), receiptRef: pay.receiptRef.trim(), receiptDocId: pay.receiptDocId }), () => setPay({ paidDa: '', paidAt: '', receiptRef: '', receiptDocId: '' }))}>
                  {k('money.justify')}
                </Button>
                <Button type="button" variant="ghost" onClick={() => run(() => api.delete(`${base}/retenues/${w.id}`))}>{k('money.withdraw')}</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {write && (
        <form className="inv-line" onSubmit={submit}>
          <label>{fieldLabel(k('money.invoice'))}
            <select value={form.documentId} onChange={(e) => setForm((p) => ({ ...p, documentId: e.target.value }))}>
              <option value="">{k('money.wholeContract')}</option>
              {invoices.map((d) => <option key={d.id} value={d.id}>{d.numero ?? d.libelle} · {m(d.montant)}</option>)}
            </select>
          </label>
          <label>{fieldLabel(k('money.tax'))}
            <select value={form.tax} onChange={(e) => setForm((p) => ({ ...p, tax: e.target.value }))}>{['income', 'vat', 'other'].map((x) => <option key={x} value={x}>{k(`money.taxes.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('money.taxBase', { currency }))}<input required inputMode="decimal" value={form.baseAmount} onChange={(e) => setForm((p) => ({ ...p, baseAmount: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.taxRate'))}<input inputMode="decimal" value={form.ratePct} onChange={(e) => setForm((p) => ({ ...p, ratePct: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.withheldAmount', { currency }))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('money.taxNote'))}<input required value={form.noteRef} maxLength={60} onChange={(e) => setForm((p) => ({ ...p, noteRef: e.target.value }))} /></label>
          <Proof docs={docs} value={form.noteDocId} onChange={(v) => setForm((p) => ({ ...p, noteDocId: v }))} k={k} />
          <Button type="submit" variant="ghost" disabled={!form.noteDocId}>{k('money.addWithholding')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('money.withholdingsHint')}</p>
    </div>
  );
}

function Messages({ file, base, k, run, write, docs, language }) {
  const money = file.argent;
  const [content, setContent] = useState('');
  const [proof, setProof] = useState('');
  const direction = file.operation.sens !== 'export' ? 'debit' : 'credit';
  return (
    <div data-trade-messages={money.messages.length}>
      <h5>{k('money.messages')}</h5>
      {money.messages.length === 0 && <p className="inv-muted">{k('money.noMessage')}</p>}
      <ul>
        {money.messages.map((m) => (
          <li key={m.id}>
            <strong>{m.format}</strong>
            {m.champs.reference && ` · ${m.champs.reference}`}
            {m.champs.amount != null && m.champs.currency && ` · ${formatMoney(language, m.champs.amount, m.champs.currency)}`}
            {m.champs.valueDate && ` · ${formatDate(language, m.champs.valueDate)}`}
            {m.champs.expiresAt && ` · ${k('commit.expiry', { date: formatDate(language, m.champs.expiresAt) })}`}
            {m.lie ? ` · ${k('money.messageLinked')}` : write && m.format.startsWith('pacs') && (
              <span className="inv-line">
                <Proof docs={docs} value={proof} onChange={setProof} k={k} />
                <Button type="button" variant="ghost" disabled={!proof} onClick={() => run(() => api.post(`${base}/flux`, { direction, messageId: m.id, docId: proof }))}>{k('money.flowFromMessage')}</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {write && (
        <form onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/messages`, { content }), () => setContent('')); }}>
          <label>{fieldLabel(k('money.messageText'))}<textarea required rows={4} value={content} onChange={(e) => setContent(e.target.value)} /></label>
          <Button type="submit" variant="ghost">{k('money.importMessage')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('money.messagesHint')}</p>
    </div>
  );
}

function Instrument({ item, base, k, run, write, docs, language }) {
  const m = (v) => formatMoney(language, v, item.devise);
  const [present, setPresent] = useState({ shippedAt: '', presentedAt: '', amount: '' });
  const [reserves, setReserves] = useState('');
  const [amend, setAmend] = useState({ expiresAt: '', amount: '' });
  const [bill, setBill] = useState({ amount: '', acceptedAt: '', dueAt: '', acceptanceRef: '', docId: '' });
  const post = (path, body) => run(() => api.post(`${base}/${path}`, body));
  const open = ['issued', 'used'].includes(item.statut);
  const pendingVersion = item.versions.find((v) => v.statut === 'proposed');
  return (
    <li data-trade-instrument={item.statut}>
      <strong>{k(`commit.types.${item.type}`)} · {k(`commit.modes.${item.mode}`)}</strong> · {item.banque} · {m(item.montant)} · {k(`commit.statuses.${item.statut}`)}
      {item.reference && ` · ${item.reference}`}
      {item.instructionsRefus && ` · ${k('commit.instructionsShown', { text: item.instructionsRefus })}`}
      {item.assurance && ` · ${k('commit.insuranceRef')} : ${item.assurance}`}
      {item.sansAssurance && <strong className="business-document-warning"> · {k('commit.noInsurance')}</strong>}
      {item.type === 'lc' && ` · ${k('commit.figures', { ceiling: m(item.plafond), drawn: m(item.utilise), left: m(item.disponible) })}`}
      {item.expiration && ` · ${k('commit.expiry', { date: formatDate(language, item.expiration) })}`}
      {item.confirme && ` · ${k('commit.confirmed')}`}
      {item.versions.length > 0 && <p className="inv-muted">{k('commit.versionLine', { version: item.version })} {item.versions.map((v) => `${v.version} : ${k(`commit.versionStatuses.${v.statut}`)}`).join(' · ')}</p>}
      {write && item.statut === 'draft' && <Button type="button" variant="ghost" onClick={() => post(`instruments/${item.id}/demande`, {})}>{k('commit.request')}</Button>}
      {write && item.statut === 'requested' && <Decide k={k} docs={docs} actions={[[k('commit.issue'), (b) => post(`instruments/${item.id}/emission`, b)]]} />}
      {write && item.statut === 'issued' && item.type === 'lc' && !item.confirme && <Decide k={k} docs={docs} actions={[[k('commit.confirm'), (b) => post(`instruments/${item.id}/confirmation`, b)]]} />}
      {write && item.statut === 'issued' && !pendingVersion && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); const changes = {}; if (amend.expiresAt) changes.expiresAt = day(amend.expiresAt); if (amend.amount) changes.amount = toMinorUnits(amend.amount, item.devise); return run(() => api.post(`${base}/instruments/${item.id}/avenants`, { changes }), () => setAmend({ expiresAt: '', amount: '' })); }}>
          <label>{fieldLabel(k('commit.newExpiry'))}<DateInput value={amend.expiresAt} onChange={(e) => setAmend((p) => ({ ...p, expiresAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.newAmount'))}<input inputMode="decimal" value={amend.amount} onChange={(e) => setAmend((p) => ({ ...p, amount: e.target.value }))} /></label>
          <Button type="submit" variant="ghost" disabled={!amend.expiresAt && !amend.amount}>{k('commit.proposeAmendment')}</Button>
        </form>
      )}
      {write && pendingVersion && <Decide k={k} docs={docs} actions={[[k('commit.accept'), (b) => post(`avenants/${pendingVersion.id}/decision`, { ...b, decision: 'accepted' })], [k('commit.refuse'), (b) => post(`avenants/${pendingVersion.id}/decision`, { ...b, decision: 'refused' })]]} />}
      {item.presentations.length > 0 && (
        <ul>
          {item.presentations.map((p) => (
            <li key={p.id} data-trade-presentation={p.decision}>
              {k('commit.presented', { date: formatDate(language, p.presenteLe), amount: m(p.montant) })}
              {p.limite && ` · ${k('commit.deadline', { date: formatDate(language, p.limite) })}`}
              {p.tardive && <strong> · {k('commit.late')}</strong>} · {k(`commit.decisions.${p.decision}`)}
              {write && p.decision === 'pending' && (
                <Decide k={k} docs={docs}
                  extra={<label>{fieldLabel(k('commit.reserves'))}<input value={reserves} maxLength={300} onChange={(e) => setReserves(e.target.value)} /></label>}
                  actions={[
                    [k('commit.decisions.compliant'), (b) => post(`presentations/${p.id}/decision`, { ...b, decision: 'compliant' })],
                    [k('commit.decisions.discrepant'), (b) => post(`presentations/${p.id}/decision`, { ...b, decision: 'discrepant', reserves: reserves.split(';').map((r) => r.trim()).filter(Boolean) })],
                    [k('commit.decisions.refused'), (b) => post(`presentations/${p.id}/decision`, { ...b, decision: 'refused' })],
                  ]} />
              )}
              {p.reserves.length > 0 && (
                <ul>{p.reserves.map((r) => (
                  <li key={r.id}>{r.libelle} · {k(`commit.reserveStatuses.${r.statut}`)}
                    {write && r.statut === 'open' && <Decide k={k} docs={docs} actions={['lifted', 'accepted', 'refused'].map((d) => [k(`commit.reserveStatuses.${d}`), (b) => post(`reserves/${r.id}/decision`, { ...b, decision: d })])} />}
                  </li>
                ))}</ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {write && open && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/instruments/${item.id}/presentations`, { presentedAt: day(present.presentedAt), ...(present.shippedAt ? { shippedAt: day(present.shippedAt) } : {}), amount: toMinorUnits(present.amount, item.devise) }), () => setPresent({ shippedAt: '', presentedAt: '', amount: '' })); }}>
          <label>{fieldLabel(k('commit.shippedAt'))}<DateInput value={present.shippedAt} onChange={(e) => setPresent((p) => ({ ...p, shippedAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.presentedAt'))}<DateInput required value={present.presentedAt} onChange={(e) => setPresent((p) => ({ ...p, presentedAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.amount', { currency: item.devise }))}<input required inputMode="decimal" value={present.amount} onChange={(e) => setPresent((p) => ({ ...p, amount: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{k('commit.present')}</Button>
        </form>
      )}
      {item.effets.length > 0 && (
        <ul>{item.effets.map((b) => (
          <li key={b.id} data-trade-bill={b.statut}>{k('commit.bill', { amount: m(b.montant), date: formatDate(language, b.echeance) })} · {k(`commit.billStatuses.${b.statut}`)}
            {write && b.statut !== 'paid' && <Decide k={k} docs={docs} actions={['paid', 'unpaid', 'protested'].map((st) => [k(`commit.billStatuses.${st}`), (x) => post(`effets/${b.id}/sort`, { ...x, status: st })])} />}
          </li>
        ))}</ul>
      )}
      {write && open && BILL_MODES.includes(item.mode) && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/instruments/${item.id}/effets`, { amount: toMinorUnits(bill.amount, item.devise), currency: item.devise, acceptedAt: day(bill.acceptedAt), dueAt: day(bill.dueAt), acceptanceRef: bill.acceptanceRef.trim(), docId: bill.docId }), () => setBill({ amount: '', acceptedAt: '', dueAt: '', acceptanceRef: '', docId: '' })); }}>
          <label>{fieldLabel(k('base.amount', { currency: item.devise }))}<input required inputMode="decimal" value={bill.amount} onChange={(e) => setBill((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.acceptedAt'))}<DateInput required value={bill.acceptedAt} onChange={(e) => setBill((p) => ({ ...p, acceptedAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.dueAt'))}<DateInput required value={bill.dueAt} onChange={(e) => setBill((p) => ({ ...p, dueAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.acceptanceRef'))}<input required value={bill.acceptanceRef} maxLength={60} onChange={(e) => setBill((p) => ({ ...p, acceptanceRef: e.target.value }))} /></label>
          <Proof docs={docs} value={bill.docId} onChange={(v) => setBill((p) => ({ ...p, docId: v }))} k={k} />
          <Button type="submit" variant="ghost" disabled={!bill.docId}>{k('commit.addBill')}</Button>
        </form>
      )}
      {write && ['issued', 'used'].includes(item.statut) && (
        <Decide k={k} docs={docs} actions={[...(item.statut === 'used' || item.type === 'collection' ? [[k('commit.statuses.settled'), (b) => post(`instruments/${item.id}/cloture`, { ...b, to: 'settled' })]] : []), [k('commit.statuses.expired'), (b) => post(`instruments/${item.id}/cloture`, { ...b, to: 'expired' })]]} />
      )}
    </li>
  );
}

function Instruments({ file, base, k, run, write, docs, language }) {
  const c = file.engagements;
  const lc = c.instrumentType === 'lc';
  const currency = file.argent.soldes.devise;
  const empty = { mode: lc ? 'sight' : 'dp', bank: file.qualification?.banque ?? '', amount: '', tolerance: '', expiresAt: '', presentationDays: '', partialAllowed: false, instructions: '', insurance: '' };
  const [form, setForm] = useState(empty);
  if (!c.instrumentType) return null;
  const submit = (e) => {
    e.preventDefault();
    const body = { mode: form.mode, bank: form.bank.trim(), amount: toMinorUnits(form.amount, currency), currency, partialAllowed: form.partialAllowed };
    if (lc && form.tolerance) body.tolerancePct = Number(form.tolerance.replace(',', '.')) / 100;
    if (form.expiresAt) body.expiresAt = day(form.expiresAt);
    if (lc && form.presentationDays) body.presentationDays = Number(form.presentationDays);
    if (!lc && form.instructions.trim()) body.refusalInstructions = form.instructions.trim();
    if (!lc && form.insurance.trim()) body.insuranceRef = form.insurance.trim();
    return run(() => api.post(`${base}/instruments`, body), () => setForm(empty));
  };
  return (
    <div data-trade-instruments={c.instruments.length}>
      <h5>{k(`commit.title.${c.instrumentType}`)}</h5>
      {c.instruments.length === 0 && <p className="inv-muted">{k('commit.noInstrument')}</p>}
      <ul>{c.instruments.map((i) => <Instrument key={`${i.id}-${i.version}-${i.statut}`} item={i} base={base} k={k} run={run} write={write} docs={docs} language={language} />)}</ul>
      {write && (
        <form className="inv-line" onSubmit={submit}>
          <label>{fieldLabel(k('commit.mode'))}
            <select value={form.mode} onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))}>{(lc ? ['sight', 'deferred', 'acceptance', 'negotiation'] : ['dp', 'da']).map((x) => <option key={x} value={x}>{k(`commit.modes.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('commit.bank'))}<input required value={form.bank} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bank: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.amount', { currency }))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          {lc && <label>{fieldLabel(k('commit.tolerance'))}<input inputMode="decimal" value={form.tolerance} onChange={(e) => setForm((p) => ({ ...p, tolerance: e.target.value }))} /></label>}
          <label>{fieldLabel(k('commit.expiresAt'))}<DateInput value={form.expiresAt} onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))} /></label>
          {lc && <label>{fieldLabel(k('commit.presentationDays'))}<input inputMode="numeric" value={form.presentationDays} onChange={(e) => setForm((p) => ({ ...p, presentationDays: e.target.value }))} /></label>}
          {!lc && <label>{fieldLabel(k('commit.refusalInstructions'))}<input required maxLength={300} value={form.instructions} onChange={(e) => setForm((p) => ({ ...p, instructions: e.target.value }))} /></label>}
          {!lc && form.mode === 'da' && <label>{fieldLabel(k('commit.insuranceRef'))}<input maxLength={60} value={form.insurance} onChange={(e) => setForm((p) => ({ ...p, insurance: e.target.value }))} /></label>}
          <label><input type="checkbox" checked={form.partialAllowed} onChange={(e) => setForm((p) => ({ ...p, partialAllowed: e.target.checked }))} /> {k('commit.partial')}</label>
          <Button type="submit" variant="ghost">{k('commit.addInstrument')}</Button>
        </form>
      )}
      <p className="inv-muted">{k(`commit.hint.${c.instrumentType}`)}</p>
    </div>
  );
}

function Guarantee({ g, base, k, run, write, docs, language }) {
  const m = (v) => formatMoney(language, v, g.devise);
  const [act, setAct] = useState({ kind: 'reduce', amount: '', newExpiry: '' });
  const [call, setCall] = useState({ receivedAt: '', amount: '', place: '', docId: '' });
  const [expiry, setExpiry] = useState('');
  const post = (path, body) => run(() => api.post(`${base}/${path}`, body));
  const live = ['issued', 'called'].includes(g.statut);
  return (
    <li data-trade-guarantee={g.statut}>
      <strong>{k(`commit.guaranteeTypes.${g.type}`)}</strong> · {k(`commit.guaranteeDirections.${g.sens}`)} · {g.beneficiaire} · {g.banque} · {m(g.montant)} · {k(`commit.guaranteeStatuses.${g.statut}`)}
      {g.reference && ` · ${g.reference}`}
      {` · ${k('commit.exposure', { outstanding: m(g.encours), callable: m(g.appelable) })}`}
      {g.appelsEnCours > 0 && <strong> · {k('commit.callsPending', { amount: m(g.appelsEnCours) })}</strong>}
      {g.expiration && ` · ${k('commit.expiry', { date: formatDate(language, g.expiration) })}`}
      {g.indirecte && ` · ${k('commit.indirectBadge')}`}
      {g.lieuPresentation && ` · ${k('commit.presentationPlace')} : ${g.lieuPresentation}`}
      {write && g.statut === 'draft' && <Button type="button" variant="ghost" onClick={() => post(`garanties/${g.id}/demande`, {})}>{k('commit.request')}</Button>}
      {write && g.statut === 'requested' && <Decide k={k} docs={docs} actions={[[k('commit.issue'), (b) => post(`garanties/${g.id}/actes`, { ...b, kind: 'issue' })]]} />}
      {write && live && (
        <Decide k={k} docs={docs}
          extra={(
            <>
              <label>{fieldLabel(k('commit.act'))}
                <select value={act.kind} onChange={(e) => setAct((p) => ({ ...p, kind: e.target.value }))}>{['reduce', 'extend', 'amend', 'release'].map((x) => <option key={x} value={x}>{k(`commit.acts.${x}`)}</option>)}</select>
              </label>
              {act.kind === 'reduce' && <label>{fieldLabel(k('commit.reduction', { currency: g.devise }))}<input inputMode="decimal" value={act.amount} onChange={(e) => setAct((p) => ({ ...p, amount: e.target.value }))} /></label>}
              {act.kind === 'extend' && <label>{fieldLabel(k('commit.newExpiry'))}<DateInput value={act.newExpiry} onChange={(e) => setAct((p) => ({ ...p, newExpiry: e.target.value }))} /></label>}
            </>
          )}
          actions={[[k('commit.recordAct'), (b) => post(`garanties/${g.id}/actes`, { ...b, kind: act.kind, ...(act.kind === 'reduce' && act.amount ? { amountDelta: toMinorUnits(act.amount, g.devise) } : {}), ...(act.kind === 'extend' && act.newExpiry ? { newExpiry: day(act.newExpiry) } : {}) })]]} />
      )}
      {g.appels.length > 0 && (
        <ul>{g.appels.map((c) => (
          <li key={c.id} data-trade-call={c.decision}>{k('commit.call', { date: formatDate(language, c.recuLe), amount: m(c.montant) })} · {k(`commit.callDecisions.${c.decision}`)}
            {c.lieu && ` · ${c.lieu}`}
            {c.horsLieu && <strong className="business-document-warning"> · {k('commit.callOffPlace', { place: g.lieuPresentation })}</strong>}
            {write && c.decision === 'pending' && (
              <Decide k={k} docs={docs}
                extra={<label>{fieldLabel(k('commit.newExpiry'))}<DateInput value={expiry} onChange={(e) => setExpiry(e.target.value)} /></label>}
                actions={[
                  [k('commit.callDecisions.paid'), (b) => post(`appels/${c.id}/decision`, { ...b, decision: 'paid' })],
                  [k('commit.callDecisions.extended'), (b) => post(`appels/${c.id}/decision`, { ...b, decision: 'extended', newExpiry: day(expiry) })],
                  [k('commit.callDecisions.rejected'), (b) => post(`appels/${c.id}/decision`, { ...b, decision: 'rejected' })],
                ]} />
            )}
          </li>
        ))}</ul>
      )}
      {write && live && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/garanties/${g.id}/appels`, { receivedAt: day(call.receivedAt), amount: toMinorUnits(call.amount, g.devise), ...(call.place.trim() ? { place: call.place.trim() } : {}), docId: call.docId }), () => setCall({ receivedAt: '', amount: '', place: '', docId: '' })); }}>
          <label>{fieldLabel(k('commit.receivedAt'))}<DateInput required value={call.receivedAt} onChange={(e) => setCall((p) => ({ ...p, receivedAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.amount', { currency: g.devise }))}<input required inputMode="decimal" value={call.amount} onChange={(e) => setCall((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.callPlace'))}<input required={Boolean(g.lieuPresentation)} maxLength={120} value={call.place} onChange={(e) => setCall((p) => ({ ...p, place: e.target.value }))} /></label>
          <Proof docs={docs} value={call.docId} onChange={(v) => setCall((p) => ({ ...p, docId: v }))} k={k} />
          <Button type="submit" variant="ghost" disabled={!call.docId}>{k('commit.addCall')}</Button>
        </form>
      )}
    </li>
  );
}

function Guarantees({ file, base, k, run, write, docs, language }) {
  const c = file.engagements;
  const currency = file.argent.soldes.devise;
  const empty = { direction: 'issued', type: 'performance', beneficiary: '', bank: file.qualification?.banque ?? '', amount: '', pct: '', expiresAt: '', rules: 'local', counterOfId: '', indirect: false, place: '' };
  const [form, setForm] = useState(empty);
  const submit = (e) => {
    e.preventDefault();
    const body = { direction: form.direction, type: form.type, beneficiary: form.beneficiary.trim(), bank: form.bank.trim(), rules: form.rules };
    if (form.amount) body.amount = toMinorUnits(form.amount, currency);
    else if (form.pct) body.contractPct = Number(form.pct.replace(',', '.')) / 100;
    if (form.expiresAt) body.expiresAt = day(form.expiresAt);
    if (form.type === 'counter' && form.counterOfId) body.counterOfId = form.counterOfId;
    if (form.type !== 'counter' && form.indirect) body.indirect = true;
    if (form.place.trim()) body.presentationPlace = form.place.trim();
    return run(() => api.post(`${base}/garanties`, body), () => setForm(empty));
  };
  return (
    <div data-trade-guarantees={c.garanties.length}>
      <h5>{k('commit.guarantees')}</h5>
      {c.garanties.length === 0 && <p className="inv-muted">{k('commit.noGuarantee')}</p>}
      <ul>{c.garanties.map((g) => <Guarantee key={`${g.id}-${g.statut}-${g.encours}`} g={g} base={base} k={k} run={run} write={write} docs={docs} language={language} />)}</ul>
      {c.concordances.map((x) => (
        <p key={x.contreGarantie} className={x.aExaminer ? 'business-document-warning' : undefined}>
          {k('commit.concordance', { gap: formatMoney(language, x.ecartMontant, currency), days: x.margeJours ?? '–' })}{x.aExaminer && ` · ${k('commit.toReview')}`}
        </p>
      ))}
      {write && (
        <form className="inv-line" onSubmit={submit}>
          <label>{fieldLabel(k('commit.guaranteeDirection'))}
            <select value={form.direction} onChange={(e) => setForm((p) => ({ ...p, direction: e.target.value }))}>{['issued', 'received'].map((x) => <option key={x} value={x}>{k(`commit.guaranteeDirections.${x}`)}</option>)}</select>
          </label>
          <label>{fieldLabel(k('commit.guaranteeType'))}
            <select value={form.type} onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}>{['bid', 'advance', 'performance', 'retention', 'payment', 'customs_tax', 'standby', 'counter'].map((x) => <option key={x} value={x}>{k(`commit.guaranteeTypes.${x}`)}</option>)}</select>
          </label>
          {form.type === 'counter' && (
            <label>{fieldLabel(k('commit.backs'))}
              <select required value={form.counterOfId} onChange={(e) => setForm((p) => ({ ...p, counterOfId: e.target.value }))}><option value="">{k('choose')}</option>{c.garanties.filter((g) => g.type !== 'counter').map((g) => <option key={g.id} value={g.id}>{g.beneficiaire} · {formatMoney(language, g.montant, g.devise)}</option>)}</select>
            </label>
          )}
          <label>{fieldLabel(k('commit.beneficiary'))}<input required value={form.beneficiary} maxLength={160} onChange={(e) => setForm((p) => ({ ...p, beneficiary: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.bank'))}<input required value={form.bank} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bank: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.amount', { currency }))}<input inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.share'))}<input inputMode="decimal" value={form.pct} onChange={(e) => setForm((p) => ({ ...p, pct: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.expiresAt'))}<DateInput value={form.expiresAt} onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value }))} /></label>
          <label>{fieldLabel(k('commit.presentationPlace'))}<input maxLength={120} value={form.place} onChange={(e) => setForm((p) => ({ ...p, place: e.target.value }))} /></label>
          {form.type !== 'counter' && (
            <label><input type="checkbox" checked={form.indirect} onChange={(e) => setForm((p) => ({ ...p, indirect: e.target.checked }))} /> {k('commit.indirect')}</label>
          )}
          <label>{fieldLabel(k('commit.rules'))}
            <select value={form.rules} onChange={(e) => setForm((p) => ({ ...p, rules: e.target.value }))}>{['local', 'URDG758', 'ISP98'].map((x) => <option key={x} value={x}>{k(`commit.ruleSets.${x}`)}</option>)}</select>
          </label>
          <Button type="submit" variant="ghost" disabled={!form.amount && !form.pct}>{k('commit.addGuarantee')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('commit.guaranteesHint')}</p>
    </div>
  );
}

function Covers({ file, base, k, run, write, docs, language }) {
  const c = file.engagements;
  const targets = [...c.instruments.map((i) => ({ key: `i:${i.id}`, label: `${k(`commit.types.${i.type}`)} · ${i.reference ?? i.banque}` })), ...c.garanties.map((g) => ({ key: `g:${g.id}`, label: `${k(`commit.guaranteeTypes.${g.type}`)} · ${g.beneficiaire}` }))];
  const empty = { target: '', kind: 'cash_margin', amount: '', blockedAt: '' };
  const [form, setForm] = useState(empty);
  if (targets.length === 0) return null;
  return (
    <div data-trade-covers={c.couvertures.length}>
      <h5>{k('commit.covers')}</h5>
      {c.couvertures.length === 0 && <p className="inv-muted">{k('commit.noCover')}</p>}
      <ul>{c.couvertures.map((s) => (
        <li key={s.id} data-trade-cover={s.libereLe ? 'released' : 'blocked'}>
          {k(`commit.coverKinds.${s.nature}`)} · {formatMoney(language, s.montantDa, 'DZD')} · {k('commit.blockedOn', { date: formatDate(language, s.bloqueLe) })}
          {s.libereLe ? ` · ${k('commit.releasedOn', { date: formatDate(language, s.libereLe) })}` : write && <Decide k={k} docs={docs} actions={[[k('commit.release'), (b) => run(() => api.post(`${base}/couvertures/${s.id}/mainlevee`, b))]]} />}
        </li>
      ))}</ul>
      {write && (
        <Decide k={k} docs={docs}
          extra={(
            <>
              <label>{fieldLabel(k('commit.covered'))}
                <select value={form.target} onChange={(e) => setForm((p) => ({ ...p, target: e.target.value }))}><option value="">{k('choose')}</option>{targets.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
              </label>
              <label>{fieldLabel(k('commit.coverKind'))}
                <select value={form.kind} onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value }))}>{['cash_margin', 'deposit', 'pledge'].map((x) => <option key={x} value={x}>{k(`commit.coverKinds.${x}`)}</option>)}</select>
              </label>
              <label>{fieldLabel(k('base.amount', { currency: 'DZD' }))}<input inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
              <label>{fieldLabel(k('commit.blockedAt'))}<DateInput value={form.blockedAt} onChange={(e) => setForm((p) => ({ ...p, blockedAt: e.target.value }))} /></label>
            </>
          )}
          actions={[[k('commit.addCover'), (b) => {
            if (!form.target || !form.amount || !form.blockedAt) return undefined;
            const [type, id] = form.target.split(':');
            return run(() => api.post(`${base}/couvertures`, { ...b, kind: form.kind, amountDa: toMinorUnits(form.amount, 'DZD'), blockedAt: day(form.blockedAt), ...(type === 'i' ? { instrumentId: id } : { guaranteeId: id }) }), () => setForm(empty));
          }]]} />
      )}
      <p className="inv-muted">{k('commit.coversHint')}</p>
    </div>
  );
}

/** The money and the commitments of a qualified file. */
export default function TradeFileMoney({ file, base, k, run, write, docs }) {
  const { i18n } = useTranslation();
  if (!file.argent || !file.engagements) return null;
  const common = { file, base, k, run, write, docs, language: i18n.language };
  const importing = file.operation.sens !== 'export';
  return (
    <div data-trade-money>
      <h5>{k('money.title')}</h5>
      <Balances money={file.argent} k={k} language={i18n.language} />
      {importing && <Orders {...common} />}
      {file.argent.retenuesOuvertes && <Withholdings {...common} />}
      <Flows {...common} />
      <Messages {...common} />
      <Instruments {...common} />
      <Guarantees {...common} />
      <Covers {...common} />
    </div>
  );
}
