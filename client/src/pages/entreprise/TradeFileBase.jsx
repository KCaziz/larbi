import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '../../lib/api.js';
import { useApi } from '../../lib/useApi.js';
import { formatDate, formatRatio } from '../../lib/format.js';
import { formatMoney, toMinorUnits } from '../../lib/money.js';
import Button from '../../components/ui/Button.jsx';
import DateInput from '../../components/ui/DateInput.jsx';
import { fieldLabel } from '../../lib/fieldLabel.jsx';

// plan.txt lot L1 (2026-12-24): the common base of the international-trade file — what the company completes before its
// bank domiciliates the contract: the signatory, the contract in versions, the verified bank details of the counterparty,
// the screenings, the domiciliation tax of an import and the check of the financial standing. A rule not confirmed yet
// gives a simulation; a decision of the bank or the tax office is recorded with its reference and its proof.
const TAX_CATEGORIES = ['resale', 'ckd', 'services', 'royalty', 'exempt'];
const today = () => new Date().toISOString().slice(0, 10);

function ProofSelect({ docs, value, onChange, k, required = false }) {
  return (
    <label>{fieldLabel(k('proof'))}
      <select required={required} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{k('proofNone')}</option>
        {docs.map((d) => <option key={d.id} value={d.id}>{d.titre}</option>)}
      </select>
    </label>
  );
}

function Signatory({ file, base, k, run, write, language }) {
  const list = useApi('/fin/entreprise/signataires');
  const [form, setForm] = useState({ name: '', position: '', validTo: '' });
  const valid = (list.data?.signataires ?? []).filter((s) => s.valide);
  return (
    <div data-trade-signatory={file.signataire?.valide ? 'valid' : 'missing'}>
      <h5>{k('base.signatory')}</h5>
      {file.signataire ? (
        <p>{file.signataire.nom}{file.signataire.fonction && ` · ${file.signataire.fonction}`}{file.signataire.finLe && ` · ${k('base.until', { date: formatDate(language, file.signataire.finLe) })}`}{!file.signataire.valide && <strong> · {k('base.signatoryEnded')}</strong>}</p>
      ) : (
        <p className="inv-muted">{k('base.noSignatory')}</p>
      )}
      {write && valid.length > 0 && (
        <label>{fieldLabel(k('base.chooseSignatory'))}
          <select value="" onChange={(e) => e.target.value && run(() => api.post(`${base}/signataire`, { signatoryId: e.target.value }))}>
            <option value="">{k('choose')}</option>
            {valid.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
          </select>
        </label>
      )}
      {write && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post('/fin/entreprise/signataires', { name: form.name.trim(), ...(form.position.trim() ? { position: form.position.trim() } : {}), ...(form.validTo ? { validTo: form.validTo.slice(0, 10) } : {}) }), () => { setForm({ name: '', position: '', validTo: '' }); list.reload(); }); }}>
          <label>{fieldLabel(k('base.signatoryName'))}<input required value={form.name} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.position'))}<input value={form.position} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.validTo'))}<DateInput value={form.validTo} onChange={(e) => setForm((p) => ({ ...p, validTo: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{k('base.addSignatory')}</Button>
        </form>
      )}
    </div>
  );
}

function Contracts({ file, base, k, run, write, language }) {
  const currency = file.operation.devise;
  const [form, setForm] = useState({ reference: '', amount: '', paymentTerms: '' });
  const money = (v, c) => formatMoney(language, v, c);
  const draft = file.contrats.find((c) => c.statut === 'draft');
  return (
    <div data-trade-contracts={file.contrats.length}>
      <h5>{k('base.contract')}</h5>
      {file.contrats.length === 0 && <p className="inv-muted">{k('base.noContract')}</p>}
      <ul>
        {file.contrats.map((c) => (
          <li key={c.id} data-trade-contract={c.statut}>
            <strong>{k('base.version', { version: c.version })}</strong> · {c.reference} · {money(c.montant, c.devise)} · {k(`base.contractStatuses.${c.statut}`)}
            {c.incoterm && ` · ${c.incoterm}${c.versionIncoterm ? ` ${c.versionIncoterm}` : ''}${c.lieu ? ` ${c.lieu}` : ''}`}
            {c.valideLe && ` · ${k('base.validatedOn', { date: formatDate(language, c.valideLe) })}`}
            {write && c.statut === 'draft' && <Button type="button" variant="ghost" onClick={() => run(() => api.post(`${base}/contrats/${c.id}/validation`, {}))}>{k('base.validate')}</Button>}
          </li>
        ))}
      </ul>
      {write && !draft && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); const amount = toMinorUnits(form.amount, currency); return run(() => api.post(`${base}/contrats`, { reference: form.reference.trim(), amount, currency, ...(file.operation.incoterm ? { incoterm: file.operation.incoterm } : {}), ...(form.paymentTerms.trim() ? { paymentTerms: form.paymentTerms.trim() } : {}) }), () => setForm({ reference: '', amount: '', paymentTerms: '' })); }}>
          <label>{fieldLabel(k('base.reference'))}<input required value={form.reference} maxLength={80} onChange={(e) => setForm((p) => ({ ...p, reference: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.amount', { currency }))}<input required inputMode="decimal" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.paymentTerms'))}<input value={form.paymentTerms} maxLength={200} onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{file.contrats.length ? k('base.amend') : k('base.addContract')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('base.contractHint')}</p>
    </div>
  );
}

function BankDetails({ file, k, run, write, docs }) {
  const party = file.contrepartie;
  const [form, setForm] = useState({ accountNumber: '', swift: '', bankName: '' });
  const [check, setCheck] = useState({ method: 'callback', proofDocId: '' });
  if (!party) return <div><h5>{k('base.counterparty')}</h5><p className="inv-muted">{k('base.noCounterparty')}</p></div>;
  const path = `/fin/entreprise/tiers/${party.id}/comptes-bancaires`;
  const current = party.comptes.filter((c) => c.statut !== 'replaced');
  return (
    <div data-trade-bank-details={current[0]?.statut ?? 'none'}>
      <h5>{k('base.counterparty')} · {party.nom}</h5>
      {current.length === 0 && <p className="inv-muted">{k('base.noBankDetails')}</p>}
      <ul>
        {current.map((c) => (
          <li key={c.id}>
            {c.banque} · {c.compte}{c.swift && ` · ${c.swift}`} · {k(`base.accountStatuses.${c.statut}`)}
            {write && c.statut === 'pending' && (
              <span className="inv-line">
                <label>{fieldLabel(k('base.method'))}
                  <select value={check.method} onChange={(e) => setCheck((p) => ({ ...p, method: e.target.value }))}>{['callback', 'letter', 'bank'].map((m) => <option key={m} value={m}>{k(`base.methods.${m}`)}</option>)}</select>
                </label>
                <ProofSelect docs={docs} value={check.proofDocId} onChange={(v) => setCheck((p) => ({ ...p, proofDocId: v }))} k={k} />
                <Button type="button" variant="ghost" disabled={!check.proofDocId} onClick={() => run(() => api.post(`${path}/${c.id}/verification`, check))}>{k('base.verifyAccount')}</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {party.comptes.some((c) => c.statut === 'replaced') && <p className="inv-muted">{k('base.replacedCount', { count: party.comptes.filter((c) => c.statut === 'replaced').length })}</p>}
      {write && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(path, { accountNumber: form.accountNumber.trim(), bankName: form.bankName.trim(), ...(form.swift.trim() ? { swift: form.swift.trim() } : {}) }), () => setForm({ accountNumber: '', swift: '', bankName: '' })); }}>
          <label>{fieldLabel(k('base.accountNumber'))}<input required value={form.accountNumber} maxLength={40} onChange={(e) => setForm((p) => ({ ...p, accountNumber: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.swift'))}<input value={form.swift} maxLength={11} onChange={(e) => setForm((p) => ({ ...p, swift: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.bankName'))}<input required value={form.bankName} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bankName: e.target.value }))} /></label>
          <Button type="submit" variant="ghost">{current.length ? k('base.changeAccount') : k('base.addAccount')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('base.bankHint')}</p>
    </div>
  );
}

function Screenings({ file, base, k, run, write }) {
  const [form, setForm] = useState({ party: 'counterparty', subject: '', listVersion: '', result: 'clear' });
  const [reason, setReason] = useState({});
  return (
    <div data-trade-screenings={file.filtrages.length}>
      <h5>{k('base.screening')}</h5>
      {file.filtrages.length === 0 && <p className="inv-muted">{k('base.noScreening')}</p>}
      <ul>
        {file.filtrages.map((s) => (
          <li key={s.id} data-trade-screening={s.ouvert ? 'open' : s.decision ?? s.resultat}>
            {k(`base.parties.${s.partie}`)} · {s.objet} · {s.liste} · {k(`base.results.${s.resultat}`)}
            {s.fondement && ` · ${s.fondement}`}
            {s.decision && ` · ${k(`base.decisions.${s.decision}`)} · ${s.motif}`}
            {write && s.ouvert && (
              <span className="inv-line">
                <label>{fieldLabel(k('reason'))}<input value={reason[s.id] ?? ''} maxLength={500} onChange={(e) => setReason((p) => ({ ...p, [s.id]: e.target.value }))} /></label>
                {['cleared', 'blocked'].map((d) => <Button key={d} type="button" variant="ghost" disabled={!(reason[s.id] ?? '').trim()} onClick={() => run(() => api.post(`${base}/filtrages/${s.id}/decision`, { decision: d, reason: reason[s.id].trim() }))}>{k(`base.decide.${d}`)}</Button>)}
              </span>
            )}
          </li>
        ))}
      </ul>
      {write && (
        <>
          <Button type="button" variant="ghost" onClick={() => run(() => api.post(`${base}/filtrages/pays`, {}))}>{k('base.screenCountries')}</Button>
          <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/filtrages`, { party: form.party, subject: form.subject.trim(), listVersion: form.listVersion.trim(), result: form.result }), () => setForm({ ...form, subject: '' })); }}>
            <label>{fieldLabel(k('base.party'))}<select value={form.party} onChange={(e) => setForm((p) => ({ ...p, party: e.target.value }))}>{['counterparty', 'bank', 'country', 'goods'].map((x) => <option key={x} value={x}>{k(`base.parties.${x}`)}</option>)}</select></label>
            <label>{fieldLabel(k('base.subject'))}<input required value={form.subject} maxLength={160} onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))} /></label>
            <label>{fieldLabel(k('base.listVersion'))}<input required value={form.listVersion} maxLength={60} onChange={(e) => setForm((p) => ({ ...p, listVersion: e.target.value }))} /></label>
            <label>{fieldLabel(k('base.result'))}<select value={form.result} onChange={(e) => setForm((p) => ({ ...p, result: e.target.value }))}>{['clear', 'hit', 'review'].map((x) => <option key={x} value={x}>{k(`base.results.${x}`)}</option>)}</select></label>
            <Button type="submit" variant="ghost">{k('base.addScreening')}</Button>
          </form>
        </>
      )}
      <p className="inv-muted">{k('base.screeningHint')}</p>
    </div>
  );
}

function Tax({ file, base, k, run, write, docs, language }) {
  const tax = file.taxe;
  const [form, setForm] = useState({ category: 'resale', fiscalRate: '', fiscalRateDate: today(), fiscalRateSource: '', exemptionReason: '', exemptionRef: '', exemptionDocId: '' });
  const [c25, setC25] = useState('');
  const [pay, setPay] = useState({ paidDa: '', receiptRef: '', receiptDocId: '' });
  const state = file.axes.find((a) => a.axe === 'tax')?.etat;
  const da = (v) => formatMoney(language, v, 'DZD');
  const compute = (e) => {
    e.preventDefault();
    const exempt = form.category === 'exempt';
    return run(() => api.post(`${base}/taxe`, { category: form.category, fiscalRate: Number(form.fiscalRate.replace(',', '.')), fiscalRateDate: form.fiscalRateDate.slice(0, 10), fiscalRateSource: form.fiscalRateSource.trim(), ...(exempt ? { exemptionReason: form.exemptionReason.trim(), exemptionRef: form.exemptionRef.trim(), exemptionDocId: form.exemptionDocId } : {}) }));
  };
  return (
    <div data-trade-tax={state}>
      <h5>{k('base.tax')}</h5>
      {tax ? (
        <ul>
          <li>{k(`base.taxCategories.${tax.categorie}`)} · {k('base.taxBase', { base: da(tax.baseDa), rate: tax.coursFiscal, date: formatDate(language, tax.dateCours) })}</li>
          <li>
            <strong>{k('base.taxDue', { amount: da(tax.taxeDa) })}</strong>
            {tax.categorie !== 'exempt' && ` · ${formatRatio(language, tax.taux, { digits: 2 })}`}
            {tax.minimumDa != null && ` · ${k('base.taxFloor', { amount: da(tax.minimumDa) })}`}
            {tax.simulation && <strong> · {k('base.simulation')}</strong>}
          </li>
          {tax.c25 && <li>{k('base.declared', { reference: tax.c25 })}</li>}
          {tax.payeDa != null && <li>{k('base.paid', { amount: da(tax.payeDa), reference: tax.quittance })}{tax.ecartDa !== 0 && <strong> · {k('base.taxGap', { amount: da(tax.ecartDa) })}</strong>}</li>}
        </ul>
      ) : (
        <p className="inv-muted">{k('base.noTax')}</p>
      )}
      {write && (!tax || tax.payeDa == null) && state === 'to_compute' && (
        <form className="inv-line" onSubmit={compute}>
          <label>{fieldLabel(k('base.taxCategory'))}<select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}>{TAX_CATEGORIES.map((c) => <option key={c} value={c}>{k(`base.taxCategories.${c}`)}</option>)}</select></label>
          <label>{fieldLabel(k('base.fiscalRate', { currency: file.operation.devise }))}<input required inputMode="decimal" value={form.fiscalRate} onChange={(e) => setForm((p) => ({ ...p, fiscalRate: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.fiscalRateDate'))}<DateInput required value={form.fiscalRateDate} onChange={(e) => setForm((p) => ({ ...p, fiscalRateDate: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.fiscalRateSource'))}<input required value={form.fiscalRateSource} maxLength={200} onChange={(e) => setForm((p) => ({ ...p, fiscalRateSource: e.target.value }))} /></label>
          {form.category === 'exempt' && (
            <>
              <label>{fieldLabel(k('base.exemptionReason'))}<input required value={form.exemptionReason} maxLength={300} onChange={(e) => setForm((p) => ({ ...p, exemptionReason: e.target.value }))} /></label>
              <label>{fieldLabel(k('externalRef'))}<input required value={form.exemptionRef} maxLength={80} onChange={(e) => setForm((p) => ({ ...p, exemptionRef: e.target.value }))} /></label>
              <ProofSelect docs={docs} required value={form.exemptionDocId} onChange={(v) => setForm((p) => ({ ...p, exemptionDocId: v }))} k={k} />
            </>
          )}
          <Button type="submit" variant="ghost">{k('base.computeTax')}</Button>
        </form>
      )}
      {write && tax && state === 'to_compute' && tax.categorie !== 'exempt' && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/taxe/declaration`, { c25Ref: c25.trim() })); }}>
          <label>{fieldLabel(k('base.c25'))}<input required value={c25} maxLength={60} onChange={(e) => setC25(e.target.value)} /></label>
          <Button type="submit" variant="ghost">{k('base.declare')}</Button>
        </form>
      )}
      {write && ['declared', 'gap'].includes(state) && (
        <form className="inv-line" onSubmit={(e) => { e.preventDefault(); return run(() => api.post(`${base}/taxe/paiement`, { paidDa: toMinorUnits(pay.paidDa, 'DZD'), receiptRef: pay.receiptRef.trim(), receiptDocId: pay.receiptDocId }), () => setPay({ paidDa: '', receiptRef: '', receiptDocId: '' })); }}>
          <label>{fieldLabel(k('base.paidAmount'))}<input required inputMode="decimal" value={pay.paidDa} onChange={(e) => setPay((p) => ({ ...p, paidDa: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.receipt'))}<input required value={pay.receiptRef} maxLength={60} onChange={(e) => setPay((p) => ({ ...p, receiptRef: e.target.value }))} /></label>
          <ProofSelect docs={docs} required value={pay.receiptDocId} onChange={(v) => setPay((p) => ({ ...p, receiptDocId: v }))} k={k} />
          <Button type="submit" variant="ghost">{k('base.recordPayment')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('base.taxHint')}</p>
    </div>
  );
}

function Capacity({ file, base, k, run, write, language }) {
  const [form, setForm] = useState({ checkedAt: today(), netAssets: '', capital: '', ownFunds: '', bank: '', outstanding: '', requestDa: '', newCompany: false });
  const da = (v) => formatMoney(language, v, 'DZD');
  const last = file.capacites[0];
  const submit = (e) => {
    e.preventDefault();
    const m = (v) => toMinorUnits(v, 'DZD', { allowZero: true }) ?? 0;
    const outstanding = form.bank.trim() && form.outstanding ? [{ bank: form.bank.trim(), amountDa: m(form.outstanding), at: form.checkedAt.slice(0, 10) }] : [];
    return run(() => api.post(`${base}/capacite`, { checkedAt: form.checkedAt.slice(0, 10), netAssets: m(form.netAssets), capital: m(form.capital), ownFunds: m(form.ownFunds), outstanding, requestDa: m(form.requestDa), newCompany: form.newCompany }));
  };
  return (
    <div data-trade-capacity={last?.resultat ?? 'none'}>
      <h5>{k('base.capacity')}</h5>
      {last ? (
        <p>
          {formatDate(language, last.le)} · <strong>{k(`base.capacityResults.${last.resultat}`)}</strong> · {k('base.residual', { amount: da(last.constats.capaciteResiduelle) })}
          {last.constats.depassement > 0 && ` · ${k('base.over', { amount: da(last.constats.depassement) })}`}
          {last.constats.utilisation !== null ? ` · ${k('base.usage', { rate: formatRatio(language, last.constats.utilisation, { digits: 0 }) })}` : ` · ${k('base.usageNa')}`}
          {last.constats.actifNetMoinsCapital < 0 && ` · ${k('base.netAssetsShort')}`}
        </p>
      ) : (
        <p className="inv-muted">{k('base.noCapacity')}</p>
      )}
      {write && (
        <form className="inv-line" onSubmit={submit}>
          <label>{fieldLabel(k('base.checkedAt'))}<DateInput required value={form.checkedAt} onChange={(e) => setForm((p) => ({ ...p, checkedAt: e.target.value }))} /></label>
          {['netAssets', 'capital', 'ownFunds', 'requestDa'].map((f) => <label key={f}>{fieldLabel(k(`base.${f}`))}<input required inputMode="decimal" value={form[f]} onChange={(e) => setForm((p) => ({ ...p, [f]: e.target.value }))} /></label>)}
          <label>{fieldLabel(k('base.otherBank'))}<input value={form.bank} maxLength={120} onChange={(e) => setForm((p) => ({ ...p, bank: e.target.value }))} /></label>
          <label>{fieldLabel(k('base.outstanding'))}<input inputMode="decimal" value={form.outstanding} onChange={(e) => setForm((p) => ({ ...p, outstanding: e.target.value }))} /></label>
          <label><input type="checkbox" checked={form.newCompany} onChange={(e) => setForm((p) => ({ ...p, newCompany: e.target.checked }))} /> {k('base.newCompany')}</label>
          <Button type="submit" variant="ghost">{k('base.checkCapacity')}</Button>
        </form>
      )}
      <p className="inv-muted">{k('base.capacityHint')}</p>
    </div>
  );
}

/** The common base of a qualified file, and what it still lacks before the domiciliation. */
export default function TradeFileBase({ file, base, k, run, write, docs }) {
  const { i18n } = useTranslation();
  const common = { file, base, k, run, write, docs, language: i18n.language };
  const importing = file.operation.sens !== 'export';
  return (
    <div data-trade-base>
      <h5>{k('base.title')}</h5>
      {file.prerequis.length > 0 ? (
        <p className="business-document-warning" role="status">{k('base.missing', { list: file.prerequis.map((m) => k(`base.prerequisites.${m}`)).join(' · ') })}</p>
      ) : (
        <p role="status">{k('base.complete')}</p>
      )}
      {file.domiciliation?.numero && <p>{k('base.domiciliationNumber', { number: file.domiciliation.numero })}</p>}
      <Signatory {...common} />
      <Contracts {...common} />
      <BankDetails {...common} />
      <Screenings {...common} />
      {importing && <Tax {...common} />}
      {importing && <Capacity {...common} />}
    </div>
  );
}

/** SOC-F016: the files of the organisation and their committed amounts per currency — never added across currencies. */
export function TradeBoard() {
  const { t, i18n } = useTranslation();
  const k = (key, options) => t(`tradeFile.${key}`, options);
  const board = useApi('/fin/entreprise/dossiers-commerce');
  const data = board.data;
  if (!data || data.dossiers.length === 0) return null;
  return (
    <section aria-labelledby="trade-board" data-trade-board={data.dossiers.length}>
      <h3 id="trade-board">{k('board.title')}</h3>
      <p>
        {k('board.counts', { files: data.dossiers.length, domiciled: data.domicilies, waived: data.dispenses })}
        {data.enRetard > 0 && <strong> · {k('board.late', { count: data.enRetard })}</strong>}
      </p>
      {data.engagements.length > 0 && (
        <ul>{data.engagements.map((e) => <li key={`${e.sens}-${e.devise}`}>{k(`board.direction.${e.sens}`)} · {formatMoney(i18n.language, e.montant, e.devise)}</li>)}</ul>
      )}
      <ul>
        {data.dossiers.map((d) => (
          <li key={d.id}>
            <strong>{d.reference}</strong> · {d.libelle} · {d.circuit} · {k(`states.${d.etats.domiciliation}`)}
            {d.avancement.taux !== null && ` · ${formatRatio(i18n.language, d.avancement.taux, { digits: 0 })}`}
            {d.prochaineEcheance && ` · ${k(`clockKinds.${d.prochaineEcheance.nature}`)} ${formatDate(i18n.language, d.prochaineEcheance.echeance)}`}
          </li>
        ))}
      </ul>
      <p className="inv-muted">{k('board.hint')}</p>
    </section>
  );
}
